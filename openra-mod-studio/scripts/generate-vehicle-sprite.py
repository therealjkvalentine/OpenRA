#!/usr/bin/env python3
"""
End-to-end vehicle sprite generation for OpenRA mods.

Pipeline: PixelLab generate → rotate x8 → palette quantize → shadow → 32-frame SHP

Uses PixelLab's structured API parameters (view, direction, isometric) instead of
relying on text prompts for perspective control.

Usage:
    # Generate with reference sprite (recommended)
    python3 generate-vehicle-sprite.py \
        --prompt "Ford Expedition SUV" \
        --reference mods/ra-jv/bits/truk.shp --reference-frame 24 \
        --api-key $PIXELLAB_API_KEY \
        --mod ra-jv --output mods/ra-jv/bits/expo.shp

    # Generate without reference
    python3 generate-vehicle-sprite.py \
        --prompt "Ford Expedition SUV" \
        --api-key $PIXELLAB_API_KEY \
        --mod ra-jv --output mods/ra-jv/bits/expo.shp

    # Keep intermediate PNGs
    python3 generate-vehicle-sprite.py \
        --prompt "Ford Expedition SUV" --keep-intermediates \
        --api-key $PIXELLAB_API_KEY \
        --mod ra-jv --output mods/ra-jv/bits/expo.shp

PixelLab API docs: https://api.pixellab.ai/v1/docs
"""

import argparse
import base64
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
from io import BytesIO
from pathlib import Path

try:
    from PIL import Image
    import requests
except ImportError:
    print("Required: pip3 install Pillow requests", file=sys.stderr)
    sys.exit(1)

PIXELLAB_BASE = 'https://api.pixellab.ai/v1'
PIXELLAB_API_KEY_URL = 'https://www.pixellab.ai/pixellab-api'
PIXELLAB_PRICING_URL = 'https://www.pixellab.ai/#checkout'

# --- Cost estimation ---
# Prices from https://www.pixellab.ai/pixellab-api (April 2026), USD per API call.
# Each entry: (pixel_area, price, price_with_transparent_bg)
PIXFLUX_PRICES = [
    (64*64,   0.00793, 0.0084),
    (128*128, 0.00793, 0.00848),
    (320*320, 0.0101,  0.0101),
    (400*400, 0.0132,  0.0132),
]
BITFORGE_PRICES = [
    (32*32,   0.0071,  0.00734),
    (64*64,   0.00716, 0.00738),
    (128*128, 0.00797, 0.00821),
    (200*200, 0.01122, 0.01285),
]
ROTATE_PRICES = [
    (64*64,   0.01057, 0.01057),
    (128*128, 0.01091, 0.01091),
]

TIERS = [
    ('Free Trial',       0,  40,    200),
    ('Pixel Apprentice', 12, 2000,  320),
    ('Pixel Artisan',    24, 5000,  400),
    ('Pixel Architect',  50, 10000, 400),
]


def _interpolate_price(table, area, transparent=True):
    col = 2 if transparent else 1
    if area <= table[0][0]:
        return table[0][col]
    if area >= table[-1][0]:
        return table[-1][col]
    for i in range(len(table) - 1):
        if table[i][0] <= area <= table[i+1][0]:
            t = (area - table[i][0]) / (table[i+1][0] - table[i][0])
            return table[i][col] + t * (table[i+1][col] - table[i][col])
    return table[-1][col]


def estimate_pipeline_cost(size, has_reference=False, vehicle_count=1):
    """Estimate cost for the vehicle sprite pipeline (1 generate + 7 rotates per vehicle)."""
    area = size * size
    gen_table = BITFORGE_PRICES if has_reference else PIXFLUX_PRICES
    gen_price = _interpolate_price(gen_table, area, transparent=True)
    rot_price = _interpolate_price(ROTATE_PRICES, area, transparent=False)

    per_vehicle = gen_price + 7 * rot_price
    total = per_vehicle * vehicle_count
    total_calls = 8 * vehicle_count

    fits_free = total_calls <= 40
    tier = next((t for t in TIERS if t[2] >= total_calls and t[3] >= size), TIERS[-1])

    return {
        'gen_price': gen_price, 'rot_price': rot_price,
        'per_vehicle': per_vehicle, 'total': total,
        'total_calls': total_calls, 'fits_free': fits_free,
        'tier_name': tier[0], 'tier_price': tier[1],
    }


def print_cost_estimate(size, has_reference, vehicle_count=1):
    """Print a human-readable cost estimate before starting the pipeline."""
    est = estimate_pipeline_cost(size, has_reference, vehicle_count)
    model = 'BitForge (style ref)' if has_reference else 'PixFlux (text-only)'
    print(f'\n--- Cost Estimate ---')
    print(f'  Model: {model} + Rotate')
    print(f'  Size: {size}x{size}, Vehicles: {vehicle_count}')
    print(f'  API calls: {est["total_calls"]} (1 generate + 7 rotates per vehicle)')
    print(f'  Generate: ${est["gen_price"]:.4f}/image')
    print(f'  Rotate:   ${est["rot_price"]:.4f}/image')
    print(f'  Per vehicle: ${est["per_vehicle"]:.4f}')
    print(f'  Total: ${est["total"]:.4f}')
    if est['fits_free']:
        print(f'  Tier: Free trial (40 fast generations, no credit card needed)')
    else:
        print(f'  Tier: {est["tier_name"]} (${est["tier_price"]}/mo)')
    print(f'  Get API key: {PIXELLAB_API_KEY_URL}')
    print(f'  Pricing: {PIXELLAB_PRICING_URL}')
    print()


# Non-linear 32-frame classic Westwood mapping.
# Source frame order: 0=E, 1=SE, 2=S, 3=SW, 4=W, 5=NW, 6=N, 7=NE
# Maps each of 32 SHP frame slots to a source frame index.
FRAME_MAP = [6,6, 5,5,5,5, 4,4,4,4,4, 3,3,3,3, 2,2,2, 1,1,1,1, 0,0,0,0,0, 7,7,7,7, 6]

# PixelLab direction names matching our generation order
PIXELLAB_DIRECTIONS = ['east', 'south-east', 'south', 'south-west',
                       'west', 'north-west', 'north', 'north-east']


def find_repo_root():
    d = Path(__file__).resolve().parent
    while d != d.parent:
        if (d / 'bin' / 'OpenRA.Utility.dll').exists():
            return d
        d = d.parent
    cwd = Path.cwd()
    if (cwd / 'bin' / 'OpenRA.Utility.dll').exists():
        return cwd
    return None


def image_to_b64(img):
    """Convert PIL Image to base64 PNG string."""
    buf = BytesIO()
    img.save(buf, format='PNG')
    return base64.b64encode(buf.getvalue()).decode()


def b64_to_image(b64_str):
    """Convert base64 string to PIL Image."""
    data = base64.b64decode(b64_str)
    return Image.open(BytesIO(data))


def load_reference_frame(shp_path, frame_idx, mod, repo_root):
    """Extract a specific frame from an SHP file as a PIL Image."""
    dotnet = os.environ.get('DOTNET_ROOT', '/opt/homebrew/opt/dotnet@8/libexec')
    dotnet_exe = os.path.join(dotnet, 'dotnet')
    if not os.path.exists(dotnet_exe):
        dotnet_exe = 'dotnet'

    utility = repo_root / 'bin' / 'OpenRA.Utility.dll'
    env = os.environ.copy()
    env['ENGINE_DIR'] = '..'
    env['DOTNET_ROOT'] = dotnet
    env['PATH'] = f"{dotnet}:{env.get('PATH', '')}"

    # Ensure palette exists
    pal_path = repo_root / 'temperat.pal'
    if not pal_path.exists():
        subprocess.run([dotnet_exe, str(utility), mod, '--extract', 'temperat.pal'],
                       cwd=str(repo_root), env=env, capture_output=True)

    # Extract frames
    subprocess.run([dotnet_exe, str(utility), mod, '--png', shp_path, 'temperat.pal'],
                   cwd=str(repo_root), env=env, capture_output=True)

    stem = Path(shp_path).stem
    frame_path = repo_root / f'{stem}-{frame_idx:04d}.png'
    if not frame_path.exists():
        print(f"Warning: frame {frame_path} not found", file=sys.stderr)
        return None

    img = Image.open(frame_path).copy()  # .copy() loads into memory before file cleanup

    # Clean up extracted PNGs
    for p in repo_root.glob(f'{stem}-*.png'):
        p.unlink()

    return img


def load_palette_image(repo_root, mod):
    """Create a palette swatch image from temperat.pal for color_image parameter."""
    pal_path = repo_root / 'temperat.pal'
    if not pal_path.exists():
        return None

    data = pal_path.read_bytes()
    if len(data) != 768:
        return None

    # Create 16x16 swatch image (256 colors in a grid)
    img = Image.new('RGB', (16, 16))
    for i in range(256):
        r = (data[i*3] << 2) | (data[i*3] >> 4)
        g = (data[i*3+1] << 2) | (data[i*3+1] >> 4)
        b = (data[i*3+2] << 2) | (data[i*3+2] >> 4)
        img.putpixel((i % 16, i // 16), (r, g, b))

    return img


def generate_base_sprite(api_key, prompt, size, reference_img=None, palette_img=None,
                         style_strength=60, seed=None):
    """Generate the base East-facing sprite via PixelLab."""
    headers = {
        'Authorization': f'Bearer {api_key}',
        'Content-Type': 'application/json',
    }

    body = {
        'description': prompt,
        'image_size': {'width': size, 'height': size},
        'view': 'high top-down',
        'direction': 'east',
        'isometric': True,
        'no_background': True,
        'outline': 'single color black outline',
        'shading': 'basic shading',
        'detail': 'low detail',
    }

    if seed is not None:
        body['seed'] = seed

    if reference_img:
        # Use BitForge for style-guided generation
        endpoint = f'{PIXELLAB_BASE}/generate-image-bitforge'
        body['style_image'] = {'type': 'base64', 'base64': image_to_b64(reference_img)}
        body['style_strength'] = style_strength
    else:
        endpoint = f'{PIXELLAB_BASE}/generate-image-pixflux'

    if palette_img:
        body['color_image'] = {'type': 'base64', 'base64': image_to_b64(palette_img)}

    print(f'  Generating base sprite ({endpoint.split("/")[-1]})...')
    resp = requests.post(endpoint, headers=headers, json=body)
    if not resp.ok:
        raise RuntimeError(f'PixelLab generate failed: {resp.status_code} {resp.text[:200]}')

    data = resp.json()
    b64 = data.get('image', {}).get('base64')
    if not b64:
        raise RuntimeError('No image in PixelLab response')

    return b64_to_image(b64)


def rotate_sprite(api_key, base_img, size, from_dir, to_dir, palette_img=None, seed=None):
    """Rotate a sprite between directions using PixelLab /rotate endpoint."""
    headers = {
        'Authorization': f'Bearer {api_key}',
        'Content-Type': 'application/json',
    }

    body = {
        'from_image': {'type': 'base64', 'base64': image_to_b64(base_img)},
        'image_size': {'width': size, 'height': size},
        'from_view': 'high top-down',
        'to_view': 'high top-down',
        'from_direction': from_dir,
        'to_direction': to_dir,
        'isometric': True,
    }

    if palette_img:
        body['color_image'] = {'type': 'base64', 'base64': image_to_b64(palette_img)}

    if seed is not None:
        body['seed'] = seed

    resp = requests.post(f'{PIXELLAB_BASE}/rotate', headers=headers, json=body)
    if not resp.ok:
        raise RuntimeError(f'PixelLab rotate failed ({to_dir}): {resp.status_code} {resp.text[:200]}')

    data = resp.json()
    b64 = data.get('image', {}).get('base64')
    if not b64:
        raise RuntimeError(f'No image in rotate response for {to_dir}')

    return b64_to_image(b64)


def quantize_frame(img, pal_data, skip_indices=(0, 4), remap_range=(80, 95)):
    """Quantize an RGBA image to palette indices."""
    img = img.convert('RGBA')
    pixels = img.load()
    w, h = img.size
    indexed = bytearray(w * h)

    # Build usable palette colors (8-bit expanded)
    colors = []
    for i in range(256):
        r = (pal_data[i*3] << 2) | (pal_data[i*3] >> 4)
        g = (pal_data[i*3+1] << 2) | (pal_data[i*3+1] >> 4)
        b = (pal_data[i*3+2] << 2) | (pal_data[i*3+2] >> 4)
        colors.append((r, g, b))

    usable = [i for i in range(256)
              if i not in skip_indices and not (remap_range[0] <= i <= remap_range[1])]

    for y in range(h):
        for x in range(w):
            r, g, b, a = pixels[x, y]
            if a < 128:
                indexed[y * w + x] = 0
                continue

            best_dist = float('inf')
            best_idx = usable[0]
            for i in usable:
                cr, cg, cb = colors[i]
                d = (r-cr)**2 + (g-cg)**2 + (b-cb)**2
                if d < best_dist:
                    best_dist = d
                    best_idx = i
                    if d == 0:
                        break
            indexed[y * w + x] = best_idx

    return indexed, w, h


def add_shadow(indexed, w, h, shadow_idx=4):
    """Add shadow pixels below and below-right of non-transparent pixels."""
    result = bytearray(indexed)
    for y in range(h - 1):
        for x in range(w):
            if indexed[y * w + x] != 0:  # non-transparent pixel
                # Below
                if y + 1 < h and result[(y+1) * w + x] == 0:
                    result[(y+1) * w + x] = shadow_idx
                # Below-right
                if y + 1 < h and x + 1 < w and result[(y+1) * w + (x+1)] == 0:
                    result[(y+1) * w + (x+1)] = shadow_idx
    return result


def save_indexed_png(indexed, w, h, pal_data, path):
    """Save indexed pixel data as a palette-mode PNG."""
    img = Image.new('P', (w, h))

    # Build PIL palette (256 * 3 bytes)
    pal_flat = []
    for i in range(256):
        r = (pal_data[i*3] << 2) | (pal_data[i*3] >> 4)
        g = (pal_data[i*3+1] << 2) | (pal_data[i*3+1] >> 4)
        b = (pal_data[i*3+2] << 2) | (pal_data[i*3+2] >> 4)
        pal_flat.extend([r, g, b])
    img.putpalette(pal_flat)

    img.putdata(list(indexed))
    img.save(path, transparency=0)


def build_shp(frame_pngs, mod, repo_root, output_path):
    """Pack indexed PNGs into SHP using OpenRA.Utility.dll --shp."""
    dotnet = os.environ.get('DOTNET_ROOT', '/opt/homebrew/opt/dotnet@8/libexec')
    dotnet_exe = os.path.join(dotnet, 'dotnet')
    if not os.path.exists(dotnet_exe):
        dotnet_exe = 'dotnet'

    utility = repo_root / 'bin' / 'OpenRA.Utility.dll'
    env = os.environ.copy()
    env['ENGINE_DIR'] = '..'
    env['DOTNET_ROOT'] = dotnet
    env['PATH'] = f"{dotnet}:{env.get('PATH', '')}"

    with tempfile.TemporaryDirectory(prefix='shp-build-') as tmpdir:
        # Copy PNGs with sequential names
        for i, src in enumerate(frame_pngs):
            shutil.copy(src, os.path.join(tmpdir, f'frame-{i:04d}.png'))

        result = subprocess.run(
            [dotnet_exe, str(utility), mod, '--shp'] +
            [f'frame-{i:04d}.png' for i in range(len(frame_pngs))],
            cwd=tmpdir, env=env, capture_output=True, text=True
        )

        if result.returncode != 0:
            raise RuntimeError(f'SHP build failed: {result.stderr[:200]}')

        shp_file = Path(tmpdir) / 'frame.shp'
        if not shp_file.exists():
            raise RuntimeError('SHP file not created')

        shutil.copy(shp_file, output_path)
        print(f'  SHP saved: {output_path} ({os.path.getsize(output_path)} bytes)')


def main():
    parser = argparse.ArgumentParser(description='Generate OpenRA vehicle sprite via PixelLab')
    parser.add_argument('--prompt', '-p', required=True, help='Vehicle description')
    parser.add_argument('--api-key', '-k', required=True, help='PixelLab API key')
    parser.add_argument('--mod', '-m', default='ra', help='Mod ID (default: ra)')
    parser.add_argument('--output', '-o', required=True, help='Output SHP path')
    parser.add_argument('--size', type=int, default=32, help='Sprite size (default: 32)')
    parser.add_argument('--reference', help='Reference SHP for style matching')
    parser.add_argument('--reference-frame', type=int, default=24, help='Frame index from reference (default: 24 = E)')
    parser.add_argument('--style-strength', type=float, default=60, help='Style match strength 0-100 (default: 60)')
    parser.add_argument('--no-shadow', action='store_true', help='Skip shadow pixel generation')
    parser.add_argument('--keep-intermediates', action='store_true', help='Save intermediate PNGs')
    parser.add_argument('--seed', type=int, help='Random seed for reproducibility')
    parser.add_argument('--compare', action='store_true', help='Run compare-sprites.py after generation')
    parser.add_argument('--compare-ref', help='Reference SHP for comparison (default: truk.shp)')
    args = parser.parse_args()

    repo_root = find_repo_root()
    if not repo_root:
        print("Error: Can't find OpenRA repo root", file=sys.stderr)
        sys.exit(1)

    # Ensure palette exists
    pal_path = repo_root / 'temperat.pal'
    if not pal_path.exists():
        dotnet = os.environ.get('DOTNET_ROOT', '/opt/homebrew/opt/dotnet@8/libexec')
        dotnet_exe = os.path.join(dotnet, 'dotnet')
        if not os.path.exists(dotnet_exe):
            dotnet_exe = 'dotnet'
        env = os.environ.copy()
        env['ENGINE_DIR'] = '..'
        env['DOTNET_ROOT'] = dotnet
        env['PATH'] = f"{dotnet}:{env.get('PATH', '')}"
        subprocess.run([dotnet_exe, str(repo_root / 'bin' / 'OpenRA.Utility.dll'),
                        args.mod, '--extract', 'temperat.pal'],
                       cwd=str(repo_root), env=env, capture_output=True)

    pal_data = pal_path.read_bytes()

    # Print cost estimate before starting
    print_cost_estimate(args.size, has_reference=bool(args.reference))

    # Load reference sprite if provided
    ref_img = None
    if args.reference:
        # Use 'ra' mod for base game assets (truk.shp etc.), current mod for custom assets
        ref_mod = 'ra' if not (repo_root / args.reference).exists() and not (repo_root / 'mods' / args.mod / 'bits' / args.reference).exists() else args.mod
        print(f'Loading reference frame {args.reference_frame} from {args.reference} (mod: {ref_mod})...')
        ref_img = load_reference_frame(args.reference, args.reference_frame, ref_mod, repo_root)
        if ref_img:
            print(f'  Reference: {ref_img.size}')

    # Load palette image for color matching
    palette_img = load_palette_image(repo_root, args.mod)

    # Step 1: Generate base East-facing sprite
    print('Step 1: Generate base sprite')
    base_img = generate_base_sprite(
        args.api_key, args.prompt, args.size,
        reference_img=ref_img, palette_img=palette_img,
        style_strength=args.style_strength, seed=args.seed,
    )
    print(f'  Base sprite: {base_img.size}')

    # Step 2: Generate 8 rotations
    print('Step 2: Generate 8 directional rotations')
    frames = []  # 0=E, 1=SE, 2=S, 3=SW, 4=W, 5=NW, 6=N, 7=NE
    for i, direction in enumerate(PIXELLAB_DIRECTIONS):
        if direction == 'east':
            frames.append(base_img)
            print(f'  {direction}: base (no rotation needed)')
        else:
            print(f'  {direction}: rotating...', end='', flush=True)
            rotated = rotate_sprite(
                args.api_key, base_img, args.size,
                'east', direction,
                palette_img=palette_img, seed=args.seed,
            )
            frames.append(rotated)
            print(' done')
            time.sleep(0.5)  # rate limit courtesy

    # Save intermediates if requested
    intermediates_dir = None
    if args.keep_intermediates:
        intermediates_dir = Path(args.output).parent / f'{Path(args.output).stem}-intermediates'
        intermediates_dir.mkdir(exist_ok=True)
        for i, (img, d) in enumerate(zip(frames, PIXELLAB_DIRECTIONS)):
            img.save(intermediates_dir / f'{i:02d}-{d}.png')
        print(f'  Intermediates saved to {intermediates_dir}/')

    # Step 3: Palette quantize
    print('Step 3: Palette quantize')
    indexed_frames = []
    for i, img in enumerate(frames):
        indexed, w, h = quantize_frame(img, pal_data)

        # Step 4: Add shadow
        if not args.no_shadow:
            indexed = add_shadow(indexed, w, h)

        indexed_frames.append((indexed, w, h))

    # Step 5: Build 32-frame SHP
    print(f'Step 4: Build 32-frame SHP ({"with" if not args.no_shadow else "without"} shadow)')
    with tempfile.TemporaryDirectory(prefix='shp-frames-') as tmpdir:
        frame_paths = []
        for slot_idx, src_frame_idx in enumerate(FRAME_MAP):
            indexed, w, h = indexed_frames[src_frame_idx]
            path = os.path.join(tmpdir, f'frame-{slot_idx:04d}.png')
            save_indexed_png(indexed, w, h, pal_data, path)
            frame_paths.append(path)

        build_shp(frame_paths, args.mod, repo_root, args.output)

    # Step 6: Auto-compare
    if args.compare:
        compare_ref = args.compare_ref or 'truk.shp'
        compare_out = str(Path(args.output).with_suffix('.comparison.png'))
        compare_script = Path(__file__).parent / 'compare-sprites.py'
        print(f'Step 5: Compare against {compare_ref}')
        subprocess.run([
            sys.executable, str(compare_script),
            '--reference', compare_ref, '--ref-mod', 'ra',
            '--test', Path(args.output).name, '--mod', args.mod,
            '-o', compare_out,
        ])

    print('\nDone! Test in game:')
    print(f'  ./OpenRA.Test/Integration/scripts/play.sh {args.mod} Launch.Map=expo-test Graphics.ViewportDistance=Close')


if __name__ == '__main__':
    main()

#!/usr/bin/env python3
"""
Compare original RA vehicle sprites against generated replacements.

Extracts primary direction frames from SHP files and creates a labeled
side-by-side comparison image. Uses OpenRA.Utility.dll for SHP→PNG extraction.

Usage:
    # Compare original truk vs generated expo
    python3 compare-sprites.py --reference truk.shp --test expo.shp --mod ra

    # Just show one SHP's frames
    python3 compare-sprites.py --test expo.shp --mod ra-jv

    # Custom output path
    python3 compare-sprites.py --reference truk.shp --test expo.shp --mod ra -o my-comparison.png
"""

import argparse
import os
import subprocess
import sys
import tempfile
from pathlib import Path

try:
    from PIL import Image, ImageDraw
except ImportError:
    print("PIL/Pillow required: pip3 install Pillow", file=sys.stderr)
    sys.exit(1)

# Non-linear primary frame indices from OpenRA.Mods.Cnc/Util.cs SpriteRanges.
# These are the frames the engine selects when a unit faces exactly that direction.
DIRECTIONS = ['N', 'NW', 'W', 'SW', 'S', 'SE', 'E', 'NE']
PRIMARY_FRAMES = [0, 3, 8, 13, 16, 19, 24, 29]

# For 8-frame SHPs (no UseClassicFacings), just use frames 0-7 directly.
# Generation order: E, SE, S, SW, W, NW, N, NE
EIGHT_FRAME_DIR_ORDER = ['E', 'SE', 'S', 'SW', 'W', 'NW', 'N', 'NE']


def find_repo_root():
    """Walk up from script location to find the OpenRA repo root."""
    d = Path(__file__).resolve().parent
    while d != d.parent:
        if (d / 'bin' / 'OpenRA.Utility.dll').exists():
            return d
        d = d.parent
    # Try cwd
    cwd = Path.cwd()
    if (cwd / 'bin' / 'OpenRA.Utility.dll').exists():
        return cwd
    return None


def extract_frames(shp_name: str, mod: str, repo_root: Path, work_dir: str) -> list[Path]:
    """Extract SHP to PNGs using OpenRA.Utility.dll --png.

    The utility must run from repo root (cwd) so it can find .mix archives
    and palette files. It writes PNGs to cwd, so we run from repo root
    and then move the output to work_dir.
    """
    dotnet = os.environ.get('DOTNET_ROOT', '/opt/homebrew/opt/dotnet@8/libexec')
    dotnet_exe = os.path.join(dotnet, 'dotnet')
    if not os.path.exists(dotnet_exe):
        dotnet_exe = 'dotnet'

    utility = repo_root / 'bin' / 'OpenRA.Utility.dll'
    env = os.environ.copy()
    # ENGINE_DIR must be ".." because utility runs from bin/'s parent
    env['ENGINE_DIR'] = '..'
    env['DOTNET_ROOT'] = dotnet
    env['PATH'] = f"{dotnet}:{env.get('PATH', '')}"

    # Ensure palette file exists on disk (extract from MIX if needed)
    pal_path = repo_root / 'temperat.pal'
    if not pal_path.exists():
        subprocess.run(
            [dotnet_exe, str(utility), mod, '--extract', 'temperat.pal'],
            cwd=str(repo_root), env=env, capture_output=True
        )

    # Resolve SHP path: if it's a bare filename, try the mod's bits/ directory
    shp_path = shp_name
    if not os.path.isabs(shp_name) and not (repo_root / shp_name).exists():
        bits_path = repo_root / 'mods' / mod / 'bits' / shp_name
        if bits_path.exists():
            shp_path = str(bits_path.relative_to(repo_root))

    # Run from repo root so utility can find .mix archives + palette
    result = subprocess.run(
        [dotnet_exe, str(utility), mod, '--png', shp_path, 'temperat.pal'],
        cwd=str(repo_root), env=env, capture_output=True, text=True
    )

    if result.returncode != 0:
        print(f"Warning: utility returned {result.returncode}: {result.stderr[:200]}", file=sys.stderr)

    # Move extracted PNGs from repo root to work_dir
    # Use the final filename stem (not the full path)
    stem = Path(shp_path).stem
    pngs_in_root = sorted(repo_root.glob(f'{stem}-*.png'))
    moved = []
    for p in pngs_in_root:
        dest = Path(work_dir) / p.name
        p.rename(dest)
        moved.append(dest)

    return moved


def pick_direction_frames(pngs: list[Path]) -> list[tuple[str, Path]]:
    """Pick the primary direction frame from a list of extracted PNGs."""
    n = len(pngs)

    if n >= 32:
        # 32-frame classic SHP: use non-linear primary indices
        return [(d, pngs[f]) for d, f in zip(DIRECTIONS, PRIMARY_FRAMES)]
    elif n == 8:
        # 8-frame SHP: generation order E, SE, S, SW, W, NW, N, NE
        # Reorder to match DIRECTIONS display order (N, NW, W, SW, S, SE, E, NE)
        gen_to_idx = {d: i for i, d in enumerate(EIGHT_FRAME_DIR_ORDER)}
        return [(d, pngs[gen_to_idx[d]]) for d in DIRECTIONS]
    else:
        # Unknown frame count, just show what we have
        return [(f'F{i}', p) for i, p in enumerate(pngs[:8])]


def build_comparison(ref_frames, test_frames, output, scale=3):
    """Build labeled comparison image."""
    cols = len(test_frames)
    rows = 2 if ref_frames else 1

    # Load one image to get sprite dimensions
    sample = Image.open(test_frames[0][1])
    sw, sh = sample.width * scale, sample.height * scale

    margin = 6
    label_h = 16
    row_label_w = 40
    header_h = 18

    total_w = row_label_w + cols * (sw + margin) + margin
    total_h = header_h + rows * (sh + margin) + margin

    img = Image.new('RGBA', (total_w, total_h), (30, 30, 30, 255))
    draw = ImageDraw.Draw(img)

    # Column headers (direction names)
    for i, (d, _) in enumerate(test_frames):
        x = row_label_w + margin + i * (sw + margin) + sw // 2
        draw.text((x - len(d) * 3, 2), d, fill='white')

    # Row label + frames
    def draw_row(row_idx: int, label: str, label_color: str, frames: list[tuple[str, Path]]):
        y = header_h + row_idx * (sh + margin)
        draw.text((2, y + sh // 2 - 5), label, fill=label_color)
        for i, (_, fpath) in enumerate(frames):
            x = row_label_w + margin + i * (sw + margin)
            sprite = Image.open(fpath).convert('RGBA')
            scaled = sprite.resize((sw, sh), Image.NEAREST)
            img.paste(scaled, (x, y), scaled)

    if ref_frames:
        draw_row(0, 'REF', 'yellow', ref_frames)
        draw_row(1, 'NEW', 'cyan', test_frames)
    else:
        draw_row(0, 'TEST', 'cyan', test_frames)

    img.save(output)
    print(f'Saved comparison: {output} ({img.width}x{img.height})')
    return output


def main():
    parser = argparse.ArgumentParser(description='Compare SHP sprite frames side-by-side')
    parser.add_argument('--reference', '-r', help='Reference SHP (e.g. truk.shp)')
    parser.add_argument('--test', '-t', required=True, help='Test/generated SHP (e.g. expo.shp)')
    parser.add_argument('--mod', '-m', default='ra', help='Mod for test SHP extraction (default: ra)')
    parser.add_argument('--ref-mod', help='Mod for reference SHP (defaults to --mod)')
    parser.add_argument('--output', '-o', default='comparison.png', help='Output image path')
    parser.add_argument('--scale', '-s', type=int, default=3, help='Scale factor (default: 3)')
    args = parser.parse_args()

    repo_root = find_repo_root()
    if not repo_root:
        print("Error: Can't find OpenRA repo root (need bin/OpenRA.Utility.dll)", file=sys.stderr)
        sys.exit(1)

    with tempfile.TemporaryDirectory(prefix='compare-sprites-') as tmpdir:
        # Extract test SHP
        print(f'Extracting {args.test}...')
        test_pngs = extract_frames(args.test, args.mod, repo_root, tmpdir)
        if not test_pngs:
            print(f'Error: No frames extracted from {args.test}', file=sys.stderr)
            sys.exit(1)
        test_frames = pick_direction_frames(test_pngs)
        print(f'  {len(test_pngs)} frames, picked {len(test_frames)} directions')

        # Extract reference SHP if provided
        ref_frames = None
        if args.reference:
            ref_mod = args.ref_mod or args.mod
            ref_dir = os.path.join(tmpdir, 'ref')
            os.makedirs(ref_dir)
            print(f'Extracting {args.reference} (mod: {ref_mod})...')
            ref_pngs = extract_frames(args.reference, ref_mod, repo_root, ref_dir)
            if not ref_pngs:
                print(f'Warning: No frames from {args.reference}, showing test only', file=sys.stderr)
            else:
                ref_frames = pick_direction_frames(ref_pngs)
                print(f'  {len(ref_pngs)} frames, picked {len(ref_frames)} directions')

        # Build comparison
        out_path = str(Path(args.output).resolve())
        build_comparison(ref_frames, test_frames, out_path, args.scale)


if __name__ == '__main__':
    main()

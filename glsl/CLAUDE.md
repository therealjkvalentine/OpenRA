# glsl/ — GPU Shaders

12 GLSL shader files for the OpenGL 3.2+ rendering pipeline.

## Shaders

| File | Purpose |
|------|---------|
| `combined.vert` | Main sprite vertex shader (texture + palette coordinate mapping) |
| `combined.frag` | Main sprite fragment shader (palette sampling, channel masking, RGBA modes) |
| `model.vert` | 3D voxel model vertex shader |
| `model.frag` | Voxel fragment shader with Phong-style lighting |
| `postprocess.vert` | Base postprocess vertex shader (fullscreen quad) |
| `postprocess_textured.vert` | Textured postprocess vertex shader |
| `postprocess_tint.frag` | Color tinting effect |
| `postprocess_flash.frag` | Screen flash (damage, nuke) |
| `postprocess_menufade.frag` | Menu transition fade |
| `postprocess_chronoshift.frag` | Chronoshift teleport distortion |
| `postprocess_textured_vortex.frag` | Chronovortex spiral distortion |
| `postprocess_textured_sonic.frag` | Sonic blast wave effect |

## Notes
- Uses `{VERSION}` placeholder replaced at runtime for GLSL version compatibility
- Palette-indexed rendering: maps color indices through palette texture (classic RTS style)
- Separate RGBA channel masking for different sprite types

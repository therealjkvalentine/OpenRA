# OpenRA.Platforms.Default — Platform Abstraction Layer

Implements cross-platform graphics, audio, input, and fonts. 18 C# files.

## Namespace: `OpenRA.Platforms.Default`

## Components

| File | Purpose |
|------|---------|
| `DefaultPlatform.cs` | Factory implementing `IPlatform`; creates all platform components |
| `Sdl2PlatformWindow.cs` | SDL2 window: creation, resize, fullscreen, DPI scaling, display enumeration |
| `Sdl2GraphicsContext.cs` | OpenGL context management, buffer/texture creation |
| `Sdl2Input.cs` | Keyboard, mouse, gamepad input via SDL2 |
| `Sdl2HardwareCursor.cs` | Native OS cursor management |
| `OpenGL.cs` | OpenGL 3.2+ core API bindings (31KB, manual P/Invoke) |
| `OpenAlSoundEngine.cs` | 3D spatial audio, device enumeration, 256-source pool |
| `DummySoundEngine.cs` | No-op audio for headless server mode |
| `FreeTypeFont.cs` | TrueType font rasterization via FreeType |
| `Shader.cs` | GLSL shader compilation and uniform management |
| `Texture.cs` | GPU texture upload, mipmaps, filtering |
| `FrameBuffer.cs` | Render-to-texture targets |
| `VertexBuffer.cs` | Vertex/index GPU buffers |
| `ThreadedGraphicsContext.cs` | Render thread delegation (graphics work on dedicated thread) |
| `ThreadAffine.cs` | Abstract base enforcing thread-safe access |
| `MultiTapDetection.cs` | Double-tap gesture detection |

## Dependencies
OpenRA.Game, OpenRA-SDL2-CS (SDL2 bindings), OpenRA-OpenAL-CS (audio), OpenRA-Freetype6 (fonts)

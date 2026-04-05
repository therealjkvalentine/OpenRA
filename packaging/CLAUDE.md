# packaging/ — Release Packaging Scripts

Build scripts for distributable packages across all platforms.

## Structure

| File/Directory | Purpose |
|---------------|---------|
| `functions.sh` | Shared install/packaging helper functions |
| `format-docs.py` | Python formatter for generated API documentation |
| `.itch.toml` | Itch.io deployment configuration |
| `linux/buildpackage.sh` | AppImage builder for Linux |
| `macos/buildpackage.sh` | `.dmg` builder with code signing (Apple Developer cert) |
| `windows/buildpackage.sh` | NSIS `.exe` installer (cross-compiled via Wine on Ubuntu) |
| `source/buildpackage.sh` | Source tarball builder |

## Triggered By
Git tags: `release-*`, `playtest-*`, `devtest-*` → `.github/workflows/packaging.yml`

## Signing
- macOS: Apple Developer certificate
- Windows: Microsoft Authenticode via SignPath.io (official repo only)

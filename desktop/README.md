# Mole Desktop (Tauri v2 + Rust + React)

Native Windows desktop cleanup, uninstaller, disk analyzer, maintenance, and live health dashboard inspired by `tw93/Mole` and built according to [../DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md).

## Ready-to-Run Executable

- Standalone Release Binary: **`d:\project\Mole\desktop\Mole Desktop.exe`** (also at `src-tauri\target\release\mole-desktop.exe`).
- Frontend assets (`dist/`) and custom app icons (`src-tauri/icons/`) are embedded directly into the executable via `tauri/custom-protocol` — **no `localhost:1420` dev server is required**.

## Rebuild Instructions

Whenever you edit the React UI (`src/`) or Rust backend (`src-tauri/src/`):

```powershell
# 1. Bundle TypeScript + React + Tailwind CSS into dist/
cd d:\project\Mole\desktop
npm run build

# 2. Run Rust unit tests & build optimized Windows executable
cd d:\project\Mole\desktop\src-tauri
cargo test
cargo build --release
Copy-Item target\release\mole-desktop.exe "..\Mole Desktop.exe" -Force
```

## Core Modules

1. **Deep Clean** (`clean`): Multi-threaded `rayon` scanner for `%TEMP%`, CrashDumps, WER, INetCache, Browser HTTP/Code/GPU caches (Chrome, Edge, Brave, Firefox — strictly preserving logins, cookies & bookmarks), App caches (VS Code, Cursor, Discord, Vesktop, JetBrains), and Toolchain caches (`npm`, `yarn`, `pip`, `uv`, `cargo`).
2. **Dev Purge** (`purge`): Finds rebuildable project artifacts (`node_modules`, `target`, `.next`, `.turbo`, `.venv`, `.gradle`, `dist`, `build`) verified by parent manifests, with Mole's **7-day recent activity guard**.
3. **Installers** (`installer`): Locates `.msi`, `.exe` setups, `.msix`, `.iso` packages across Downloads, Desktop, Scoop, and WinGet caches; routes removals to the Recycle Bin.
4. **Disk Analyzer** (`analyze`): Interactive volume & folder drill-down explorer with proportional fill bars and Large Files (&ge; 20 MB) view.
5. **App Uninstaller** (`uninstall`): Queries Windows Registry (`HKLM` x64/x86 & `HKCU`), launches official vendor uninstallers, and recycles exact-match leftover directories.
6. **System Optimize** (`optimize`): Explicit, bounded maintenance tasks (`ipconfig /flushdns`, unlocked Explorer thumbcache refresh, scratch pruning, volume headroom diagnosis).
7. **System Status** (`status`): Live Health Score (`0–100`), per-core CPU bars, physical RAM & Swap meters, mounted disks, network RX/TX counters, and top processes.
8. **History & Protection Rules** (`history` + `whitelist` + `mo` CLI bridge): Audit trail in `%USERPROFILE%\.config\mole\operations.log`, fail-closed `whitelist.txt` & `purge_paths.txt` editor, and read-only `mo` CLI preset runner.

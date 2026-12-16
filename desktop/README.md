# Mole Desktop (Tauri v2 + Rust + React)

Native Windows & cross-platform desktop cleanup, uninstaller, disk analyzer, maintenance, and live health dashboard inspired by `tw93/Mole` and built according to [../DESIGN_SYSTEM.md](../DESIGN_SYSTEM.md).

## Highlights

- **8 Core Modules**:
  1. **Deep Clean** (`clean`): Multi-threaded scanner for `%TEMP%`, CrashDumps, WER, INetCache, Browser HTTP/Code/GPU caches (Chrome, Edge, Brave, Firefox — strictly preserving logins, cookies & bookmarks), App caches (VS Code, Cursor, Discord, Vesktop, JetBrains), and Toolchain caches (`npm`, `yarn`, `pip`, `uv`, `cargo`).
  2. **Dev Purge** (`purge`): Finds rebuildable project artifacts (`node_modules`, `target`, `.next`, `.turbo`, `.venv`, `.gradle`, `dist`, `build`) verified by parent project manifests, with Mole's **7-day recent activity guard**.
  3. **Installers** (`installer`): Locates `.msi`, `.exe` setups, `.msix`, `.iso` packages across Downloads, Desktop, Scoop, and WinGet caches; routes removals to the Recycle Bin.
  4. **Disk Analyzer** (`analyze`): Interactive volume & folder drill-down explorer with proportional fill bars and Large Files (&ge; 20 MB) view.
  5. **App Uninstaller** (`uninstall`): Queries Windows Registry (`HKLM` x64/x86 & `HKCU`), launches official vendor uninstallers, and recycles exact-match leftover directories.
  6. **System Optimize** (`optimize`): Explicit, bounded maintenance tasks (`ipconfig /flushdns`, unlocked Explorer thumbcache refresh, scratch pruning, volume headroom diagnosis).
  7. **System Status** (`status`): Live Health Score (`0–100`), per-core CPU bars, physical RAM & Swap meters, mounted disks, network RX/TX counters, and top processes.
  8. **History & Protection Rules** (`history` + `whitelist` + `mo` CLI bridge): Full audit trail in `%USERPROFILE%\.config\mole\operations.log`, fail-closed `whitelist.txt` & `purge_paths.txt` editor, and read-only `mo` CLI preset runner.
- **Hairline Isometric Interactive Figure (`strata`)**: Built on `@lucasmarkes/hairline` (`strata.js` + `hairline-strata.html`), validated against all 10 Hairline rules.
- **Safe by Default**: Boots with **Dry-Run Preview** enabled and **Recycle Bin** routing active, backed by `PathGuard` in `src-tauri/src/safety.rs`.

## Development & Build

### 1. Build Frontend (`dist/`)
```powershell
cd d:\project\Mole\desktop
npm install
npm run build
```

### 2. Run Desktop App (Rust + Tauri v2)
In Terminal 1 (Vite HMR dev server on `http://localhost:1420`):
```powershell
cd d:\project\Mole\desktop
npm run dev
```
In Terminal 2 (Native Rust Tauri window):
```powershell
cd d:\project\Mole\desktop\src-tauri
cargo run
```
*(Or build a standalone production `.exe` after `npm run build` via `cd src-tauri; cargo build --release`.)*

### 3. Verify Rust Tests & Lints
```powershell
cd d:\project\Mole\desktop\src-tauri
cargo test
cargo clippy --all-targets -- -D warnings
```

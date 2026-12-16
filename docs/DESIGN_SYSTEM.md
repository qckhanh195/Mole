# Mole Desktop — Design System & Architecture Guide

## 1. Product Vision & Architecture Overview

**Mole Desktop** brings the speed, discipline, and safety-first philosophy of the open-source `tw93/Mole` toolkit to a native **Windows 10/11** (and cross-platform) desktop experience built on **Tauri v2**.

Rather than a bloated background control center, Mole Desktop behaves like a **precision storage & maintenance instrument**: every destructive action is **previewable (Dry-Run)**, guarded by **hard path protection & user whitelists**, routed to the **Windows Recycle Bin** where recoverable, and recorded in `%USERPROFILE%\.config\mole\operations.log`.

### 1.1. Technology Stack
* **Desktop Runtime:** **Tauri v2** (`src-tauri/lib.rs` + `capabilities/default.json`, ~6–10 MB binary, zero bundled Chromium).
* **Core Engine (Rust):**
  * `rayon` + `walkdir` — parallel directory traversal with bounded depth and cancellation/skip accounting.
  * `trash` — native OS Recycle Bin routing (`SHFileOperation` / `IFileOperation` on Windows).
  * `sysinfo` — real-time CPU (per-core & total), RAM/Swap, disk volume usage, network RX/TX, and top processes.
  * `winreg` *(Windows)* — fast Registry enumeration (`HKLM` / `HKCU` `CurrentVersion\Uninstall` + `WOW6432Node`) for installed apps.
  * `thiserror` + `chrono` — typed, panic-free error hierarchy (`MoleError`) and structured operation logging.
  * **Mole CLI Bridge (`mo`)** — optional detection and read-only JSON execution when `mo` CLI is installed on the host.
* **Frontend (UI):**
  * **React 19 + TypeScript + Vite**
  * **Tailwind CSS + shadcn/ui primitives** (`Button`, `Checkbox`, `Switch`, `Badge`, `Tabs`, `ScrollArea`, `Dialog`, `Tooltip`, `Progress`, `Input`) styled directly with `mole-ui` CSS tokens.
  * **`@lucasmarkes/hairline` Isometric Engine** — single-stroke interactive isometric vector figure (`strata`) in the hero/idle stage that responds to pointer movement via spring physics without decorative bloat.

---

## 2. Visual Design System (`mole-ui`)

Grounded in `frontend-design` principles and Windows 11 Fluent dark surfaces: **high-contrast telemetry, quiet chrome, zero decorative gradients or emoji placeholders, and strict tabular alignment**. Boldness is spent in one place per screen — either the interactive **Hairline storage strata figure** at rest or the **Hero reclaimable byte readout** during review.

### 2.1. Color Tokens

**Dark Mode** is the canonical theme so storage proportions, risk badges, and Hairline strokes read immediately.

| CSS Variable | Hex | RGB | Role & Usage |
| :--- | :--- | :--- | :--- |
| `--bg-base` | `#0F1117` | `15, 17, 23` | Main window canvas & Hairline ground fill |
| `--bg-surface` | `#181B24` | `24, 27, 36` | Left navigation rail, primary panels, table containers |
| `--bg-elevated` | `#222634` | `34, 38, 52` | Row hover states, active nav pill, dialogs, popovers |
| `--border-subtle` | `#2A2F3F` | `42, 47, 63` | Hairline 1px panel dividers and row rules |
| `--primary` | `#10B981` | `16, 185, 129` | Safe reclaimable bytes, primary scan/clean actions, Hairline `.hi` stroke |
| `--primary-hover` | `#059669` | `5, 150, 105` | Primary CTA hover & active press state |
| `--accent-blue` | `#3B82F6` | `59, 130, 246` | Active scan streaming progress, telemetry sparklines, Dry-Run mode indicator |
| `--warning` | `#F59E0B` | `245, 158, 11` | Redownloadable toolchains, recent (<7d) artifacts, large files |
| `--danger` | `#EF4444` | `239, 68, 68` | Permanent deletion badge, elevated system targets, refusal alerts |
| `--text-primary` | `#F3F4F6` | `243, 244, 246` | Primary headings, item names, byte counts |
| `--text-secondary` | `#9CA3AF` | `156, 163, 175` | Middle-truncated file paths, secondary descriptions, timestamps |
| `--text-muted` | `#6B7280` | `107, 114, 128` | Disabled controls, keyboard shortcut hints, skipped reasons |

### 2.2. Typography & Numeric Discipline

* **UI Sans:** `'Segoe UI Variable Text', 'Segoe UI', 'Inter', system-ui, sans-serif` — clean sentence-case labels (no tracked-out ALL-CAPS eyebrows).
* **Technical Mono:** `'JetBrains Mono', 'Cascadia Code', Consolas, monospace` — mandatory `font-variant-numeric: tabular-nums` on every byte size, file count, percentage, duration, and path so columns never jitter during multi-threaded scanning.

| Role | Size | Weight | Line Height | Notes |
| :--- | :--- | :--- | :--- | :--- |
| **Hero Metric (Reclaimable / Health Score)** | `44px` | `700` | `1.08` | Mono `tabular-nums`, tight `-0.02em` tracking |
| **View Title** | `22px` | `600` | `1.3` | Sentence case, paired with a single plain-verb subtitle |
| **Section Header** | `15px` | `600` | `1.4` | Left-aligned with inline item/size summary |
| **Body / Item Name** | `13.5px` | `500` | `1.45` | Left-aligned, truncated cleanly on overflow |
| **Path / Telemetry Metadata** | `12px` | `400` | `1.4` | Mono, middle-truncated (`C:\Users\Admin\…\Temp`) |

### 2.3. Window Grid & Spatial Hierarchy

* **Default Window:** `1120px × 740px` (`minWidth: 940px`, `minHeight: 620px`), centered on launch.
* **Top Status Strip (`40px` height):** Displays active safety mode (**Dry-Run Preview** toggle vs **Live Execution**), Recycle Bin vs Permanent routing badge, quick health indicator (CPU / RAM / Free Disk), and `mo` CLI bridge status.
* **Left Navigation Rail (`232px` fixed width):** Grouped by workflow intent rather than flat generic tabs:
  * **Cleanup**
    1. `Deep Clean` (`mo clean` — User Temp, Browser Caches, App Caches, Crash Dumps, System Temp)
    2. `Dev Purge` (`mo purge` — `node_modules`, `target`, `dist`, `.venv`, `.gradle` with 7-day activity guard)
    3. `Installers` (`mo installer` — `.msi`, `.exe` setups, `.msix`, `.iso` archives in Downloads/Desktop)
  * **Inspect & Manage**
    4. `Disk Analyzer` (`mo analyze` — Directory size breakdown, drill-down explorer & large files)
    5. `App Uninstaller` (`mo uninstall` — Installed Windows apps, vendor uninstaller + leftover recycle)
    6. `Optimize` (`mo optimize` — Bounded maintenance: DNS flush, thumbnail/icon check, network diagnostics)
    7. `System Status` (`mo status` — Live Health Score, CPU cores, Memory, Disks, Network & Top Processes)
  * **Safety**
    8. `History & Rules` (`mo history` + `--whitelist` — `operations.log` audit trail, protected whitelist editor, `mo` CLI bridge)
* **Main Workspace:** Left-aligned header, scrollable data surface with `10px`–`12px` radius panels (`1px solid var(--border-subtle)`, zero heavy drop-shadows), and a persistent **Bottom Action Dock (`64px`)** containing selection totals and the pill-shaped primary CTA (`border-radius: 9999px`).

### 2.4. Hairline Isometric Figure (`strata`)

Instead of emoji icons or spinning CSS loaders on the idle stage, Mole Desktop embeds an authentic **Hairline** figure (`400 × 320` viewBox) built on `@lucasmarkes/hairline`'s kernel and ten rules:
* **Concept (`strata`):** A `7 × 7` field of rounded storage blocks resting on an isometric plinth (`Cam(45, 0.5, 1.66)`). At rest, the blocks form a deliberate geological ridge representing accumulated cache strata, crowned by a `3 × 3` dot locus on the peak block.
* **Pointer Gesture:** Moving the pointer projects onto the static ground plane (`unproj(C, sx, sy, 0)` — Rule 01: hit areas never move). Blocks within reach lift smoothly on individual springs (`k: 100, c: 18, m: 1` — Rule 08), switching only their silhouette stroke to `.hi` emerald (`#10B981` — Rule 04) above the reclaim threshold, while the corner read-out outside the SVG reports sector coordinates (`sector 3·5` or `rest` — Rule 10).
* **Zero Idle Cost:** Driven strictly by `HL.register(stage, tick)`, sleeping completely as soon as springs settle or when scrolled offscreen (Rule 07).

---

## 3. Safety & Engineering Invariants

Every backend module in `desktop/src-tauri/src/` enforces Mole's core safety rules and `rust-best-practices`:

1. **Single Deletion Funnel (`safety::delete_target`):**
   * All removals pass through `PathGuard::validate_for_deletion(&path, &whitelist)`.
   * Hard-refuses filesystem roots (`C:\`, `/`), OS directories (`C:\Windows\System32`, `C:\Windows\SysWOW64`, `C:\Program Files`, `C:\Program Files (x86)`, `/System`, `/usr`), user profile roots (`%USERPROFILE%`, `Documents`, `Desktop` root itself), `.git` repositories, and credential folders (`.ssh`, `.gnupg`, `KeePass`, browser `Login Data` / `Cookies`).
   * **Fail-Closed Whitelist:** Reads `%USERPROFILE%\.config\mole\whitelist.txt`. If the whitelist file exists on disk but cannot be read, cleanup commands abort with `MoleError::WhitelistUnreadable` rather than running unprotected.
2. **Dry-Run Parity & Honest Accounting:**
   * Every destructive command accepts `dry_run: bool`. In dry-run mode, zero bytes are modified on disk, exact previewable items and sizes are returned, and skipped/locked items are counted separately from freed bytes.
3. **Recycle Bin First where Expected:**
   * `Disk Analyzer` ad-hoc deletions, `Installers`, and `App Uninstaller` leftovers route to the OS Recycle Bin via `trash::delete`.
   * `Deep Clean` and `Dev Purge` support both **Recycle Bin (Safe default in GUI)** and **Permanent Delete** (matching CLI `mo clean` / `mo purge` when explicitly toggled).
4. **Operation Log Compatibility:**
   * Every real action (and refusal) appends structured lines to `%USERPROFILE%\.config\mole\operations.log` with timestamp, command, run ID, action (`removed`, `recycled`, `skipped`, `failed`), byte size, and path — viewable and filterable in `History & Rules`.
5. **Idiomatic Rust (`rust-best-practices`):**
   * Zero `.unwrap()` or `.expect()` in production command paths; errors use `thiserror` (`MoleError`) serialized cleanly across Tauri IPC.
   * Borrowing (`&Path`, `&str`, `&[T]`) preferred over cloning; `Copy` derived on small value enums (`CleanupMethod`, `RiskLevel`, `ScanPhase`).
   * Real-time scan progress streamed via `tauri::ipc::Channel<ScanProgress>` so the UI stays at 60 FPS even across 100k+ files.

---

## 4. Directory Structure (`desktop/`)

```text
desktop/
├── index.html
├── package.json
├── tsconfig.json
├── vite.config.ts
├── src/
│   ├── main.tsx
│   ├── App.tsx
│   ├── index.css                  # mole-ui CSS variables & tabular typography
│   ├── types/mole.ts              # Strict TypeScript IPC contracts
│   ├── lib/
│   │   ├── api.ts                 # Typed Tauri invoke + Channel wrappers (with browser fallback preview)
│   │   ├── format.ts              # Byte formatting, middle-path truncation, relative age
│   │   └── hairline-kernel.ts     # @lucasmarkes/hairline kernel + 'strata' figure mount
│   └── components/
│       ├── ui/                    # shadcn/ui primitives (button, badge, checkbox, switch, dialog, etc.)
│       ├── HairlineStrata.tsx     # Interactive isometric storage strata canvas
│       ├── Sidebar.tsx            # 8-module navigation rail + disk meter
│       ├── TopBar.tsx             # Dry-run safety switch, Recycle mode & telemetry pills
│       └── views/
│           ├── DeepCleanView.tsx
│           ├── DevPurgeView.tsx
│           ├── InstallersView.tsx
│           ├── DiskAnalyzerView.tsx
│           ├── UninstallerView.tsx
│           ├── OptimizeView.tsx
│           ├── SystemStatusView.tsx
│           └── HistoryRulesView.tsx
└── src-tauri/
    ├── Cargo.toml
    ├── build.rs
    ├── tauri.conf.json
    ├── capabilities/
    │   └── default.json
    ├── icons/
    └── src/
        ├── main.rs
        ├── lib.rs
        ├── error.rs               # thiserror MoleError
        ├── models.rs              # Shared domain & IPC structs
        ├── safety.rs              # PathGuard, Whitelist, Recycle/Delete funnel, operations.log
        ├── commands.rs            # #[tauri::command] handlers + Channel progress streaming
        └── engine/
            ├── mod.rs
            ├── clean.rs           # User/App/Browser/Dev/System cache scanner & cleaner
            ├── purge.rs           # Stale build artifact scanner (7-day guard)
            ├── installers.rs      # Downloads/Desktop/Cache installer finder
            ├── analyze.rs         # Fast parallel directory & large-file analyzer
            ├── uninstall.rs       # Windows Registry app inventory & leftover scanner
            ├── optimize.rs        # Bounded Windows/cross-platform maintenance tasks
            ├── status.rs          # sysinfo Health Score, CPU, RAM, Disk, Network, Processes
            └── cli_bridge.rs      # Optional 'mo' CLI detector & JSON runner
```
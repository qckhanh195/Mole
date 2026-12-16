use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, AtomicUsize, Ordering};

use rayon::prelude::*;
use tauri::ipc::Channel;
use walkdir::WalkDir;

use crate::error::MoleError;
use crate::models::{CleanCategory, RiskLevel, ScanProgress};
use crate::safety::{is_whitelisted, SafetyContext};

struct CategorySpec {
    id: &'static str,
    group: &'static str,
    name: &'static str,
    description: &'static str,
    risk: RiskLevel,
    paths: Vec<PathBuf>,
    preserve_root: bool,
    requires_admin: bool,
    default_selected: bool,
}

fn collect_firefox_cache_dirs(local_app_data: &Path) -> Vec<PathBuf> {
    let profiles_dir = local_app_data
        .join("Mozilla")
        .join("Firefox")
        .join("Profiles");
    let Ok(entries) = fs::read_dir(profiles_dir) else {
        return Vec::new();
    };
    entries
        .flatten()
        .map(|e| e.path().join("cache2").join("entries"))
        .filter(|p| p.exists())
        .collect()
}

fn collect_jetbrains_cache_dirs(local_app_data: &Path) -> Vec<PathBuf> {
    let jb_root = local_app_data.join("JetBrains");
    let Ok(entries) = fs::read_dir(jb_root) else {
        return Vec::new();
    };
    let mut out = Vec::new();
    for entry in entries.flatten() {
        let p = entry.path();
        if p.is_dir() {
            for leaf in ["caches", "log", "tmp"] {
                let candidate = p.join(leaf);
                if candidate.exists() {
                    out.push(candidate);
                }
            }
        }
    }
    out
}

fn build_clean_specs() -> Vec<CategorySpec> {
    let mut specs = Vec::new();
    let local_app = env::var_os("LOCALAPPDATA").map(PathBuf::from);
    let roaming_app = env::var_os("APPDATA").map(PathBuf::from);
    let home = dirs::home_dir();

    // 1. User Essentials
    specs.push(CategorySpec {
        id: "user_temp",
        group: "User essentials",
        name: "User temporary files",
        description: "Scratch files and transient installers in %TEMP% (in-use files are skipped automatically)",
        risk: RiskLevel::Safe,
        paths: vec![env::temp_dir()],
        preserve_root: true,
        requires_admin: false,
        default_selected: true,
    });

    if let Some(ref local) = local_app {
        specs.push(CategorySpec {
            id: "crash_dumps",
            group: "User essentials",
            name: "Application crash dumps",
            description: "Process memory dumps in AppData\\Local\\CrashDumps & Windows Error Reporting archives",
            risk: RiskLevel::Safe,
            paths: vec![
                local.join("CrashDumps"),
                local
                    .join("Microsoft")
                    .join("Windows")
                    .join("WER")
                    .join("ReportArchive"),
                local
                    .join("Microsoft")
                    .join("Windows")
                    .join("WER")
                    .join("ReportQueue"),
            ],
            preserve_root: true,
            requires_admin: false,
            default_selected: true,
        });

        specs.push(CategorySpec {
            id: "inet_webcache",
            group: "User essentials",
            name: "Windows Web & INet cache",
            description: "Temporary HTTP resources cached by Windows Shell and WebView host",
            risk: RiskLevel::Safe,
            paths: vec![local
                .join("Microsoft")
                .join("Windows")
                .join("INetCache")
                .join("IE")],
            preserve_root: true,
            requires_admin: false,
            default_selected: true,
        });

        specs.push(CategorySpec {
            id: "gpu_shader_cache",
            group: "User essentials",
            name: "DirectX & GPU shader caches",
            description:
                "Compiled D3D/NVIDIA/AMD shader binaries (rebuilt on next game or app launch)",
            risk: RiskLevel::Rebuildable,
            paths: vec![
                local.join("D3DSCache"),
                local.join("NVIDIA").join("DXCache"),
                local.join("NVIDIA").join("GLCache"),
                local.join("AMD").join("DxCache"),
            ],
            preserve_root: true,
            requires_admin: false,
            default_selected: false,
        });

        // 2. Browsers (strictly HTTP/Code/GPU cache leaves; profiles, cookies, logins remain untouched)
        let chrome_def = local
            .join("Google")
            .join("Chrome")
            .join("User Data")
            .join("Default");
        specs.push(CategorySpec {
            id: "chrome_cache",
            group: "Browsers",
            name: "Google Chrome HTTP & Code cache",
            description: "Network cache, V8 bytecode cache, and GPU shader cache (preserves logins, cookies & history)",
            risk: RiskLevel::Safe,
            paths: vec![
                chrome_def.join("Cache").join("Cache_Data"),
                chrome_def.join("Code Cache"),
                chrome_def.join("GPUCache"),
            ],
            preserve_root: true,
            requires_admin: false,
            default_selected: true,
        });

        let edge_def = local
            .join("Microsoft")
            .join("Edge")
            .join("User Data")
            .join("Default");
        specs.push(CategorySpec {
            id: "edge_cache",
            group: "Browsers",
            name: "Microsoft Edge HTTP & Code cache",
            description: "Edge network, V8 code, and GPU cache leaves (preserves browser sessions & bookmarks)",
            risk: RiskLevel::Safe,
            paths: vec![
                edge_def.join("Cache").join("Cache_Data"),
                edge_def.join("Code Cache"),
                edge_def.join("GPUCache"),
            ],
            preserve_root: true,
            requires_admin: false,
            default_selected: true,
        });

        let brave_def = local
            .join("BraveSoftware")
            .join("Brave-Browser")
            .join("User Data")
            .join("Default");
        specs.push(CategorySpec {
            id: "brave_cache",
            group: "Browsers",
            name: "Brave Browser cache",
            description: "Brave HTTP, Code Cache, and GPUCache leaves",
            risk: RiskLevel::Safe,
            paths: vec![
                brave_def.join("Cache").join("Cache_Data"),
                brave_def.join("Code Cache"),
                brave_def.join("GPUCache"),
            ],
            preserve_root: true,
            requires_admin: false,
            default_selected: true,
        });

        let ff_dirs = collect_firefox_cache_dirs(local);
        if !ff_dirs.is_empty() {
            specs.push(CategorySpec {
                id: "firefox_cache",
                group: "Browsers",
                name: "Mozilla Firefox cache2",
                description: "Firefox HTTP disk cache entries across local profiles",
                risk: RiskLevel::Safe,
                paths: ff_dirs,
                preserve_root: true,
                requires_admin: false,
                default_selected: true,
            });
        }

        let jb_dirs = collect_jetbrains_cache_dirs(local);
        if !jb_dirs.is_empty() {
            specs.push(CategorySpec {
                id: "jetbrains_caches",
                group: "App caches",
                name: "JetBrains IDE caches & logs",
                description: "Index caches and diagnostic logs for IntelliJ, RustRover, WebStorm, PyCharm (LocalHistory preserved)",
                risk: RiskLevel::Rebuildable,
                paths: jb_dirs,
                preserve_root: true,
                requires_admin: false,
                default_selected: false,
            });
        }

        // 4. Developer Tools
        specs.push(CategorySpec {
            id: "npm_pnpm_cache",
            group: "Developer tools",
            name: "npm & Yarn download caches",
            description:
                "Cached registry tarballs in npm-cache and Yarn Cache (redownloaded on demand)",
            risk: RiskLevel::Rebuildable,
            paths: vec![
                local.join("npm-cache").join("_cacache"),
                local.join("Yarn").join("Cache"),
            ],
            preserve_root: true,
            requires_admin: false,
            default_selected: true,
        });

        specs.push(CategorySpec {
            id: "python_pip_uv_cache",
            group: "Developer tools",
            name: "Python pip & uv wheel caches",
            description:
                "Downloaded Python HTTP and wheel build caches in AppData\\Local\\pip & uv",
            risk: RiskLevel::Rebuildable,
            paths: vec![
                local.join("pip").join("Cache"),
                local.join("uv").join("cache"),
            ],
            preserve_root: true,
            requires_admin: false,
            default_selected: true,
        });
    }

    if let Some(ref roaming) = roaming_app {
        specs.push(CategorySpec {
            id: "vscode_caches",
            group: "App caches",
            name: "VS Code & Cursor runtime caches",
            description: "Electron HTTP cache, V8 CachedData, and old session logs (extensions & settings untouched)",
            risk: RiskLevel::Safe,
            paths: vec![
                roaming.join("Code").join("Cache").join("Cache_Data"),
                roaming.join("Code").join("CachedData"),
                roaming.join("Code").join("logs"),
                roaming.join("Cursor").join("Cache").join("Cache_Data"),
                roaming.join("Cursor").join("CachedData"),
                roaming.join("Cursor").join("logs"),
            ],
            preserve_root: true,
            requires_admin: false,
            default_selected: true,
        });

        specs.push(CategorySpec {
            id: "discord_vesktop_cache",
            group: "App caches",
            name: "Discord & Vesktop media cache",
            description:
                "Cached embeds, avatars, and Electron code cache (sessions and themes preserved)",
            risk: RiskLevel::Safe,
            paths: vec![
                roaming.join("discord").join("Cache").join("Cache_Data"),
                roaming.join("discord").join("Code Cache"),
                roaming.join("discord").join("GPUCache"),
                roaming
                    .join("vesktop")
                    .join("sessionData")
                    .join("Cache")
                    .join("Cache_Data"),
                roaming
                    .join("vesktop")
                    .join("sessionData")
                    .join("Code Cache"),
            ],
            preserve_root: true,
            requires_admin: false,
            default_selected: true,
        });
    }

    if let Some(ref h) = home {
        specs.push(CategorySpec {
            id: "cargo_registry_cache",
            group: "Developer tools",
            name: "Rust Cargo .crate archive cache",
            description: "Compressed .crate archives in ~/.cargo/registry/cache (unpacked sources & toolchains stay intact)",
            risk: RiskLevel::Rebuildable,
            paths: vec![h.join(".cargo").join("registry").join("cache")],
            preserve_root: true,
            requires_admin: false,
            default_selected: false,
        });
    }

    #[cfg(windows)]
    {
        specs.push(CategorySpec {
            id: "windows_system_temp",
            group: "System caches",
            name: "Windows System Temp (C:\\Windows\\Temp)",
            description: "OS-level temporary installer and service files (requires Administrator elevation to clean)",
            risk: RiskLevel::Review,
            paths: vec![PathBuf::from(r"C:\Windows\Temp")],
            preserve_root: true,
            requires_admin: true,
            default_selected: false,
        });
    }

    specs
}

pub fn scan_clean_categories(
    ctx: &SafetyContext,
    progress: Option<&Channel<ScanProgress>>,
) -> Result<Vec<CleanCategory>, MoleError> {
    let whitelist = ctx.load_whitelist()?;
    let specs = build_clean_specs();
    let total_specs = specs.len().max(1);
    let completed = AtomicUsize::new(0);
    let cumulative_files = AtomicU64::new(0);
    let cumulative_bytes = AtomicU64::new(0);

    let mut categories: Vec<CleanCategory> = specs
        .into_par_iter()
        .filter_map(|spec| {
            let existing_paths: Vec<PathBuf> =
                spec.paths.into_iter().filter(|p| p.exists()).collect();
            let step = completed.fetch_add(1, Ordering::Relaxed) + 1;
            if existing_paths.is_empty() {
                return None;
            }

            let mut cat_bytes = 0_u64;
            let mut cat_files = 0_u64;
            let mut active_targets = Vec::new();
            let mut sample_files = Vec::new();
            let mut whitelisted_all = true;

            for root in &existing_paths {
                if is_whitelisted(root, &whitelist) {
                    continue;
                }
                whitelisted_all = false;
                active_targets.push(root.display().to_string());

                for entry in WalkDir::new(root)
                    .max_depth(8)
                    .follow_links(false)
                    .into_iter()
                    .flatten()
                {
                    if entry.file_type().is_file() {
                        let p = entry.path();
                        if is_whitelisted(p, &whitelist) {
                            continue;
                        }
                        let len = entry.metadata().map_or(0, |m| m.len());
                        cat_bytes += len;
                        cat_files += 1;
                        if sample_files.len() < 6 {
                            sample_files.push(p.display().to_string());
                        }
                    }
                }
            }

            let all_files = cumulative_files.fetch_add(cat_files, Ordering::Relaxed) + cat_files;
            let all_bytes = cumulative_bytes.fetch_add(cat_bytes, Ordering::Relaxed) + cat_bytes;

            if let Some(ch) = progress {
                let pct = ((step * 100) / total_specs).min(100) as u8;
                let current_display = existing_paths
                    .first()
                    .map_or_else(String::new, |p| p.display().to_string());
                let _ = ch.send(ScanProgress {
                    phase: spec.name.to_string(),
                    current_path: current_display,
                    scanned_files: all_files,
                    discovered_bytes: all_bytes,
                    percent: pct,
                });
            }

            if whitelisted_all {
                return Some(CleanCategory {
                    id: spec.id.to_string(),
                    group: spec.group.to_string(),
                    name: spec.name.to_string(),
                    description: spec.description.to_string(),
                    risk: RiskLevel::Protected,
                    size_bytes: 0,
                    file_count: 0,
                    target_paths: Vec::new(),
                    sample_files: Vec::new(),
                    preserve_root: spec.preserve_root,
                    requires_admin: spec.requires_admin,
                    default_selected: false,
                    skipped_reason: Some("Protected by user whitelist".into()),
                });
            }

            if cat_bytes == 0 && cat_files == 0 {
                return None;
            }

            Some(CleanCategory {
                id: spec.id.to_string(),
                group: spec.group.to_string(),
                name: spec.name.to_string(),
                description: spec.description.to_string(),
                risk: spec.risk,
                size_bytes: cat_bytes,
                file_count: cat_files,
                target_paths: active_targets,
                sample_files,
                preserve_root: spec.preserve_root,
                requires_admin: spec.requires_admin,
                default_selected: spec.default_selected && !spec.requires_admin,
                skipped_reason: None,
            })
        })
        .collect();

    categories.sort_by(|a, b| {
        b.size_bytes
            .cmp(&a.size_bytes)
            .then_with(|| a.id.cmp(&b.id))
    });
    Ok(categories)
}

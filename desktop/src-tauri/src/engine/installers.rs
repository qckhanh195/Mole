use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use walkdir::WalkDir;

use crate::error::MoleError;
use crate::models::InstallerItem;
use crate::safety::{is_whitelisted, SafetyContext};

fn candidate_installer_roots() -> Vec<(&'static str, PathBuf)> {
    let mut roots = Vec::new();
    if let Some(home) = dirs::home_dir() {
        let downloads = home.join("Downloads");
        if downloads.exists() {
            roots.push(("Downloads", downloads));
        }
        let desktop = home.join("Desktop");
        if desktop.exists() {
            roots.push(("Desktop", desktop));
        }
        let scoop_cache = home.join("scoop").join("cache");
        if scoop_cache.exists() {
            roots.push(("Scoop Cache", scoop_cache));
        }
    }
    if let Some(local) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) {
        let winget = local.join("Temp").join("WinGet");
        if winget.exists() {
            roots.push(("WinGet Downloads", winget));
        }
    }
    roots
}

fn is_installer_file(path: &Path) -> Option<String> {
    let ext = path.extension()?.to_str()?.to_lowercase();
    let stem = path.file_stem()?.to_str()?.to_lowercase();

    match ext.as_str() {
        "msi" | "msix" | "msixbundle" | "appx" | "appxbundle" | "iso" | "dmg" | "pkg" => {
            Some(ext.to_uppercase())
        }
        "exe" => {
            const SETUP_TOKENS: &[&str] = &[
                "setup",
                "install",
                "installer",
                "-x64",
                "_x64",
                "win64",
                "win32",
                "bootstrap",
                "update",
            ];
            if SETUP_TOKENS.iter().any(|tok| stem.contains(tok)) {
                Some("EXE Setup".into())
            } else {
                None
            }
        }
        _ => None,
    }
}

pub fn scan_installer_files(ctx: &SafetyContext) -> Result<Vec<InstallerItem>, MoleError> {
    let whitelist = ctx.load_whitelist()?;
    let now = SystemTime::now();
    let mut items = Vec::new();
    let mut counter = 0_usize;

    for (source_label, root) in candidate_installer_roots() {
        if is_whitelisted(&root, &whitelist) {
            continue;
        }
        for entry in WalkDir::new(&root)
            .max_depth(2)
            .follow_links(false)
            .into_iter()
            .flatten()
        {
            if !entry.file_type().is_file() {
                continue;
            }
            let path = entry.path();
            if is_whitelisted(path, &whitelist) {
                continue;
            }
            let Some(ext_badge) = is_installer_file(path) else {
                continue;
            };
            let Ok(meta) = fs::symlink_metadata(path) else {
                continue;
            };
            let size_bytes = meta.len();
            // Skip tiny stub files (< 256 KB)
            if size_bytes < 256 * 1024 {
                continue;
            }
            let modified_days_ago = meta
                .modified()
                .ok()
                .and_then(|m| now.duration_since(m).ok())
                .map_or(0, |d| d.as_secs() / 86_400);

            let file_name = path
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("installer")
                .to_string();

            counter += 1;
            items.push(InstallerItem {
                id: format!("inst-{counter}"),
                file_name,
                path: path.display().to_string(),
                source_group: source_label.to_string(),
                extension: ext_badge,
                size_bytes,
                modified_days_ago,
                // Pre-select installers >= 14 days old, matching Mole CLI (Windows)
                default_selected: modified_days_ago >= 14,
            });
        }
    }

    items.sort_by(|a, b| {
        b.size_bytes
            .cmp(&a.size_bytes)
            .then_with(|| a.path.cmp(&b.path))
    });
    Ok(items)
}

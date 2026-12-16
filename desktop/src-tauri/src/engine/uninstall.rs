use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::process::Command;

use crate::error::MoleError;
use crate::models::{AppLeftover, InstalledApp};
use crate::safety::{is_whitelisted, measure_path_bytes, SafetyContext};

#[cfg(windows)]
pub fn list_installed_apps() -> Result<Vec<InstalledApp>, MoleError> {
    use winreg::enums::{HKEY_CURRENT_USER, HKEY_LOCAL_MACHINE, KEY_READ};
    use winreg::RegKey;

    let hives = [
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
            "Registry (x64)",
        ),
        (
            HKEY_LOCAL_MACHINE,
            r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall",
            "Registry (x86)",
        ),
        (
            HKEY_CURRENT_USER,
            r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
            "User Registry",
        ),
    ];

    let mut seen = HashSet::new();
    let mut apps = Vec::new();

    for (root_hkey, subkey_path, source_label) in hives {
        let root = RegKey::predef(root_hkey);
        let Ok(uninstall_key) = root.open_subkey_with_flags(subkey_path, KEY_READ) else {
            continue;
        };

        for sub_name in uninstall_key.enum_keys().flatten() {
            let Ok(app_key) = uninstall_key.open_subkey_with_flags(&sub_name, KEY_READ) else {
                continue;
            };

            let sys_comp: u32 = app_key.get_value("SystemComponent").unwrap_or(0);
            if sys_comp == 1 {
                continue;
            }
            let release_type: String = app_key.get_value("ReleaseType").unwrap_or_default();
            if matches!(
                release_type.as_str(),
                "Security Update" | "UpdateRollup" | "Hotfix"
            ) {
                continue;
            }

            let name: String = app_key.get_value("DisplayName").unwrap_or_default();
            let trimmed_name = name.trim();
            if trimmed_name.is_empty() {
                continue;
            }

            let version: String = app_key.get_value("DisplayVersion").unwrap_or_default();
            let dedup_key = format!(
                "{}::{}",
                trimmed_name.to_lowercase(),
                version.to_lowercase()
            );
            if !seen.insert(dedup_key) {
                continue;
            }

            let publisher: String = app_key.get_value("Publisher").unwrap_or_default();
            let install_date: String = app_key.get_value("InstallDate").unwrap_or_default();
            let install_location: Option<String> = app_key
                .get_value::<String, _>("InstallLocation")
                .ok()
                .map(|s| s.trim().trim_matches('"').to_string())
                .filter(|s| !s.is_empty());
            let uninstall_string: Option<String> = app_key
                .get_value::<String, _>("UninstallString")
                .ok()
                .map(|s| s.trim().to_string())
                .filter(|s| !s.is_empty());

            // Registry EstimatedSize is stored in KiB
            let est_kb: u64 = app_key
                .get_value::<u32, _>("EstimatedSize")
                .map_or(0, u64::from);
            let estimated_size_bytes = est_kb.saturating_mul(1024);

            apps.push(InstalledApp {
                id: sub_name,
                name: trimmed_name.to_string(),
                version,
                publisher,
                install_date,
                install_location,
                uninstall_string,
                source: source_label.to_string(),
                estimated_size_bytes,
            });
        }
    }

    apps.sort_by(|a, b| {
        b.estimated_size_bytes
            .cmp(&a.estimated_size_bytes)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });
    Ok(apps)
}

#[cfg(not(windows))]
pub fn list_installed_apps() -> Result<Vec<InstalledApp>, MoleError> {
    Ok(Vec::new())
}

/// Finds exact-name AppData leftovers tied specifically to `app_name` (never vendor-wide wildcards).
pub fn find_exact_app_leftovers(
    ctx: &SafetyContext,
    app_name: &str,
    install_location: Option<&str>,
) -> Result<Vec<AppLeftover>, MoleError> {
    let whitelist = ctx.load_whitelist()?;
    let clean_name = sanitize_exact_app_token(app_name);
    let mut leftovers = Vec::new();

    if clean_name.len() >= 4 {
        let mut bases: Vec<(&str, PathBuf)> = Vec::new();
        if let Some(local) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) {
            bases.push(("AppData\\Local", local));
        }
        if let Some(roaming) = std::env::var_os("APPDATA").map(PathBuf::from) {
            bases.push(("AppData\\Roaming", roaming));
        }

        for (label, base) in bases {
            let exact_dir = base.join(&clean_name);
            if exact_dir.is_dir()
                && !is_protected_app_store(&exact_dir)
                && !is_whitelisted(&exact_dir, &whitelist)
            {
                let (bytes, _) = measure_path_bytes(&exact_dir);
                if bytes > 0 {
                    leftovers.push(AppLeftover {
                        app_name: app_name.to_string(),
                        location_kind: label.to_string(),
                        path: exact_dir.display().to_string(),
                        size_bytes: bytes,
                    });
                }
            }
        }
    }

    if let Some(loc) = install_location {
        let loc_path = PathBuf::from(loc);
        if loc_path.is_dir()
            && !is_protected_app_store(&loc_path)
            && !is_whitelisted(&loc_path, &whitelist)
        {
            let (bytes, _) = measure_path_bytes(&loc_path);
            if bytes > 0 {
                leftovers.push(AppLeftover {
                    app_name: app_name.to_string(),
                    location_kind: "Install Folder".to_string(),
                    path: loc_path.display().to_string(),
                    size_bytes: bytes,
                });
            }
        }
    }

    Ok(leftovers)
}

fn sanitize_exact_app_token(name: &str) -> String {
    // Strip trailing version numbers like " (64-bit)" or " 2024" only when separated cleanly,
    // while refusing generic 1-3 character tokens.
    let base = name.split(" (").next().unwrap_or(name).trim();
    base.chars()
        .filter(|c| !matches!(c, '<' | '>' | ':' | '"' | '/' | '\\' | '|' | '?' | '*'))
        .collect::<String>()
        .trim()
        .to_string()
}

fn is_protected_app_store(path: &Path) -> bool {
    let lower = path.display().to_string().to_lowercase();
    // Never offer Steam, Epic Games, Microsoft, Google, or Apple shared roots as single-app leftovers
    const SHARED_VENDORS: &[&str] = &[
        "\\steam",
        "\\epic games",
        "\\microsoft",
        "\\windows",
        "\\packages",
        "\\google",
        "\\apple",
        "\\mozilla",
    ];
    SHARED_VENDORS
        .iter()
        .any(|tok| lower.ends_with(tok) || lower.contains(&format!("{tok}\\")))
}

pub fn trigger_vendor_uninstaller(
    ctx: &SafetyContext,
    app_name: &str,
    uninstall_cmd: &str,
    dry_run: bool,
) -> Result<String, MoleError> {
    let trimmed = uninstall_cmd.trim();
    if trimmed.is_empty() {
        return Err(MoleError::InvalidInput(format!(
            "No vendor uninstaller registered for `{app_name}`"
        )));
    }

    if dry_run {
        return Ok(format!(
            "[Dry-Run Preview] Would launch registered uninstaller for `{app_name}`: {trimmed}"
        ));
    }

    #[cfg(windows)]
    {
        Command::new("cmd")
            .args(["/C", "start", "", trimmed])
            .spawn()
            .map_err(|e| {
                MoleError::CommandFailed(format!(
                    "Failed to start uninstaller for `{app_name}`: {e}"
                ))
            })?;
    }

    ctx.append_operation_log(
        "uninstall-gui",
        "uninstall",
        "uninstalled",
        0,
        Path::new(trimmed),
        &format!("launched vendor uninstaller for {app_name}"),
    );

    Ok(format!(
        "Launched vendor uninstaller for `{app_name}`. After it finishes, rescan leftovers to recycle remaining folders."
    ))
}

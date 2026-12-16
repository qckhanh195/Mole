use std::fs::{self, OpenOptions};
use std::io::Write;
use std::path::{Component, Path, PathBuf};

use chrono::Utc;
use walkdir::WalkDir;

use crate::error::MoleError;
use crate::models::{CleanupMethod, OperationRecord};

#[derive(Debug, Clone)]
pub struct SafetyContext {
    pub config_dir: PathBuf,
}

impl SafetyContext {
    pub fn default_user_context() -> Self {
        let home = dirs::home_dir().unwrap_or_else(std::env::temp_dir);
        Self {
            config_dir: home.join(".config").join("mole"),
        }
    }

    pub fn whitelist_path(&self) -> PathBuf {
        self.config_dir.join("whitelist.txt")
    }

    pub fn purge_paths_file(&self) -> PathBuf {
        self.config_dir.join("purge_paths.txt")
    }

    pub fn operations_log_path(&self) -> PathBuf {
        self.config_dir.join("operations.log")
    }

    /// Loads `%USERPROFILE%\.config\mole\whitelist.txt`.
    /// Fail-closed: if the file exists on disk and cannot be read, returns `WhitelistUnreadable`.
    pub fn load_whitelist(&self) -> Result<Vec<String>, MoleError> {
        let wl_path = self.whitelist_path();
        if !wl_path.exists() {
            return Ok(Vec::new());
        }
        let raw = fs::read_to_string(&wl_path).map_err(|err| MoleError::WhitelistUnreadable {
            path: wl_path.display().to_string(),
            reason: err.to_string(),
        })?;
        Ok(parse_whitelist_lines(&raw))
    }

    pub fn save_whitelist(&self, entries: &[String]) -> Result<(), MoleError> {
        fs::create_dir_all(&self.config_dir)?;
        let mut content = String::from("# Mole Desktop & CLI protected path whitelist\n");
        for entry in entries {
            let trimmed = entry.trim();
            if !trimmed.is_empty() && !trimmed.starts_with('#') {
                content.push_str(trimmed);
                content.push('\n');
            }
        }
        fs::write(self.whitelist_path(), content)?;
        Ok(())
    }

    pub fn load_purge_roots(&self) -> Vec<PathBuf> {
        let path = self.purge_paths_file();
        if let Ok(raw) = fs::read_to_string(&path) {
            let custom: Vec<PathBuf> = raw
                .trim_start_matches('\u{feff}')
                .lines()
                .map(str::trim)
                .filter(|line| !line.is_empty() && !line.starts_with('#'))
                .map(expand_home_tilde)
                .filter(|p| p.exists())
                .collect();
            if !custom.is_empty() {
                return custom;
            }
        }

        default_project_roots()
    }

    pub fn save_purge_roots(&self, roots: &[String]) -> Result<(), MoleError> {
        fs::create_dir_all(&self.config_dir)?;
        let mut content = String::from("# Custom project roots scanned by Dev Purge\n");
        for root in roots {
            let trimmed = root.trim();
            if !trimmed.is_empty() {
                content.push_str(trimmed);
                content.push('\n');
            }
        }
        fs::write(self.purge_paths_file(), content)?;
        Ok(())
    }

    pub fn append_operation_log(
        &self,
        run_id: &str,
        command: &str,
        action: &str,
        size_bytes: u64,
        target_path: &Path,
        detail: &str,
    ) {
        if std::env::var("MO_NO_OPLOG").ok().as_deref() == Some("1") {
            return;
        }
        if fs::create_dir_all(&self.config_dir).is_err() {
            return;
        }
        let log_path = self.operations_log_path();
        let Ok(mut file) = OpenOptions::new().create(true).append(true).open(log_path) else {
            return;
        };
        let ts = Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true);
        let sanitized_path = sanitize_log_field(&target_path.display().to_string());
        let sanitized_detail = sanitize_log_field(detail);
        let _ = writeln!(
            file,
            "{ts}\t{run_id}\t{command}\t{action}\t{size_bytes}\t{sanitized_path}\t{sanitized_detail}"
        );
    }

    pub fn read_history(&self, limit: usize) -> Vec<OperationRecord> {
        let log_path = self.operations_log_path();
        let Ok(raw) = fs::read_to_string(log_path) else {
            return Vec::new();
        };
        let mut records: Vec<OperationRecord> =
            raw.lines().filter_map(parse_operation_line).collect();
        records.reverse();
        records.truncate(limit.clamp(1, 500));
        records
    }
}

pub fn parse_whitelist_lines(raw: &str) -> Vec<String> {
    raw.trim_start_matches('\u{feff}')
        .lines()
        .map(str::trim)
        .filter(|line| !line.is_empty() && !line.starts_with('#'))
        .map(ToOwned::to_owned)
        .collect()
}

fn sanitize_log_field(input: &str) -> String {
    input
        .chars()
        .map(|c| match c {
            '\t' | '\r' | '\n' => ' ',
            other => other,
        })
        .collect()
}

fn parse_operation_line(line: &str) -> Option<OperationRecord> {
    let parts: Vec<&str> = line.splitn(7, '\t').collect();
    if parts.len() == 7 {
        return Some(OperationRecord {
            timestamp: parts[0].to_string(),
            run_id: parts[1].to_string(),
            command: parts[2].to_string(),
            action: parts[3].to_string(),
            size_bytes: parts[4].parse::<u64>().unwrap_or(0),
            path: parts[5].to_string(),
            detail: parts[6].to_string(),
        });
    }
    None
}

pub fn expand_home_tilde(raw: &str) -> PathBuf {
    if let Some(rest) = raw.strip_prefix("~/").or_else(|| raw.strip_prefix("~\\")) {
        if let Some(home) = dirs::home_dir() {
            return home.join(rest);
        }
    }
    PathBuf::from(raw)
}

pub fn default_project_roots() -> Vec<PathBuf> {
    let mut candidates = Vec::new();
    if let Some(home) = dirs::home_dir() {
        for sub in [
            "Projects",
            "GitHub",
            "dev",
            "source\\repos",
            "Code",
            "workspace",
        ] {
            let p = home.join(sub);
            if p.exists() {
                candidates.push(p);
            }
        }
    }
    for fixed in ["D:\\project", "D:\\projects", "C:\\projects", "D:\\dev"] {
        let p = PathBuf::from(fixed);
        if p.exists() && !candidates.contains(&p) {
            candidates.push(p);
        }
    }
    candidates
}

fn normalize_for_match(path: &Path) -> String {
    let raw = path.display().to_string();
    let stripped = raw.strip_prefix(r"\\?\").unwrap_or(&raw);
    stripped
        .replace('/', "\\")
        .trim_end_matches('\\')
        .to_lowercase()
}

pub fn is_whitelisted(path: &Path, whitelist: &[String]) -> bool {
    let candidate = normalize_for_match(path);
    for rule in whitelist {
        let expanded = expand_home_tilde(rule);
        let pattern = normalize_for_match(&expanded);
        if pattern.is_empty() {
            continue;
        }
        if pattern.contains('*') {
            if wildcard_match(&pattern, &candidate) {
                return true;
            }
        } else if candidate == pattern || candidate.starts_with(&format!("{pattern}\\")) {
            return true;
        }
    }
    false
}

fn wildcard_match(pattern: &str, text: &str) -> bool {
    let segments: Vec<&str> = pattern.split('*').collect();
    if segments.is_empty() {
        return true;
    }
    let mut remainder = text;
    for (idx, seg) in segments.iter().enumerate() {
        if seg.is_empty() {
            continue;
        }
        if idx == 0 && !pattern.starts_with('*') {
            let Some(rest) = remainder.strip_prefix(seg) else {
                return false;
            };
            remainder = rest;
        } else if idx == segments.len() - 1 && !pattern.ends_with('*') {
            return remainder.ends_with(seg);
        } else if let Some(pos) = remainder.find(seg) {
            remainder = &remainder[pos + seg.len()..];
        } else {
            return false;
        }
    }
    true
}

/// Validates that `path` is safe for Mole to delete or move to Recycle Bin.
pub fn validate_path_for_deletion(path: &Path, whitelist: &[String]) -> Result<(), MoleError> {
    let display = path.display().to_string();
    if display.trim().is_empty() || !path.is_absolute() {
        return Err(MoleError::ProtectedPath {
            path: display,
            reason: "Only explicit absolute paths may be removed".into(),
        });
    }

    let component_count = path
        .components()
        .filter(|c| matches!(c, Component::Normal(_)))
        .count();
    if component_count < 2 {
        return Err(MoleError::ProtectedPath {
            path: display,
            reason: "Filesystem root and top-level system directories are permanently protected"
                .into(),
        });
    }

    let norm = normalize_for_match(path);

    // Protect critical Windows & Unix operating system trees
    const PROTECTED_PREFIXES: &[&str] = &[
        "c:\\windows\\system32",
        "c:\\windows\\syswow64",
        "c:\\windows\\winsxs",
        "c:\\windows\\boot",
        "c:\\windows\\fonts",
        "c:\\windows\\servicing",
        "c:\\program files",
        "c:\\program files (x86)",
        "c:\\recovery",
        "c:\\$recycle.bin",
        "c:\\system volume information",
        "\\system",
        "\\library\\apple",
        "\\usr",
        "\\bin",
        "\\sbin",
        "\\etc",
    ];
    for prefix in PROTECTED_PREFIXES {
        if norm == *prefix || norm.starts_with(&format!("{prefix}\\")) {
            return Err(MoleError::ProtectedPath {
                path: display,
                reason: format!("Matches protected OS prefix `{prefix}`"),
            });
        }
    }

    // Protect exact user profile root and primary personal library roots themselves
    if let Some(home) = dirs::home_dir() {
        let home_norm = normalize_for_match(&home);
        let protected_exact = [
            home_norm.clone(),
            format!("{home_norm}\\desktop"),
            format!("{home_norm}\\documents"),
            format!("{home_norm}\\pictures"),
            format!("{home_norm}\\music"),
            format!("{home_norm}\\videos"),
            format!("{home_norm}\\downloads"),
            format!("{home_norm}\\appdata"),
            format!("{home_norm}\\appdata\\local"),
            format!("{home_norm}\\appdata\\roaming"),
        ];
        if protected_exact.contains(&norm) {
            return Err(MoleError::ProtectedPath {
                path: display,
                reason: "User profile root folder itself cannot be removed".into(),
            });
        }
    }

    // Protect credentials, VCS history, and active browser credential stores
    const PROTECTED_SEGMENTS: &[&str] = &[
        "\\.git",
        "\\.ssh",
        "\\.gnupg",
        "\\.aws",
        "\\login data",
        "\\cookies",
        "\\bookmarks",
        "\\web data",
    ];
    for seg in PROTECTED_SEGMENTS {
        if norm.ends_with(seg) || norm.contains(&format!("{seg}\\")) {
            return Err(MoleError::ProtectedPath {
                path: display,
                reason: format!("Contains protected credential or VCS state (`{seg}`)"),
            });
        }
    }

    if is_whitelisted(path, whitelist) {
        return Err(MoleError::WhitelistedPath(display));
    }

    Ok(())
}

#[derive(Debug, Default, Copy, Clone)]
pub struct DeleteStats {
    pub freed_bytes: u64,
    pub processed_items: u64,
    pub skipped_items: u64,
    pub failed_items: u64,
}

pub fn measure_path_bytes(path: &Path) -> (u64, u64) {
    if !path.exists() {
        return (0, 0);
    }
    if path.is_file() {
        let bytes = fs::symlink_metadata(path).map_or(0, |m| m.len());
        return (bytes, usize::from(bytes > 0 || path.exists()) as u64);
    }
    let mut total_bytes = 0_u64;
    let mut count = 0_u64;
    for entry in WalkDir::new(path).follow_links(false).into_iter().flatten() {
        if entry.file_type().is_file() {
            total_bytes += entry.metadata().map_or(0, |m| m.len());
            count += 1;
        }
    }
    (total_bytes, count)
}

pub struct DeleteOptions<'a> {
    pub run_id: &'a str,
    pub command: &'a str,
    pub preserve_root: bool,
    pub method: CleanupMethod,
    pub dry_run: bool,
    pub whitelist: &'a [String],
}

/// Central deletion funnel enforcing path guards, whitelist, dry-run parity, Recycle Bin routing, and operations.log.
pub fn execute_delete_funnel(
    ctx: &SafetyContext,
    target: &Path,
    opts: &DeleteOptions<'_>,
) -> DeleteStats {
    let mut stats = DeleteStats::default();
    if !target.exists() {
        return stats;
    }

    if opts.preserve_root && target.is_dir() {
        let Ok(entries) = fs::read_dir(target) else {
            stats.skipped_items += 1;
            return stats;
        };
        for entry in entries.flatten() {
            let child_stats = remove_single_validated_item(ctx, &entry.path(), opts);
            stats.freed_bytes += child_stats.freed_bytes;
            stats.processed_items += child_stats.processed_items;
            stats.skipped_items += child_stats.skipped_items;
            stats.failed_items += child_stats.failed_items;
        }
        return stats;
    }

    remove_single_validated_item(ctx, target, opts)
}

fn remove_single_validated_item(
    ctx: &SafetyContext,
    item_path: &Path,
    opts: &DeleteOptions<'_>,
) -> DeleteStats {
    let mut stats = DeleteStats::default();

    if let Err(err) = validate_path_for_deletion(item_path, opts.whitelist) {
        stats.skipped_items += 1;
        if !opts.dry_run {
            ctx.append_operation_log(
                opts.run_id,
                opts.command,
                "skipped",
                0,
                item_path,
                &err.to_string(),
            );
        }
        return stats;
    }

    let (item_bytes, file_count) = measure_path_bytes(item_path);
    let counted_units = file_count.max(1);

    if opts.dry_run {
        stats.freed_bytes += item_bytes;
        stats.processed_items += counted_units;
        return stats;
    }

    let outcome = match opts.method {
        CleanupMethod::RecycleBin => trash::delete(item_path).map_err(|e| e.to_string()),
        CleanupMethod::Permanent => {
            let meta = fs::symlink_metadata(item_path);
            let res = match meta {
                Ok(m) if m.is_dir() && !m.file_type().is_symlink() => fs::remove_dir_all(item_path),
                _ => fs::remove_file(item_path),
            };
            res.map_err(|e| e.to_string())
        }
    };

    match outcome {
        Ok(()) => {
            stats.freed_bytes += item_bytes;
            stats.processed_items += counted_units;
            let action = match opts.method {
                CleanupMethod::RecycleBin => "recycled",
                CleanupMethod::Permanent => "removed",
            };
            ctx.append_operation_log(
                opts.run_id,
                opts.command,
                action,
                item_bytes,
                item_path,
                "ok",
            );
        }
        Err(reason) => {
            // Locked/in-use temp files on Windows report sharing violations; treat as skipped rather than fatal.
            let lower = reason.to_lowercase();
            if lower.contains("being used by another process")
                || lower.contains("access is denied")
                || lower.contains("os error 32")
                || lower.contains("os error 5")
            {
                stats.skipped_items += 1;
                ctx.append_operation_log(
                    opts.run_id,
                    opts.command,
                    "skipped",
                    0,
                    item_path,
                    &format!("in-use or permission locked: {reason}"),
                );
            } else {
                stats.failed_items += 1;
                ctx.append_operation_log(
                    opts.run_id,
                    opts.command,
                    "failed",
                    0,
                    item_path,
                    &reason,
                );
            }
        }
    }

    stats
}

pub fn generate_run_id(prefix: &str) -> String {
    let millis = Utc::now().timestamp_millis();
    format!("{prefix}-{millis:x}")
}

#[cfg(test)]
#[allow(clippy::unwrap_used)]
mod tests {
    use super::*;

    #[test]
    fn validate_path_refuses_windows_system32_and_program_files() {
        let err =
            validate_path_for_deletion(Path::new(r"C:\Windows\System32\drivers"), &[]).unwrap_err();
        assert!(err.to_string().contains("Protected path refused"));

        let pf_err = validate_path_for_deletion(Path::new(r"C:\Program Files\Common Files"), &[])
            .unwrap_err();
        assert!(pf_err.to_string().contains("Protected path refused"));
    }

    #[test]
    fn validate_path_refuses_git_and_browser_credentials() {
        let git_err =
            validate_path_for_deletion(Path::new(r"D:\project\app\.git\objects"), &[]).unwrap_err();
        assert!(git_err.to_string().contains(".git"));

        let cookie_err = validate_path_for_deletion(
            Path::new(r"C:\Users\Test\AppData\Local\Google\Chrome\User Data\Default\Cookies"),
            &[],
        )
        .unwrap_err();
        assert!(cookie_err.to_string().contains("cookies"));
    }

    #[test]
    fn whitelist_blocks_exact_descendant_and_wildcard_paths() {
        let rules = vec![r"D:\SafeCache".to_string(), r"*\JetBrains\*".to_string()];
        assert!(is_whitelisted(
            Path::new(r"D:\SafeCache\sub\item.bin"),
            &rules
        ));
        assert!(is_whitelisted(
            Path::new(r"C:\Users\Admin\AppData\Local\JetBrains\RustRover\caches"),
            &rules
        ));
        assert!(!is_whitelisted(
            Path::new(r"D:\OtherCache\item.bin"),
            &rules
        ));
    }

    #[test]
    fn dry_run_leaves_files_on_disk_and_writes_no_oplog() {
        let tmp = tempfile::tempdir().unwrap();
        let ctx = SafetyContext {
            config_dir: tmp.path().join("cfg"),
        };
        let cache_dir = tmp.path().join("sample_cache");
        fs::create_dir_all(&cache_dir).unwrap();
        let payload = cache_dir.join("chunk.tmp");
        fs::write(&payload, vec![42_u8; 2048]).unwrap();

        let stats = execute_delete_funnel(
            &ctx,
            &cache_dir,
            &DeleteOptions {
                run_id: "clean-test",
                command: "clean",
                preserve_root: true,
                method: CleanupMethod::Permanent,
                dry_run: true,
                whitelist: &[],
            },
        );

        assert_eq!(stats.freed_bytes, 2048);
        assert_eq!(stats.processed_items, 1);
        assert!(payload.exists());
        assert!(!ctx.operations_log_path().exists());
    }

    #[test]
    fn permanent_clean_removes_children_preserves_root_and_logs_history() {
        let tmp = tempfile::tempdir().unwrap();
        let ctx = SafetyContext {
            config_dir: tmp.path().join("cfg"),
        };
        let cache_dir = tmp.path().join("temp_root");
        fs::create_dir_all(&cache_dir).unwrap();
        let payload = cache_dir.join("stale.log");
        fs::write(&payload, b"hello-mole").unwrap();

        let stats = execute_delete_funnel(
            &ctx,
            &cache_dir,
            &DeleteOptions {
                run_id: "clean-live",
                command: "clean",
                preserve_root: true,
                method: CleanupMethod::Permanent,
                dry_run: false,
                whitelist: &[],
            },
        );

        assert_eq!(stats.freed_bytes, 10);
        assert!(cache_dir.exists());
        assert!(!payload.exists());

        let history = ctx.read_history(10);
        assert_eq!(history.len(), 1);
        assert_eq!(history[0].action, "removed");
        assert_eq!(history[0].command, "clean");
    }
}

use std::fs;
use std::path::{Path, PathBuf};

use rayon::prelude::*;
use sysinfo::Disks;
use walkdir::WalkDir;

use crate::error::MoleError;
use crate::models::{AnalyzeReport, DiskEntry, ScanStatus};

const MAX_FILES_PER_SUBTREE: u64 = 45_000;
const LARGE_FILE_MIN_BYTES: u64 = 20 * 1024 * 1024; // 20 MB

struct SubtreeSample {
    bytes: u64,
    files: u64,
    truncated: bool,
    large_files: Vec<(String, String, u64)>,
}

fn measure_subtree_bounded(root: &Path) -> SubtreeSample {
    if root.is_file() {
        let len = fs::symlink_metadata(root).map_or(0, |m| m.len());
        let mut large = Vec::new();
        if len >= LARGE_FILE_MIN_BYTES {
            let name = root
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("file")
                .to_string();
            large.push((name, root.display().to_string(), len));
        }
        return SubtreeSample {
            bytes: len,
            files: 1,
            truncated: false,
            large_files: large,
        };
    }

    let mut bytes = 0_u64;
    let mut files = 0_u64;
    let mut truncated = false;
    let mut large_files = Vec::new();

    for entry in WalkDir::new(root)
        .max_depth(8)
        .follow_links(false)
        .into_iter()
        .flatten()
    {
        if entry.file_type().is_file() {
            let len = entry.metadata().map_or(0, |m| m.len());
            bytes += len;
            files += 1;
            if len >= LARGE_FILE_MIN_BYTES {
                let name = entry.file_name().to_string_lossy().to_string();
                large_files.push((name, entry.path().display().to_string(), len));
            }
            if files >= MAX_FILES_PER_SUBTREE {
                truncated = true;
                break;
            }
        }
    }

    large_files.sort_by(|a, b| b.2.cmp(&a.2).then_with(|| a.1.cmp(&b.1)));
    large_files.truncate(12);

    SubtreeSample {
        bytes,
        files,
        truncated,
        large_files,
    }
}

fn infer_category_hint(path: &Path) -> Option<String> {
    let lower = path.display().to_string().to_lowercase();
    if lower.contains("\\temp") || lower.contains("\\cache") || lower.contains("crashdumps") {
        Some("Cache / Temp".into())
    } else if lower.ends_with("\\node_modules")
        || lower.ends_with("\\target")
        || lower.ends_with("\\.venv")
    {
        Some("Build Artifact".into())
    } else if lower.ends_with("\\downloads") {
        Some("Review Downloads".into())
    } else {
        None
    }
}

pub fn analyze_location(target_path: Option<&str>) -> Result<AnalyzeReport, MoleError> {
    let disks = Disks::new_with_refreshed_list();
    let total_free_space: u64 = disks
        .list()
        .iter()
        .map(sysinfo::Disk::available_space)
        .sum();

    let clean_arg = target_path.map(str::trim).filter(|s| !s.is_empty());
    let Some(raw_path) = clean_arg else {
        return build_overview_report(&disks, total_free_space);
    };

    let root = PathBuf::from(raw_path);
    if !root.exists() {
        return Err(MoleError::PathNotFound(raw_path.to_string()));
    }

    let read_dir = fs::read_dir(&root)
        .map_err(|e| MoleError::CommandFailed(format!("Cannot list `{}`: {e}", root.display())))?;

    let child_paths: Vec<PathBuf> = read_dir.flatten().map(|e| e.path()).collect();

    let sampled: Vec<(PathBuf, bool, SubtreeSample)> = child_paths
        .into_par_iter()
        .map(|p| {
            let is_dir = p.is_dir();
            let sample = measure_subtree_bounded(&p);
            (p, is_dir, sample)
        })
        .collect();

    let mut total_size = 0_u64;
    let mut total_files = 0_u64;
    let mut any_truncated = false;
    let mut all_large: Vec<(String, String, u64)> = Vec::new();
    let mut raw_entries: Vec<(PathBuf, bool, u64, u64)> = Vec::with_capacity(sampled.len());

    for (p, is_dir, sample) in sampled {
        total_size += sample.bytes;
        total_files += sample.files;
        if sample.truncated {
            any_truncated = true;
        }
        all_large.extend(sample.large_files);
        raw_entries.push((p, is_dir, sample.bytes, sample.files));
    }

    let denom = total_size.max(1) as f32;
    let mut entries: Vec<DiskEntry> = raw_entries
        .into_iter()
        .filter(|(_, _, bytes, _)| *bytes > 0)
        .map(|(p, is_dir, bytes, files)| {
            let name = p
                .file_name()
                .and_then(|s| s.to_str())
                .map_or_else(|| p.display().to_string(), ToOwned::to_owned);
            let hint = infer_category_hint(&p);
            DiskEntry {
                name,
                path: p.display().to_string(),
                size_bytes: bytes,
                is_dir,
                file_count: files,
                percent_of_parent: ((bytes as f32 / denom) * 100.0).clamp(0.0, 100.0),
                category_hint: hint,
            }
        })
        .collect();

    // Deterministic size + path tie-break ordering (matches Mole Go analyze TUI)
    entries.sort_by(|a, b| {
        b.size_bytes
            .cmp(&a.size_bytes)
            .then_with(|| a.path.cmp(&b.path))
    });
    entries.truncate(45);

    all_large.sort_by(|a, b| b.2.cmp(&a.2).then_with(|| a.1.cmp(&b.1)));
    all_large.truncate(20);
    let large_files: Vec<DiskEntry> = all_large
        .into_iter()
        .map(|(name, path, bytes)| DiskEntry {
            name,
            path,
            size_bytes: bytes,
            is_dir: false,
            file_count: 1,
            percent_of_parent: ((bytes as f32 / denom) * 100.0).clamp(0.0, 100.0),
            category_hint: Some("Large File".into()),
        })
        .collect();

    let parent_path = root
        .parent()
        .filter(|p| !p.as_os_str().is_empty())
        .map(|p| p.display().to_string());

    Ok(AnalyzeReport {
        path: root.display().to_string(),
        parent_path,
        is_overview: false,
        scan_status: if any_truncated {
            ScanStatus::Partial
        } else {
            ScanStatus::Complete
        },
        total_size,
        free_space: total_free_space,
        total_files,
        entries,
        large_files,
    })
}

fn build_overview_report(disks: &Disks, free_space: u64) -> Result<AnalyzeReport, MoleError> {
    let mut locations: Vec<(String, PathBuf, Option<String>)> = Vec::new();
    if let Some(home) = dirs::home_dir() {
        for (label, rel, hint) in [
            (
                "Downloads",
                "Downloads",
                Some("Review Downloads".to_string()),
            ),
            ("Desktop", "Desktop", None),
            ("Documents", "Documents", None),
            (
                "AppData (Local)",
                "AppData\\Local",
                Some("Caches & App State".to_string()),
            ),
            (
                "AppData (Roaming)",
                "AppData\\Roaming",
                Some("User Configs".to_string()),
            ),
        ] {
            let p = home.join(rel);
            if p.exists() {
                locations.push((label.to_string(), p, hint));
            }
        }
    }
    let proj = PathBuf::from(r"D:\project");
    if proj.exists() {
        locations.push((
            "Projects (D:\\project)".into(),
            proj,
            Some("Workspace".into()),
        ));
    }

    let measured: Vec<(String, PathBuf, Option<String>, SubtreeSample)> = locations
        .into_par_iter()
        .map(|(label, path, hint)| {
            let sample = measure_subtree_bounded(&path);
            (label, path, hint, sample)
        })
        .collect();

    let mut entries = Vec::new();
    let mut all_large = Vec::new();
    let mut total_hotspot_bytes = 0_u64;
    let mut total_files = 0_u64;
    let mut any_partial = false;

    // Also include mounted drive volumes at top for immediate jump-in
    for disk in disks.list() {
        let mount = disk.mount_point().display().to_string();
        let used = disk.total_space().saturating_sub(disk.available_space());
        let pct = if disk.total_space() > 0 {
            (used as f32 / disk.total_space() as f32) * 100.0
        } else {
            0.0
        };
        let label = if disk.name().is_empty() {
            format!("Volume ({mount})")
        } else {
            format!("{} ({mount})", disk.name().to_string_lossy())
        };
        entries.push(DiskEntry {
            name: label,
            path: mount,
            size_bytes: used,
            is_dir: true,
            file_count: 0,
            percent_of_parent: pct.clamp(0.0, 100.0),
            category_hint: Some(format!("{} free", format_short_gb(disk.available_space()))),
        });
    }

    for (_, _, _, ref s) in &measured {
        total_hotspot_bytes += s.bytes;
    }
    let denom = total_hotspot_bytes.max(1) as f32;

    for (label, path, hint, sample) in measured {
        total_files += sample.files;
        if sample.truncated {
            any_partial = true;
        }
        all_large.extend(sample.large_files);
        entries.push(DiskEntry {
            name: label,
            path: path.display().to_string(),
            size_bytes: sample.bytes,
            is_dir: true,
            file_count: sample.files,
            percent_of_parent: ((sample.bytes as f32 / denom) * 100.0).clamp(0.0, 100.0),
            category_hint: hint,
        });
    }

    all_large.sort_by(|a, b| b.2.cmp(&a.2).then_with(|| a.1.cmp(&b.1)));
    all_large.truncate(16);
    let large_files = all_large
        .into_iter()
        .map(|(name, path, bytes)| DiskEntry {
            name,
            path,
            size_bytes: bytes,
            is_dir: false,
            file_count: 1,
            percent_of_parent: ((bytes as f32 / denom) * 100.0).clamp(0.0, 100.0),
            category_hint: Some("Large File".into()),
        })
        .collect();

    let total_used_all_disks: u64 = disks
        .list()
        .iter()
        .map(|d| d.total_space().saturating_sub(d.available_space()))
        .sum();

    Ok(AnalyzeReport {
        path: String::new(),
        parent_path: None,
        is_overview: true,
        scan_status: if any_partial {
            ScanStatus::Partial
        } else {
            ScanStatus::Complete
        },
        total_size: total_used_all_disks,
        free_space,
        total_files,
        entries,
        large_files,
    })
}

fn format_short_gb(bytes: u64) -> String {
    let gb = bytes as f64 / (1024.0 * 1024.0 * 1024.0);
    format!("{gb:.1} GB")
}

use std::fs;
use std::path::{Path, PathBuf};
use std::process::Command;

use sysinfo::Disks;

use crate::models::{OptimizeTask, OptimizeTaskResult};
use crate::safety::{generate_run_id, SafetyContext};

pub fn available_optimize_tasks() -> Vec<OptimizeTask> {
    vec![
        OptimizeTask {
            id: "flush_dns".into(),
            category: "Network Cache Refresh".into(),
            name: "Flush DNS resolver cache".into(),
            description: "Clears stale local DNS records via `ipconfig /flushdns` to fix domain resolution lag.".into(),
            action_detail: "ipconfig /flushdns".into(),
            requires_admin: false,
            recommended: true,
        },
        OptimizeTask {
            id: "explorer_thumbcache".into(),
            category: "Shell & Explorer Cache".into(),
            name: "Prune unlocked Explorer thumbnail caches".into(),
            description: "Removes unlocked `thumbcache_*.db` files in Explorer LocalAppData (active locked databases stay untouched).".into(),
            action_detail: "%LOCALAPPDATA%\\Microsoft\\Windows\\Explorer\\thumbcache_*.db".into(),
            requires_admin: false,
            recommended: true,
        },
        OptimizeTask {
            id: "mole_temp_prune".into(),
            category: "Workspace Hygiene".into(),
            name: "Prune stale Mole scratch & preview artifacts".into(),
            description: "Cleans outdated preview lists (`clean-list.txt`) while preserving `operations.log` and `whitelist.txt`.".into(),
            action_detail: "%USERPROFILE%\\.config\\mole\\clean-list.txt".into(),
            requires_admin: false,
            recommended: true,
        },
        OptimizeTask {
            id: "disk_headroom_diagnosis".into(),
            category: "Storage Health".into(),
            name: "Verify volume free-space headroom".into(),
            description: "Read-only check ensuring all mounted NTFS/SSD volumes retain >= 15% free space for wear-leveling and paging.".into(),
            action_detail: "Read-only volume capacity audit".into(),
            requires_admin: false,
            recommended: true,
        },
    ]
}

pub fn run_optimize_tasks(
    ctx: &SafetyContext,
    task_ids: &[String],
    dry_run: bool,
) -> Vec<OptimizeTaskResult> {
    let catalog = available_optimize_tasks();
    let run_id = generate_run_id("opt");
    let mut results = Vec::new();

    for task in catalog {
        if !task_ids.iter().any(|id| id == &task.id) {
            continue;
        }

        if dry_run {
            results.push(OptimizeTaskResult {
                id: task.id,
                name: task.name,
                dry_run: true,
                succeeded: true,
                skipped: false,
                message: format!("Preview: ready to execute `{}`", task.action_detail),
            });
            continue;
        }

        let res = match task.id.as_str() {
            "flush_dns" => execute_flush_dns(ctx, &run_id, &task),
            "explorer_thumbcache" => execute_thumbcache_prune(ctx, &run_id, &task),
            "mole_temp_prune" => execute_mole_scratch_prune(ctx, &run_id, &task),
            "disk_headroom_diagnosis" => execute_disk_headroom_check(&task),
            _ => OptimizeTaskResult {
                id: task.id,
                name: task.name,
                dry_run: false,
                succeeded: false,
                skipped: true,
                message: "Unknown task skipped".into(),
            },
        };
        results.push(res);
    }

    results
}

fn execute_flush_dns(ctx: &SafetyContext, run_id: &str, task: &OptimizeTask) -> OptimizeTaskResult {
    #[cfg(windows)]
    {
        match Command::new("ipconfig").arg("/flushdns").output() {
            Ok(out) if out.status.success() => {
                ctx.append_operation_log(
                    run_id,
                    "optimize",
                    "rebuilt",
                    0,
                    Path::new("ipconfig /flushdns"),
                    "DNS resolver cache flushed",
                );
                OptimizeTaskResult {
                    id: task.id.clone(),
                    name: task.name.clone(),
                    dry_run: false,
                    succeeded: true,
                    skipped: false,
                    message: "DNS resolver cache flushed cleanly.".into(),
                }
            }
            Ok(out) => OptimizeTaskResult {
                id: task.id.clone(),
                name: task.name.clone(),
                dry_run: false,
                succeeded: false,
                skipped: true,
                message: format!("Skipped: {}", String::from_utf8_lossy(&out.stderr).trim()),
            },
            Err(err) => OptimizeTaskResult {
                id: task.id.clone(),
                name: task.name.clone(),
                dry_run: false,
                succeeded: false,
                skipped: true,
                message: format!("Could not invoke ipconfig: {err}"),
            },
        }
    }
    #[cfg(not(windows))]
    {
        let _ = (ctx, run_id);
        OptimizeTaskResult {
            id: task.id.clone(),
            name: task.name.clone(),
            dry_run: false,
            succeeded: false,
            skipped: true,
            message: "Windows DNS flush is not applicable on this OS.".into(),
        }
    }
}

fn execute_thumbcache_prune(
    ctx: &SafetyContext,
    run_id: &str,
    task: &OptimizeTask,
) -> OptimizeTaskResult {
    let Some(local) = std::env::var_os("LOCALAPPDATA").map(PathBuf::from) else {
        return OptimizeTaskResult {
            id: task.id.clone(),
            name: task.name.clone(),
            dry_run: false,
            succeeded: false,
            skipped: true,
            message: "LOCALAPPDATA not available".into(),
        };
    };
    let explorer_dir = local.join("Microsoft").join("Windows").join("Explorer");
    let Ok(entries) = fs::read_dir(&explorer_dir) else {
        return OptimizeTaskResult {
            id: task.id.clone(),
            name: task.name.clone(),
            dry_run: false,
            succeeded: true,
            skipped: true,
            message: "No Explorer cache folder found".into(),
        };
    };

    let mut removed = 0_u32;
    let mut locked = 0_u32;
    let mut freed = 0_u64;

    for entry in entries.flatten() {
        let p = entry.path();
        let Some(fname) = p.file_name().and_then(|s| s.to_str()) else {
            continue;
        };
        let lower = fname.to_lowercase();
        if lower.starts_with("thumbcache_") && lower.ends_with(".db") {
            let len = entry.metadata().map_or(0, |m| m.len());
            if fs::remove_file(&p).is_ok() {
                removed += 1;
                freed += len;
                ctx.append_operation_log(
                    run_id,
                    "optimize",
                    "rebuilt",
                    len,
                    &p,
                    "pruned unlocked thumbcache",
                );
            } else {
                locked += 1;
            }
        }
    }

    OptimizeTaskResult {
        id: task.id.clone(),
        name: task.name.clone(),
        dry_run: false,
        succeeded: true,
        skipped: removed == 0 && locked > 0,
        message: format!(
            "Refreshed {removed} unlocked cache DBs ({:.1} MB), retained {locked} active Explorer DBs.",
            freed as f64 / (1024.0 * 1024.0)
        ),
    }
}

fn execute_mole_scratch_prune(
    ctx: &SafetyContext,
    run_id: &str,
    task: &OptimizeTask,
) -> OptimizeTaskResult {
    let preview_file = ctx.config_dir.join("clean-list.txt");
    if preview_file.exists() {
        let len = fs::metadata(&preview_file).map_or(0, |m| m.len());
        if fs::remove_file(&preview_file).is_ok() {
            ctx.append_operation_log(
                run_id,
                "optimize",
                "removed",
                len,
                &preview_file,
                "pruned stale clean-list.txt",
            );
            return OptimizeTaskResult {
                id: task.id.clone(),
                name: task.name.clone(),
                dry_run: false,
                succeeded: true,
                skipped: false,
                message: "Removed outdated preview snapshot (`clean-list.txt`).".into(),
            };
        }
    }
    OptimizeTaskResult {
        id: task.id.clone(),
        name: task.name.clone(),
        dry_run: false,
        succeeded: true,
        skipped: false,
        message: "Mole config directory is already tidy; operation logs preserved.".into(),
    }
}

fn execute_disk_headroom_check(task: &OptimizeTask) -> OptimizeTaskResult {
    let disks = Disks::new_with_refreshed_list();
    let mut low_volumes = Vec::new();
    for disk in disks.list() {
        if disk.total_space() == 0 {
            continue;
        }
        let free_pct = (disk.available_space() as f64 / disk.total_space() as f64) * 100.0;
        if free_pct < 15.0 {
            low_volumes.push(format!(
                "{} ({free_pct:.1}% free)",
                disk.mount_point().display()
            ));
        }
    }

    if low_volumes.is_empty() {
        OptimizeTaskResult {
            id: task.id.clone(),
            name: task.name.clone(),
            dry_run: false,
            succeeded: true,
            skipped: false,
            message: "All mounted volumes retain >= 15% free-space headroom.".into(),
        }
    } else {
        OptimizeTaskResult {
            id: task.id.clone(),
            name: task.name.clone(),
            dry_run: false,
            succeeded: true,
            skipped: false,
            message: format!(
                "Low headroom detected on: {} — consider running Deep Clean or Dev Purge.",
                low_volumes.join(", ")
            ),
        }
    }
}

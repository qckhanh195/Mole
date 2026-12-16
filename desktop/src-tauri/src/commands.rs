use std::path::PathBuf;

use tauri::ipc::Channel;

use crate::engine::{analyze, clean, cli_bridge, installers, optimize, purge, status, uninstall};
use crate::error::MoleError;
use crate::models::{
    AnalyzeReport, AppLeftover, CleanCategory, CleanRunSummary, CleanTargetRequest, CleanupMethod,
    CliBridgeStatus, InstalledApp, InstallerItem, OperationRecord, OptimizeTask,
    OptimizeTaskResult, PurgeArtifact, ScanProgress, SystemStatusSnapshot, WhitelistState,
};
use crate::safety::{execute_delete_funnel, generate_run_id, DeleteOptions, SafetyContext};

#[tauri::command]
pub async fn scan_clean(
    on_progress: Channel<ScanProgress>,
) -> Result<Vec<CleanCategory>, MoleError> {
    tauri::async_runtime::spawn_blocking(move || {
        let ctx = SafetyContext::default_user_context();
        clean::scan_clean_categories(&ctx, Some(&on_progress))
    })
    .await
    .map_err(|e| MoleError::CommandFailed(e.to_string()))?
}

#[tauri::command]
pub async fn execute_clean_targets(
    command_name: String,
    targets: Vec<CleanTargetRequest>,
    method: CleanupMethod,
    dry_run: bool,
) -> Result<CleanRunSummary, MoleError> {
    tauri::async_runtime::spawn_blocking(move || {
        let ctx = SafetyContext::default_user_context();
        let whitelist = ctx.load_whitelist()?;
        let run_id = generate_run_id(&command_name);

        let mut freed_bytes = 0_u64;
        let mut processed_items = 0_u64;
        let mut skipped_items = 0_u64;
        let mut failed_items = 0_u64;

        for req in &targets {
            let path = PathBuf::from(&req.path);
            let stats = execute_delete_funnel(
                &ctx,
                &path,
                &DeleteOptions {
                    run_id: &run_id,
                    command: &command_name,
                    preserve_root: req.preserve_root,
                    method,
                    dry_run,
                    whitelist: &whitelist,
                },
            );
            freed_bytes += stats.freed_bytes;
            processed_items += stats.processed_items;
            skipped_items += stats.skipped_items;
            failed_items += stats.failed_items;
        }

        let mut notes = Vec::new();
        if dry_run {
            notes.push("Dry-run preview completed: zero files were modified on disk.".into());
        } else if skipped_items > 0 {
            notes.push(format!(
                "{skipped_items} in-use or protected items were safely retained."
            ));
        }

        Ok(CleanRunSummary {
            run_id,
            command: command_name,
            dry_run,
            method,
            freed_bytes,
            processed_items,
            skipped_items,
            failed_items,
            notes,
        })
    })
    .await
    .map_err(|e| MoleError::CommandFailed(e.to_string()))?
}

#[tauri::command]
pub async fn scan_purge(
    on_progress: Channel<ScanProgress>,
) -> Result<Vec<PurgeArtifact>, MoleError> {
    tauri::async_runtime::spawn_blocking(move || {
        let ctx = SafetyContext::default_user_context();
        purge::scan_purge_artifacts(&ctx, Some(&on_progress))
    })
    .await
    .map_err(|e| MoleError::CommandFailed(e.to_string()))?
}

#[tauri::command]
pub async fn scan_installers() -> Result<Vec<InstallerItem>, MoleError> {
    tauri::async_runtime::spawn_blocking(|| {
        let ctx = SafetyContext::default_user_context();
        installers::scan_installer_files(&ctx)
    })
    .await
    .map_err(|e| MoleError::CommandFailed(e.to_string()))?
}

#[tauri::command]
pub async fn analyze_disk(path: Option<String>) -> Result<AnalyzeReport, MoleError> {
    tauri::async_runtime::spawn_blocking(move || analyze::analyze_location(path.as_deref()))
        .await
        .map_err(|e| MoleError::CommandFailed(e.to_string()))?
}

#[tauri::command]
pub async fn get_installed_apps() -> Result<Vec<InstalledApp>, MoleError> {
    tauri::async_runtime::spawn_blocking(uninstall::list_installed_apps)
        .await
        .map_err(|e| MoleError::CommandFailed(e.to_string()))?
}

#[tauri::command]
pub async fn inspect_app_leftovers(
    app_name: String,
    install_location: Option<String>,
) -> Result<Vec<AppLeftover>, MoleError> {
    tauri::async_runtime::spawn_blocking(move || {
        let ctx = SafetyContext::default_user_context();
        uninstall::find_exact_app_leftovers(&ctx, &app_name, install_location.as_deref())
    })
    .await
    .map_err(|e| MoleError::CommandFailed(e.to_string()))?
}

#[tauri::command]
pub async fn launch_app_uninstaller(
    app_name: String,
    uninstall_string: String,
    dry_run: bool,
) -> Result<String, MoleError> {
    tauri::async_runtime::spawn_blocking(move || {
        let ctx = SafetyContext::default_user_context();
        uninstall::trigger_vendor_uninstaller(&ctx, &app_name, &uninstall_string, dry_run)
    })
    .await
    .map_err(|e| MoleError::CommandFailed(e.to_string()))?
}

#[tauri::command]
pub fn get_optimize_tasks() -> Vec<OptimizeTask> {
    optimize::available_optimize_tasks()
}

#[tauri::command]
pub async fn execute_optimize(
    task_ids: Vec<String>,
    dry_run: bool,
) -> Result<Vec<OptimizeTaskResult>, MoleError> {
    tauri::async_runtime::spawn_blocking(move || {
        let ctx = SafetyContext::default_user_context();
        Ok(optimize::run_optimize_tasks(&ctx, &task_ids, dry_run))
    })
    .await
    .map_err(|e| MoleError::CommandFailed(e.to_string()))?
}

#[tauri::command]
pub async fn get_system_status() -> Result<SystemStatusSnapshot, MoleError> {
    tauri::async_runtime::spawn_blocking(status::collect_system_status)
        .await
        .map_err(|e| MoleError::CommandFailed(e.to_string()))
}

#[tauri::command]
pub fn get_operation_history(limit: usize) -> Vec<OperationRecord> {
    let ctx = SafetyContext::default_user_context();
    ctx.read_history(limit)
}

#[tauri::command]
pub fn get_whitelist_state() -> Result<WhitelistState, MoleError> {
    let ctx = SafetyContext::default_user_context();
    let entries = ctx.load_whitelist()?;
    let purge_roots = ctx
        .load_purge_roots()
        .into_iter()
        .map(|p| p.display().to_string())
        .collect();
    Ok(WhitelistState {
        file_path: ctx.whitelist_path().display().to_string(),
        entries,
        purge_roots,
    })
}

#[tauri::command]
pub fn update_whitelist_state(
    entries: Vec<String>,
    purge_roots: Vec<String>,
) -> Result<WhitelistState, MoleError> {
    let ctx = SafetyContext::default_user_context();
    ctx.save_whitelist(&entries)?;
    ctx.save_purge_roots(&purge_roots)?;
    get_whitelist_state()
}

#[tauri::command]
pub fn check_mole_cli() -> CliBridgeStatus {
    cli_bridge::probe_mole_cli()
}

#[tauri::command]
pub async fn run_mole_cli_preset(preset: String) -> Result<String, MoleError> {
    tauri::async_runtime::spawn_blocking(move || cli_bridge::run_safe_mole_subcommand(&preset))
        .await
        .map_err(|e| MoleError::CommandFailed(e.to_string()))?
}

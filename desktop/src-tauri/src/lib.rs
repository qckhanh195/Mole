pub mod commands;
pub mod engine;
pub mod error;
pub mod models;
pub mod safety;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    let builder = tauri::Builder::default().invoke_handler(tauri::generate_handler![
        commands::scan_clean,
        commands::execute_clean_targets,
        commands::scan_purge,
        commands::scan_installers,
        commands::analyze_disk,
        commands::get_installed_apps,
        commands::inspect_app_leftovers,
        commands::launch_app_uninstaller,
        commands::get_optimize_tasks,
        commands::execute_optimize,
        commands::get_system_status,
        commands::get_operation_history,
        commands::get_whitelist_state,
        commands::update_whitelist_state,
        commands::check_mole_cli,
        commands::run_mole_cli_preset,
    ]);

    if let Err(err) = builder.run(tauri::generate_context!()) {
        eprintln!("fatal: failed to start Mole Desktop runtime: {err}");
    }
}

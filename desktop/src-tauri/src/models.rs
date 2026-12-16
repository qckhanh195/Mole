use serde::{Deserialize, Serialize};

#[derive(Debug, Copy, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum CleanupMethod {
    RecycleBin,
    Permanent,
}

#[derive(Debug, Copy, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum RiskLevel {
    Safe,
    Rebuildable,
    Review,
    Protected,
}

#[derive(Debug, Copy, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum ScanStatus {
    Complete,
    Partial,
    Unavailable,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanProgress {
    pub phase: String,
    pub current_path: String,
    pub scanned_files: u64,
    pub discovered_bytes: u64,
    pub percent: u8,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanCategory {
    pub id: String,
    pub group: String,
    pub name: String,
    pub description: String,
    pub risk: RiskLevel,
    pub size_bytes: u64,
    pub file_count: u64,
    pub target_paths: Vec<String>,
    pub sample_files: Vec<String>,
    pub preserve_root: bool,
    pub requires_admin: bool,
    pub default_selected: bool,
    pub skipped_reason: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanTargetRequest {
    pub id: String,
    pub path: String,
    pub preserve_root: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CleanRunSummary {
    pub run_id: String,
    pub command: String,
    pub dry_run: bool,
    pub method: CleanupMethod,
    pub freed_bytes: u64,
    pub processed_items: u64,
    pub skipped_items: u64,
    pub failed_items: u64,
    pub notes: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PurgeArtifact {
    pub id: String,
    pub project_name: String,
    pub project_root: String,
    pub artifact_name: String,
    pub ecosystem: String,
    pub path: String,
    pub size_bytes: u64,
    pub file_count: u64,
    pub modified_days_ago: u64,
    pub recent_activity: bool,
    pub default_selected: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallerItem {
    pub id: String,
    pub file_name: String,
    pub path: String,
    pub source_group: String,
    pub extension: String,
    pub size_bytes: u64,
    pub modified_days_ago: u64,
    pub default_selected: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskEntry {
    pub name: String,
    pub path: String,
    pub size_bytes: u64,
    pub is_dir: bool,
    pub file_count: u64,
    pub percent_of_parent: f32,
    pub category_hint: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AnalyzeReport {
    pub path: String,
    pub parent_path: Option<String>,
    pub is_overview: bool,
    pub scan_status: ScanStatus,
    pub total_size: u64,
    pub free_space: u64,
    pub total_files: u64,
    pub entries: Vec<DiskEntry>,
    pub large_files: Vec<DiskEntry>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstalledApp {
    pub id: String,
    pub name: String,
    pub version: String,
    pub publisher: String,
    pub install_date: String,
    pub install_location: Option<String>,
    pub uninstall_string: Option<String>,
    pub source: String,
    pub estimated_size_bytes: u64,
    pub icon_data_url: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppLeftover {
    pub app_name: String,
    pub location_kind: String,
    pub path: String,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OptimizeTask {
    pub id: String,
    pub category: String,
    pub name: String,
    pub description: String,
    pub action_detail: String,
    pub requires_admin: bool,
    pub recommended: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OptimizeTaskResult {
    pub id: String,
    pub name: String,
    pub dry_run: bool,
    pub succeeded: bool,
    pub skipped: bool,
    pub message: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskVolumeMetric {
    pub name: String,
    pub mount_point: String,
    pub file_system: String,
    pub total_bytes: u64,
    pub available_bytes: u64,
    pub used_bytes: u64,
    pub used_percent: f32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessMetric {
    pub pid: u32,
    pub name: String,
    pub cpu_percent: f32,
    pub memory_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SystemStatusSnapshot {
    pub host_name: String,
    pub os_name: String,
    pub os_version: String,
    pub cpu_brand: String,
    pub uptime_seconds: u64,
    pub health_score: u8,
    pub health_label: String,
    pub cpu_usage_percent: f32,
    pub logical_cores: usize,
    pub per_core_usage: Vec<f32>,
    pub memory_used_bytes: u64,
    pub memory_total_bytes: u64,
    pub memory_percent: f32,
    pub swap_used_bytes: u64,
    pub swap_total_bytes: u64,
    pub disks: Vec<DiskVolumeMetric>,
    pub network_rx_bytes: u64,
    pub network_tx_bytes: u64,
    pub top_processes: Vec<ProcessMetric>,
    pub collected_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OperationRecord {
    pub timestamp: String,
    pub run_id: String,
    pub command: String,
    pub action: String,
    pub size_bytes: u64,
    pub path: String,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct WhitelistState {
    pub file_path: String,
    pub entries: Vec<String>,
    pub purge_roots: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CliBridgeStatus {
    pub available: bool,
    pub binary_name: Option<String>,
    pub version_output: Option<String>,
}

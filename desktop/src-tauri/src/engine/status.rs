use std::thread;
use std::time::Duration;

use chrono::Utc;
use sysinfo::{
    CpuRefreshKind, Disks, MemoryRefreshKind, Networks, ProcessRefreshKind, RefreshKind, System,
};

use crate::models::{DiskVolumeMetric, ProcessMetric, SystemStatusSnapshot};

pub fn collect_system_status() -> SystemStatusSnapshot {
    let mut sys = System::new_with_specifics(
        RefreshKind::nothing()
            .with_cpu(CpuRefreshKind::everything())
            .with_memory(MemoryRefreshKind::everything()),
    );
    // Prime CPU delta so the reading reflects live utilization rather than 0%
    thread::sleep(Duration::from_millis(120));
    sys.refresh_cpu_usage();
    sys.refresh_memory();
    sys.refresh_processes_specifics(
        sysinfo::ProcessesToUpdate::All,
        true,
        ProcessRefreshKind::nothing().with_cpu().with_memory(),
    );

    let cpu_usage_percent = sys.global_cpu_usage();
    let per_core_usage: Vec<f32> = sys.cpus().iter().map(sysinfo::Cpu::cpu_usage).collect();
    let cpu_brand = sys
        .cpus()
        .first()
        .map_or_else(|| "Unknown CPU".into(), |c| c.brand().trim().to_string());
    let logical_cores = sys.cpus().len();

    let memory_total_bytes = sys.total_memory();
    let memory_used_bytes = sys.used_memory();
    let memory_percent = if memory_total_bytes > 0 {
        (memory_used_bytes as f32 / memory_total_bytes as f32) * 100.0
    } else {
        0.0
    };
    let swap_total_bytes = sys.total_swap();
    let swap_used_bytes = sys.used_swap();

    let disks_raw = Disks::new_with_refreshed_list();
    let mut disks = Vec::new();
    let mut worst_disk_pct = 0.0_f32;

    for d in disks_raw.list() {
        let total = d.total_space();
        if total == 0 {
            continue;
        }
        let avail = d.available_space();
        let used = total.saturating_sub(avail);
        let pct = (used as f32 / total as f32) * 100.0;
        if pct > worst_disk_pct {
            worst_disk_pct = pct;
        }
        disks.push(DiskVolumeMetric {
            name: d.name().to_string_lossy().to_string(),
            mount_point: d.mount_point().display().to_string(),
            file_system: d.file_system().to_string_lossy().to_string(),
            total_bytes: total,
            available_bytes: avail,
            used_bytes: used,
            used_percent: pct,
        });
    }

    let networks = Networks::new_with_refreshed_list();
    let mut network_rx_bytes = 0_u64;
    let mut network_tx_bytes = 0_u64;
    for (_iface, data) in &networks {
        network_rx_bytes = network_rx_bytes.saturating_add(data.total_received());
        network_tx_bytes = network_tx_bytes.saturating_add(data.total_transmitted());
    }

    let mut top_processes: Vec<ProcessMetric> = sys
        .processes()
        .iter()
        .map(|(pid, proc_info)| ProcessMetric {
            pid: pid.as_u32(),
            name: proc_info.name().to_string_lossy().to_string(),
            cpu_percent: proc_info.cpu_usage(),
            memory_bytes: proc_info.memory(),
        })
        .filter(|p| p.memory_bytes > 0)
        .collect();

    top_processes.sort_by(|a, b| {
        b.cpu_percent
            .partial_cmp(&a.cpu_percent)
            .unwrap_or(std::cmp::Ordering::Equal)
            .then_with(|| b.memory_bytes.cmp(&a.memory_bytes))
    });
    top_processes.truncate(10);

    let (health_score, health_label) =
        calculate_health_score(cpu_usage_percent, memory_percent, worst_disk_pct);

    SystemStatusSnapshot {
        host_name: System::host_name().unwrap_or_else(|| "Windows-PC".into()),
        os_name: System::name().unwrap_or_else(|| "Windows".into()),
        os_version: System::os_version().unwrap_or_else(|| "11".into()),
        cpu_brand,
        uptime_seconds: System::uptime(),
        health_score,
        health_label,
        cpu_usage_percent,
        logical_cores,
        per_core_usage,
        memory_used_bytes,
        memory_total_bytes,
        memory_percent,
        swap_used_bytes,
        swap_total_bytes,
        disks,
        network_rx_bytes,
        network_tx_bytes,
        top_processes,
        collected_at: Utc::now().to_rfc3339_opts(chrono::SecondsFormat::Secs, true),
    }
}

fn calculate_health_score(cpu_pct: f32, mem_pct: f32, disk_pct: f32) -> (u8, String) {
    let cpu_penalty = ((cpu_pct - 35.0).max(0.0) * 0.35).min(25.0);
    let mem_penalty = ((mem_pct - 60.0).max(0.0) * 0.65).min(30.0);
    let disk_penalty = ((disk_pct - 75.0).max(0.0) * 1.1).min(30.0);
    let raw = (100.0 - cpu_penalty - mem_penalty - disk_penalty).clamp(15.0, 100.0);
    let score = raw.round() as u8;
    let label = match score {
        88..=100 => "Optimal",
        72..=87 => "Healthy",
        55..=71 => "Elevated Load",
        _ => "High Pressure",
    };
    (score, label.to_string())
}

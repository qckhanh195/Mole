use std::process::Command;

use crate::error::MoleError;
use crate::models::CliBridgeStatus;

pub fn probe_mole_cli() -> CliBridgeStatus {
    for candidate in ["mo", "mole"] {
        if let Ok(output) = Command::new(candidate).arg("--version").output() {
            if output.status.success() {
                let text = String::from_utf8_lossy(&output.stdout).trim().to_string();
                return CliBridgeStatus {
                    available: true,
                    binary_name: Some(candidate.to_string()),
                    version_output: Some(text),
                };
            }
        }
    }

    CliBridgeStatus {
        available: false,
        binary_name: None,
        version_output: None,
    }
}

/// Runs strictly whitelisted read-only/preview `mo` CLI commands.
pub fn run_safe_mole_subcommand(preset: &str) -> Result<String, MoleError> {
    let status = probe_mole_cli();
    let Some(bin) = status.binary_name else {
        return Err(MoleError::CliNotAvailable(
            "Install Mole CLI (`scoop install mole` on Windows or `brew install mole` on macOS) to use the CLI bridge, or continue using Mole Desktop's built-in Rust engine.".into(),
        ));
    };

    let args: &[&str] = match preset {
        "version" => &["--version"],
        "status_json" => &["status", "--json"],
        "analyze_json" => &["analyze", "--json"],
        "history_json" => &["history", "--json", "--limit", "50"],
        "clean_dry_run" => &["clean", "--dry-run"],
        "purge_dry_run" => &["purge", "--dry-run"],
        "installer_dry_run" => &["installer", "--dry-run"],
        _ => {
            return Err(MoleError::InvalidInput(format!(
                "Unsupported CLI preset `{preset}`"
            )))
        }
    };

    let output = Command::new(&bin)
        .args(args)
        .output()
        .map_err(|e| MoleError::CommandFailed(format!("Failed to execute `{bin}`: {e}")))?;

    let stdout = String::from_utf8_lossy(&output.stdout).to_string();
    let stderr = String::from_utf8_lossy(&output.stderr).to_string();

    if output.status.success() || !stdout.trim().is_empty() {
        Ok(stdout)
    } else {
        Err(MoleError::CommandFailed(stderr))
    }
}

use std::fs;
use std::path::{Path, PathBuf};
use std::time::SystemTime;

use rayon::prelude::*;
use tauri::ipc::Channel;
use walkdir::{DirEntry, WalkDir};

use crate::error::MoleError;
use crate::models::{PurgeArtifact, ScanProgress};
use crate::safety::{is_whitelisted, measure_path_bytes, SafetyContext};

struct ArtifactRule {
    folder_name: &'static str,
    ecosystem: &'static str,
    required_manifests: &'static [&'static str],
}

const ARTIFACT_RULES: &[ArtifactRule] = &[
    ArtifactRule {
        folder_name: "node_modules",
        ecosystem: "Node.js",
        required_manifests: &["package.json"],
    },
    ArtifactRule {
        folder_name: ".next",
        ecosystem: "Next.js",
        required_manifests: &[
            "package.json",
            "next.config.js",
            "next.config.mjs",
            "next.config.ts",
        ],
    },
    ArtifactRule {
        folder_name: ".turbo",
        ecosystem: "Turborepo",
        required_manifests: &["package.json", "turbo.json"],
    },
    ArtifactRule {
        folder_name: "target",
        ecosystem: "Rust / Cargo",
        required_manifests: &["Cargo.toml"],
    },
    ArtifactRule {
        folder_name: ".venv",
        ecosystem: "Python venv",
        required_manifests: &["pyproject.toml", "requirements.txt", "Pipfile", "setup.py"],
    },
    ArtifactRule {
        folder_name: "venv",
        ecosystem: "Python venv",
        required_manifests: &["pyproject.toml", "requirements.txt", "Pipfile", "setup.py"],
    },
    ArtifactRule {
        folder_name: ".gradle",
        ecosystem: "Gradle / JVM",
        required_manifests: &[
            "build.gradle",
            "build.gradle.kts",
            "settings.gradle",
            "settings.gradle.kts",
        ],
    },
    ArtifactRule {
        folder_name: "dist",
        ecosystem: "Build Output",
        required_manifests: &[
            "package.json",
            "tsconfig.json",
            "vite.config.ts",
            "pyproject.toml",
        ],
    },
    ArtifactRule {
        folder_name: "build",
        ecosystem: "Build Output",
        required_manifests: &[
            "package.json",
            "build.gradle",
            "build.gradle.kts",
            "CMakeLists.txt",
        ],
    },
];

fn match_artifact_rule(dir_path: &Path) -> Option<&'static ArtifactRule> {
    let name = dir_path.file_name()?.to_str()?;
    let parent = dir_path.parent()?;
    ARTIFACT_RULES.iter().find(|rule| {
        rule.folder_name == name
            && rule
                .required_manifests
                .iter()
                .any(|manifest| parent.join(manifest).exists())
    })
}

fn should_descend(entry: &DirEntry) -> bool {
    if entry.depth() == 0 {
        return true;
    }
    let Some(name) = entry.file_name().to_str() else {
        return false;
    };
    // Never descend into VCS metadata or already-matched heavy artifact trees
    if matches!(
        name,
        ".git"
            | ".hg"
            | ".svn"
            | "node_modules"
            | "target"
            | ".venv"
            | "venv"
            | ".next"
            | ".gradle"
    ) {
        return false;
    }
    true
}

fn compute_days_since_modified(path: &Path) -> u64 {
    let now = SystemTime::now();
    let mut latest = fs::metadata(path)
        .and_then(|m| m.modified())
        .unwrap_or(SystemTime::UNIX_EPOCH);

    if let Some(parent) = path.parent() {
        if let Ok(entries) = fs::read_dir(parent) {
            for entry in entries.flatten().take(24) {
                let p = entry.path();
                if p.is_file() {
                    if let Ok(modified) = entry.metadata().and_then(|m| m.modified()) {
                        if modified > latest {
                            latest = modified;
                        }
                    }
                }
            }
        }
    }

    now.duration_since(latest)
        .map_or(0, |dur| dur.as_secs() / 86_400)
}

pub fn scan_purge_artifacts(
    ctx: &SafetyContext,
    progress: Option<&Channel<ScanProgress>>,
) -> Result<Vec<PurgeArtifact>, MoleError> {
    let whitelist = ctx.load_whitelist()?;
    let roots = ctx.load_purge_roots();
    let mut discovered: Vec<(PathBuf, &'static ArtifactRule)> = Vec::new();

    for root in &roots {
        if !root.exists() || is_whitelisted(root, &whitelist) {
            continue;
        }
        let mut walker = WalkDir::new(root)
            .max_depth(5)
            .follow_links(false)
            .into_iter();
        while let Some(Ok(entry)) = walker.next() {
            if !entry.file_type().is_dir() {
                continue;
            }
            let path = entry.path();
            if is_whitelisted(path, &whitelist) {
                walker.skip_current_dir();
                continue;
            }
            if let Some(rule) = match_artifact_rule(path) {
                discovered.push((path.to_path_buf(), rule));
                walker.skip_current_dir();
                continue;
            }
            if !should_descend(&entry) {
                walker.skip_current_dir();
            }
        }
    }

    let total = discovered.len().max(1);
    let mut items: Vec<PurgeArtifact> = discovered
        .into_par_iter()
        .enumerate()
        .filter_map(|(idx, (artifact_path, rule))| {
            // Skip Mole Desktop's own active workspace dependencies so the running app cannot purge itself
            let path_str = artifact_path.display().to_string();
            if path_str
                .to_lowercase()
                .contains("mole\\desktop\\node_modules")
                || path_str
                    .to_lowercase()
                    .contains("mole\\desktop\\src-tauri\\target")
            {
                return None;
            }

            let (size_bytes, file_count) = measure_path_bytes(&artifact_path);
            if size_bytes == 0 {
                return None;
            }

            let project_root_path = artifact_path.parent().unwrap_or(&artifact_path);
            let project_name = project_root_path
                .file_name()
                .and_then(|s| s.to_str())
                .unwrap_or("project")
                .to_string();
            let days_ago = compute_days_since_modified(&artifact_path);
            // Mole contract: artifacts with activity in the last 7 days are unselected by default
            let recent_activity = days_ago < 7;

            if let Some(ch) = progress {
                let pct = (((idx + 1) * 100) / total).min(100) as u8;
                let _ = ch.send(ScanProgress {
                    phase: format!("Sizing {project_name}/{}", rule.folder_name),
                    current_path: path_str.clone(),
                    scanned_files: file_count,
                    discovered_bytes: size_bytes,
                    percent: pct,
                });
            }

            Some(PurgeArtifact {
                id: format!("purge-{idx}"),
                project_name,
                project_root: project_root_path.display().to_string(),
                artifact_name: rule.folder_name.to_string(),
                ecosystem: rule.ecosystem.to_string(),
                path: path_str,
                size_bytes,
                file_count,
                modified_days_ago: days_ago,
                recent_activity,
                default_selected: !recent_activity,
            })
        })
        .collect();

    items.sort_by(|a, b| {
        b.size_bytes
            .cmp(&a.size_bytes)
            .then_with(|| a.path.cmp(&b.path))
    });
    Ok(items)
}

use serde::Serialize;

#[derive(Debug, thiserror::Error)]
pub enum MoleError {
    #[error("Protected path refused: `{path}`. Cause: {reason}. Next: keep this system/credential location untouched.")]
    ProtectedPath { path: String, reason: String },

    #[error(
        "Whitelisted path skipped: `{0}`. Remove it in History & Rules if you intend to clean it."
    )]
    WhitelistedPath(String),

    #[error("Whitelist file `{path}` could not be read ({reason}). Cleanup stopped fail-closed; repair or check permissions on whitelist.txt before retrying.")]
    WhitelistUnreadable { path: String, reason: String },

    #[error("Path does not exist: `{0}`")]
    PathNotFound(String),

    #[error("Invalid input: {0}")]
    InvalidInput(String),

    #[error("Administrator privileges required for `{0}`. Launch Mole Desktop as Administrator to modify system-owned paths.")]
    ElevationRequired(String),

    #[error("Recycle Bin operation failed on `{path}`: {reason}")]
    Trash { path: String, reason: String },

    #[error("Mole CLI (`mo`) was not detected in PATH: {0}")]
    CliNotAvailable(String),

    #[error("Command failed: {0}")]
    CommandFailed(String),

    #[error("I/O error: {0}")]
    Io(#[from] std::io::Error),

    #[error("JSON serialization error: {0}")]
    Json(#[from] serde_json::Error),
}

impl Serialize for MoleError {
    fn serialize<S>(&self, serializer: S) -> Result<S::Ok, S::Error>
    where
        S: serde::ser::Serializer,
    {
        serializer.serialize_str(&self.to_string())
    }
}

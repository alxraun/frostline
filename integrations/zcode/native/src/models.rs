// parents: @.frostline/graph/m-zcode-hook.xml

use serde::{Deserialize, Serialize};
use serde_json::Value;
use std::path::PathBuf;

/// ZCode Claude-compatible hook stdin: snake_case fields with camelCase
/// aliases (`docs/plugin-hooks-compat.md`). Only the fields this adapter
/// consumes are declared; unknown fields are ignored by serde and by ZCode.
#[derive(Debug, Deserialize)]
pub struct HookInput {
    pub session_id: String,
    pub hook_event_name: String,
    // ZCode wire contract: the session cwd. Relative shell reads are resolved
    // against it (ZCode runs shell tools from this cwd).
    #[serde(default)]
    pub cwd: Option<PathBuf>,
    #[serde(default)]
    pub source: Option<String>,
    #[serde(default)]
    pub tool_name: Option<String>,
    #[serde(default)]
    pub tool_input: Value,
}

#[derive(Debug, Default, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HookOutput {
    #[serde(skip_serializing_if = "Option::is_none")]
    pub hook_specific_output: Option<HookSpecificOutput>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct HookSpecificOutput {
    pub hook_event_name: String,
    pub additional_context: String,
}

// parents: @.frostline/graph/m-zcode-hook.xml

use frostline_zcode::adapter::dispatch;
use std::io::{Read, Write};

fn main() {
    let mut input = String::new();
    if std::io::stdin().read_to_string(&mut input).is_err() {
        std::process::exit(1);
    }
    let parsed: Result<frostline_zcode::models::HookInput, _> = serde_json::from_str(input.trim());
    let result = match parsed {
        Ok(hook_input) => dispatch(&hook_input),
        Err(error) => Err(format!("invalid hook input JSON: {error}")),
    };
    match result {
        Ok(output) => {
            let stdout = std::io::stdout();
            let mut handle = stdout.lock();
            let _ = serde_json::to_writer(&mut handle, &output);
            let _ = handle.write_all(b"\n");
        }
        Err(message) => {
            // Non-zero exit (not 2) is a recoverable hook failure for ZCode:
            // the original tool result is preserved and the failure is
            // observable in the hook diagnostics.
            eprintln!("frostline-zcode: {message}");
            std::process::exit(1);
        }
    }
}

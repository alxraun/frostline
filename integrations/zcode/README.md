<!-- parents: @.frostline/graph/ss-zcode.xml -->

# @frostline/zcode (adapter)

Frostline adapter for ZCode: a thin plugin that observes file reads through
ZCode Claude-compatible hooks, asks the bundled Core for ancestor context, and
injects it as hook `additionalContext`.

Reference upstream: ZCode `docs/hooks-runtime-contract.md` and
`docs/plugin-hooks-compat.md` (checkout at `.cache/references/zcode`).
The adapter is validated against the pinned wire contracts of that revision;
live ZCode execution is not part of this repository's verification.

## Observation

```
PostToolUse Read ──> tool_input.file_path (absolute) ─────┐
PostToolUse Bash ──> fli-classify-reads ──> paths ────────┤
                                                          └──> fli ancestors ──> additionalContext
```

Only `Read` and `Bash` are observed; other tools are never FLI read events.
Reads inside the plugin's own installation subtree are internal and skipped.

## Lifecycle

```
SessionStart startup|clear ──> reset session
SessionStart compact       ──> reset context (retained history)
SessionStart resume|fork   ──> preserved
```

There is no `PostCompact` event in ZCode; compaction is reported as
`SessionStart` with `source: "compact"`.

## Delivery

Context rides `hookSpecificOutput.additionalContext`. ZCode has no per-hook
user notice surface for `PostToolUse`, so delivery notices and diagnostics are
prefixed onto the injected context (an explicit, documented limitation).
Operational failures exit non-zero without `2` so the original tool result is
preserved and the failure stays observable.

## Package layout

```
bin/frostline-zcode   adapter (this crate)
bin/fli               bundled Core
hooks/hooks.json      hook declarations (ZCODE_PLUGIN_ROOT templated)
.zcode-plugin/        plugin manifest
skills/               canonical frostline-graph skill (package-time copy)
```

Workspace `.zcode/config.json` hooks require ZCode Trust admission; this
plugin does not use that path.

## Build

```sh
deno task build zcode
deno task package zcode DEST
```

`deno task install:dev zcode` is intentionally absent until a ZCode runtime is
available for live verification.

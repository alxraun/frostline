// parents: @.frostline/graph/v-m-zcode-hook.xml

import { assertEquals } from "../../core/assert.ts";
import * as path from "node:path";
import { runAdapter, tempDirectory, tempProject } from "./fixtures.ts";

function absoluteRead(project: string): { file_path: string } {
  return { file_path: path.join(project, "child.md") };
}

function bashRead(project: string): { command: string } {
  return { command: "cat " + path.join(project, "child.md") };
}

Deno.test("PostToolUse Read uses the exact native file_path fact", async () => {
  const project = tempProject();
  const cache = tempDirectory("fli-zcode-cache-");
  const output = await runAdapter(
    {
      session_id: "read-session",
      cwd: project,
      hook_event_name: "PostToolUse",
      tool_name: "Read",
      tool_input: absoluteRead(project),
    },
    cache,
  );
  const context = (output.value.hookSpecificOutput as Record<string, string>)
    .additionalContext;

  assertEquals(output.code, 0);
  assertEquals(
    (output.value.hookSpecificOutput as Record<string, string>).hookEventName,
    "PostToolUse",
  );
  assertEquals(context.includes("PARENT_MARKER"), true);
  assertEquals(context.includes("CHILD_MARKER"), false);
  assertEquals(
    context.includes("Frostline context added for parent.md."),
    true,
  );
});

Deno.test("PostToolUse Bash classifies shell reads through the shared classifier", async () => {
  const project = tempProject();
  const cache = tempDirectory("fli-zcode-cache-");
  const output = await runAdapter(
    {
      session_id: "bash-session",
      cwd: project,
      hook_event_name: "PostToolUse",
      tool_name: "Bash",
      tool_input: bashRead(project),
    },
    cache,
  );

  assertEquals(output.code, 0);
  assertEquals(
    ((output.value.hookSpecificOutput as Record<string, string>)
      .additionalContext ??
      "").includes("PARENT_MARKER"),
    true,
  );
});

Deno.test("ambiguous Read input is skipped, never guessed", async () => {
  const project = tempProject();
  const cache = tempDirectory("fli-zcode-cache-");
  const output = await runAdapter(
    {
      session_id: "relative-session",
      cwd: project,
      hook_event_name: "PostToolUse",
      tool_name: "Read",
      tool_input: { file_path: "child.md" },
    },
    cache,
  );

  assertEquals(output.code, 0);
  assertEquals(output.value.hookSpecificOutput, undefined);
});

Deno.test("SessionStart sources map to Core resets and preserve", async () => {
  const project = tempProject();
  const cache = tempDirectory("fli-zcode-cache-");
  const session = "lifecycle-session";
  const read = () => ({
    session_id: session,
    cwd: project,
    hook_event_name: "PostToolUse",
    tool_name: "Read",
    tool_input: absoluteRead(project),
  });
  const sessionStart = (source: string) => ({
    session_id: session,
    cwd: project,
    hook_event_name: "SessionStart",
    source,
  });

  assertEquals(hasContext((await runAdapter(read(), cache)).value), true);
  // Delivered context is not re-injected for the same scope.
  assertEquals(hasContext((await runAdapter(read(), cache)).value), false);
  await runAdapter(sessionStart("compact"), cache);
  assertEquals(hasContext((await runAdapter(read(), cache)).value), true);
  await runAdapter(sessionStart("resume"), cache);
  assertEquals(hasContext((await runAdapter(read(), cache)).value), false);
  await runAdapter(sessionStart("clear"), cache);
  assertEquals(hasContext((await runAdapter(read(), cache)).value), true);
});

Deno.test("SessionStart is lifecycle-only and injects no FLI semantic graph context", async () => {
  const project = tempProject();
  const cache = tempDirectory("fli-zcode-cache-");
  const output = await runAdapter(
    {
      session_id: "startup-session",
      cwd: project,
      hook_event_name: "SessionStart",
      source: "startup",
    },
    cache,
  );
  const context = (output.value.hookSpecificOutput as Record<string, string>)
    .additionalContext;

  assertEquals(output.code, 0);
  assertEquals(
    (output.value.hookSpecificOutput as Record<string, string>).hookEventName,
    "SessionStart",
  );
  assertEquals(context.includes("PARENT_MARKER"), false);
  assertEquals(context.includes("Frostline is active for this session."), true);
});

Deno.test("unsupported tools and events fail closed with a diagnostic", async () => {
  const project = tempProject();
  const cache = tempDirectory("fli-zcode-cache-");
  const grep = await runAdapter(
    {
      session_id: "grep-session",
      cwd: project,
      hook_event_name: "PostToolUse",
      tool_name: "Grep",
      tool_input: { pattern: "x" },
    },
    cache,
  );
  assertEquals(grep.code !== 0, true);

  const unknown = await runAdapter(
    {
      session_id: "unknown-session",
      cwd: project,
      hook_event_name: "PostCompact",
    },
    cache,
  );
  assertEquals(unknown.code !== 0, true);
});

function hasContext(value: Record<string, unknown>): boolean {
  const specific = value.hookSpecificOutput as
    | Record<string, unknown>
    | undefined;
  return typeof specific?.additionalContext === "string" &&
    specific.additionalContext !== "";
}

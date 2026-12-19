// parents: @.frostline/graph/v-ss-knowledge.xml

import * as fs from "node:fs";
import * as path from "node:path";
import { assertEquals } from "./assert.ts";
import {
  isFqid,
  parseXml,
  tierFields,
  tierOf,
  validateKnowledge,
} from "../../packages/core/src/knowledge/schema.ts";
import {
  parse,
  readLeadingArea,
} from "../../packages/core/src/runtime/syntax.ts";

const root = path.resolve(new URL("../../", import.meta.url).pathname);
const docsRoot = path.join(root, ".frostline", "graph");

function doc(name: string): string {
  return fs.readFileSync(path.join(docsRoot, name), "utf8");
}

const projectNode = [
  '<?xml version="1.0" encoding="UTF-8"?>',
  "<!-- parents: @.frostline/none.xml -->",
  "<p-demo>",
  "  <purpose>Demo project.</purpose>",
  "  <statements>",
  "    <lookup>Resolve paths deterministically.</lookup>",
  "    <search>Repository-wide search is outside the project.</search>",
  "    <typescript>Use TypeScript.</typescript>",
  "  </statements>",
  "  <codemap>",
  "<![CDATA[",
  "* `a` -> `b`",
  "]]>",
  "  </codemap>",
  "</p-demo>",
].join("\n");

const moduleNode = [
  "<!-- parents: @.frostline/ss-demo.xml -->",
  "<m-demo>",
  "  <purpose>Demo module.</purpose>",
  "  <statements>",
  "    <literal-lookup>Resolve literal paths.</literal-lookup>",
  "    <nearest-match>Choose the nearest match.</nearest-match>",
  "    <source-path>Accept a source path.</source-path>",
  "    <result>Return the resolved path.</result>",
  "  </statements>",
  "  <codemap>",
  "<![CDATA[",
  "* `x` -> `y`",
  "]]>",
  "  </codemap>",
  "</m-demo>",
].join("\n");

const verificationNode = [
  "<!-- parents: @.frostline/m-demo.xml -->",
  "<v-m-demo>",
  "  <command>deno test --allow-all tests/core/m-demo.test.ts</command>",
  "  <test-files>",
  "    <file>tests/core/m-demo.test.ts</file>",
  "  </test-files>",
  "  <scenarios>",
  '    <literal-path target="m-demo.literal-lookup">A literal path resolves.</literal-path>',
  "  </scenarios>",
  "</v-m-demo>",
].join("\n");

Deno.test("architectural tiers share one flat schema", () => {
  for (const tier of ["project", "system", "subsystem", "module"] as const) {
    assertEquals(tierFields[tier], ["purpose", "statements", "codemap"]);
  }
  assertEquals(tierFields.verification, [
    "command",
    "test-files",
    "scenarios",
  ]);
});

Deno.test("names are unique across the node and independent of order", () => {
  for (
    const id of [
      "source-path",
      "req-cache",
      "prin-cache",
      "cache--key",
      "Cache",
      "cache-",
      "req-001",
      "req001",
    ]
  ) {
    assertEquals(
      validateKnowledge(moduleNode.replaceAll("literal-lookup", id)).valid,
      false,
    );
  }
  assertEquals(
    validateKnowledge(moduleNode.replaceAll("literal-lookup", "z-last")).valid,
    true,
  );
  assertEquals(
    validateKnowledge(moduleNode.replaceAll("m-demo", "M-DEMO")).valid,
    false,
  );
});

Deno.test("schema accepts canonical nodes of each tier", () => {
  for (
    const content of [
      projectNode,
      moduleNode,
      moduleNode.replaceAll("m-demo", "s-demo"),
      moduleNode.replaceAll("m-demo", "ss-demo"),
      verificationNode,
    ]
  ) {
    const validation = validateKnowledge(content);
    assertEquals(validation, { valid: true, errors: [] });
  }
});

Deno.test("statements may describe effects and signatures without a codemap", () => {
  const content = `<m-example>
    <purpose>Record responses.</purpose>
    <statements>
      <headers><![CDATA[Accept Map<string, string>.]]></headers>
      <cache-write>Write the response to disk.</cache-write>
    </statements>
  </m-example>`;
  assertEquals(validateKnowledge(content), { valid: true, errors: [] });
});

Deno.test("architectural fields reject legacy grouping and verification fields", () => {
  for (
    const tag of [
      "scope",
      "principles",
      "requirements",
      "technology",
      "contract",
      "inputs",
      "outputs",
      "side-effects",
      "scenarios",
    ]
  ) {
    assertEquals(
      validateKnowledge(moduleNode.replaceAll("statements", tag)).valid,
      false,
    );
  }
});

Deno.test("schema validates FQID form", () => {
  assertEquals(isFqid("m-demo.literal-lookup"), true);
  assertEquals(isFqid("m-demo"), false);
  assertEquals(isFqid("m-demo."), false);
  assertEquals(isFqid("unknown.literal-lookup"), false);
  for (
    const address of [
      "m-demo.REQ-12",
      "m-demo.req-001",
      "m-demo.req001",
      "m-demo.req-cache",
      "m-demo.foo.bar",
      "M-DEMO.lookup",
      "m--demo.lookup",
    ]
  ) {
    assertEquals(isFqid(address), false);
  }
});

for (
  const [name, transform] of [
    ["unknown root tier", () => projectNode.replaceAll("p-demo", "x-demo")],
    [
      "missing purpose",
      () => moduleNode.replace("<purpose>Demo module.</purpose>", ""),
    ],
    [
      "missing statements",
      () => moduleNode.replace(/<statements>[\s\S]*?<\/statements>/, ""),
    ],
    [
      "duplicate statements container",
      () =>
        moduleNode.replace(
          "</statements>",
          "</statements><statements><extra>Extra.</extra></statements>",
        ),
    ],
    [
      "nested groups",
      () =>
        moduleNode.replace(
          "<statements>",
          "<statements><scope><include>Lookup.</include></scope>",
        ),
    ],
    [
      "bare text in statements",
      () => moduleNode.replace("<statements>", "<statements>Ungrouped text"),
    ],
    [
      "statement outside the list",
      () => moduleNode.replace("<m-demo>", "<m-demo><extra>Extra.</extra>"),
    ],
    [
      "unknown field",
      () => moduleNode.replace("<m-demo>", "<m-demo>\n  <Roadmap>x</Roadmap>"),
    ],
    [
      "duplicate field",
      () => moduleNode.replace("<m-demo>", "<m-demo>\n  <purpose>x</purpose>"),
    ],
    [
      "uppercase statement",
      () =>
        moduleNode.replace(
          "<literal-lookup>Resolve literal paths.</literal-lookup>",
          "<ROADMAP-001>One.</ROADMAP-001>",
        ),
    ],
    [
      "legacy statement number",
      () =>
        moduleNode.replace(
          "<literal-lookup>Resolve literal paths.</literal-lookup>",
          "<REQ-12>One.</REQ-12>",
        ),
    ],
    [
      "duplicate statement name",
      () =>
        moduleNode.replace(
          "<literal-lookup>Resolve literal paths.</literal-lookup>",
          "<nearest-match>One.</nearest-match>",
        ),
    ],
    [
      "purpose with child elements",
      () =>
        moduleNode.replace(
          "<purpose>Demo module.</purpose>",
          "<purpose>Demo <b>module</b>.</purpose>",
        ),
    ],
    [
      "empty purpose",
      () =>
        moduleNode.replace(
          "<purpose>Demo module.</purpose>",
          "<purpose>  </purpose>",
        ),
    ],
    [
      "codemap without CDATA",
      () => moduleNode.replace("<![CDATA[\n* `x` -> `y`\n]]>", "* `x` -> `y`"),
    ],
    [
      "codemap content outside CDATA",
      () =>
        moduleNode.replace(
          "  <codemap>\n<![CDATA[",
          "  <codemap>\n    prose\n<![CDATA[",
        ),
    ],
    [
      "scenario without target",
      () => verificationNode.replace(' target="m-demo.literal-lookup"', ""),
    ],
    [
      "scenario target not an FQID",
      () =>
        verificationNode.replace(
          'target="m-demo.literal-lookup"',
          'target="m-demo"',
        ),
    ],
  ] as const
) {
  Deno.test(`knowledge schema rejects ${name}`, () => {
    const validation = validateKnowledge(transform());
    assertEquals(validation.valid, false);
  });
}

// ss-validation.repository-graph: the repository's own docs are a live knowledge graph.

function docsFiles(): string[] {
  return fs.readdirSync(docsRoot).filter((value) => value.endsWith(".xml"))
    .sort();
}

interface DocNode {
  name: string;
  id: string;
  tier: ReturnType<typeof tierOf>;
  parents: string[];
  statements: Set<string>;
  files: string[];
  targets: string[];
}

function docNode(name: string, content: string): DocNode {
  const document = parseXml(content);
  const id = document.tag;
  const parsed = parse(name, content);
  assertEquals(parsed.diagnostics, []);
  const parents = parsed.declarations.flatMap((declaration) =>
    declaration.selectors.map((selector) => selector.raw.slice(1))
  );
  const statements = new Set<string>();
  const files: string[] = [];
  const targets: string[] = [];
  for (const field of document.children) {
    if (field.tag === "test-files") {
      files.push(...field.children.map((file) => file.text.trim()));
    } else if (field.tag === "scenarios") {
      for (const scenario of field.children) {
        targets.push(scenario.attributes.get("target") ?? "");
      }
    } else if (field.tag === "statements") {
      for (const statement of field.children) statements.add(statement.tag);
    }
  }
  return { name, id, tier: tierOf(id), parents, statements, files, targets };
}

const nodes = docsFiles().map((name) => docNode(name, doc(name)));

Deno.test("every docs knowledge node satisfies the canonical schema", () => {
  const invalid: string[] = [];
  for (const name of docsFiles()) {
    const validation = validateKnowledge(doc(name));
    if (!validation.valid) {
      invalid.push(`${name}: ${validation.errors.join(" | ")}`);
    }
  }
  assertEquals(invalid, []);
});

Deno.test("node ID equals the file stem", () => {
  const mismatched = nodes.filter((node) => node.name !== node.id + ".xml");
  assertEquals(mismatched.map((node) => node.name), []);
});

Deno.test("the docs graph is a DAG with tier order M -> SS -> S -> P", () => {
  const rank: Record<string, number> = {
    module: 0,
    subsystem: 1,
    system: 2,
    project: 3,
  };
  const visited = new Map<string, 0 | 1 | 2>();
  let cyclic = "";
  const visit = (id: string): void => {
    const state = visited.get(id);
    if (state === 1) {
      cyclic = id;
      return;
    }
    if (state === 2) return;
    visited.set(id, 1);
    const node = nodes.find((value) => value.id === id);
    if (node !== undefined) {
      for (const parent of node.parents) {
        const parentId = path.basename(parent).replace(/\.xml$/, "");
        visit(parentId);
      }
    }
    visited.set(id, 2);
  };
  for (const node of nodes) visit(node.id);
  assertEquals(cyclic, "");

  const violations: string[] = [];
  for (const node of nodes) {
    if (node.tier === "verification" && node.parents.length !== 1) {
      violations.push(`${node.name} must verify exactly one node`);
    }
    for (const parent of node.parents) {
      const parentId = path.basename(parent).replace(/\.xml$/, "");
      const parentNode = nodes.find((value) => value.id === parentId);
      if (parentNode === undefined) {
        violations.push(`${node.name} -> missing ${parent}`);
        continue;
      }
      const childRank = node.tier === "verification"
        ? rank[tierOf(node.id.slice(2)) ?? ""]
        : rank[node.tier ?? ""];
      const parentRank = rank[parentNode.tier ?? ""];
      if (
        childRank === undefined || parentRank === undefined ||
        (node.tier === "verification"
          ? childRank !== parentRank
          : childRank >= parentRank)
      ) {
        violations.push(
          `${node.name} -> ${parentNode.name} inverts tier order`,
        );
      }
    }
  }
  assertEquals(violations, []);
});

Deno.test("role mapping holds for declared parents", async () => {
  const tracked = new TextDecoder().decode(
    await new Deno.Command("git", { args: ["ls-files"], cwd: root }).output()
      .then((output) => output.stdout),
  ).split("\n").filter((value) => value.length > 0);
  const violations: string[] = [];
  for (const file of tracked) {
    if (!/\.(ts|rs|sh|md|json|toml|yml|yaml)$/.test(file)) continue;
    const absolute = path.join(root, file);
    if (!fs.existsSync(absolute)) continue;
    const parsed = parse(
      file,
      readLeadingArea(absolute),
    );
    assertEquals(parsed.diagnostics, []);
    const parents = parsed.declarations.flatMap((declaration) =>
      declaration.selectors.map((selector) => selector.raw.slice(1))
    );
    for (const parent of parents) {
      const parentNode = nodes.find((value) =>
        value.name === path.basename(parent)
      );
      const tier = tierOf(parentNode?.id ?? "");
      if (
        (file.startsWith("packages/") && !file.includes("/tests/")) ||
        file.startsWith("integrations/codex/native/src/")
      ) {
        if (tier !== "module") violations.push(`${file} -> ${parent} (not M)`);
      } else if (
        file.split("/").includes("tests") ||
        file.startsWith("packages/workflows/prompts/")
      ) {
        if (tier !== "verification") {
          violations.push(`${file} -> ${parent} (not V)`);
        }
      } else if (
        file.startsWith("integrations/") || file.startsWith("scripts/")
      ) {
        if (tier !== "module" && tier !== "subsystem" && tier !== "system") {
          violations.push(`${file} -> ${parent} (not M|SS|S)`);
        }
      } else if (file.startsWith(".frostline/")) {
        if (!parent.startsWith(".frostline/")) {
          violations.push(`${file} -> ${parent}`);
        }
      }
    }
  }
  assertEquals(violations, []);
});

Deno.test("every scenario target FQID resolves to an existing statement", () => {
  const unresolved: string[] = [];
  for (const node of nodes) {
    for (const target of node.targets) {
      const dot = target.indexOf(".");
      const nodeId = target.slice(0, dot);
      const statementId = target.slice(dot + 1);
      const targetNode = nodes.find((value) => value.id === nodeId);
      if (targetNode === undefined || !targetNode.statements.has(statementId)) {
        unresolved.push(`${node.name}: ${target}`);
      }
    }
  }
  assertEquals(unresolved, []);
});

Deno.test("every verification test-files entry exists", () => {
  const missing: string[] = [];
  for (const node of nodes) {
    for (const file of node.files) {
      if (!fs.existsSync(path.join(root, file))) {
        missing.push(`${node.name}: ${file}`);
      }
    }
  }
  assertEquals(missing, []);
});

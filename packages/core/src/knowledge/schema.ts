// parents: @.frostline/graph/m-knowledge-schema.xml

export interface KnowledgeValidation {
  valid: boolean;
  errors: string[];
}

export const knowledgeTiers = [
  "project",
  "system",
  "subsystem",
  "module",
  "verification",
] as const;

export type KnowledgeTier = (typeof knowledgeTiers)[number];

export const tierFields: Record<KnowledgeTier, readonly string[]> = {
  project: ["purpose", "scope", "principles", "technology", "codemap"],
  system: ["purpose", "scope", "principles", "requirements", "codemap"],
  subsystem: ["purpose", "scope", "principles", "requirements", "codemap"],
  module: ["purpose", "scope", "requirements", "contract", "codemap"],
  verification: ["command", "test-files", "scenarios"],
};

const tierPatterns: Array<{ tier: KnowledgeTier; pattern: RegExp }> = [
  { tier: "verification", pattern: /^v-(?:p|ss|s|m)-/ },
  { tier: "project", pattern: /^p-/ },
  { tier: "system", pattern: /^s-/ },
  { tier: "subsystem", pattern: /^ss-/ },
  { tier: "module", pattern: /^m-/ },
];

const namePattern = /^[a-z][a-z0-9]*(?:-[a-z0-9]+)*$/;
const typePrefix = /^(?:scp-in|scp-out|prin|tech|req|in|out|eff|scn)(?:-|\d+$)/;

function isStatementId(id: string): boolean {
  return namePattern.test(id) && !typePrefix.test(id);
}

export function tierOf(nodeId: string): KnowledgeTier | undefined {
  for (const { tier, pattern } of tierPatterns) {
    const prefix = pattern.exec(nodeId);
    if (prefix && namePattern.test(nodeId.slice(prefix[0].length))) return tier;
  }
  return undefined;
}

interface Element {
  tag: string;
  attributes: Map<string, string>;
  children: Element[];
  text: string;
  cdata: string[];
}

export function validateKnowledge(content: string): KnowledgeValidation {
  const errors: string[] = [];
  let document: Element;
  try {
    document = parseXml(content);
  } catch (error) {
    return {
      valid: false,
      errors: [
        ...errors,
        `knowledge file is not parseable XML: ${
          error instanceof Error ? error.message : String(error)
        }`,
      ],
    };
  }

  const tier = tierOf(document.tag);
  if (tier === undefined) {
    errors.push(
      `root tag \`${document.tag}\` does not match a known tier node ID`,
    );
  }

  const allowed = tier === undefined ? undefined : new Set(tierFields[tier]);
  const statements = new Set<string>();
  const seen = new Set<string>();
  for (const field of document.children) {
    if (allowed !== undefined && !allowed.has(field.tag)) {
      errors.push(
        `field \`${field.tag}\` is not allowed for tier \`${tier}\``,
      );
      continue;
    }
    if (seen.has(field.tag)) {
      errors.push(`field \`${field.tag}\` appears more than once`);
    }
    seen.add(field.tag);
    validateField(field, statements, errors);
  }

  return { valid: errors.length === 0, errors };
}

function validateField(
  field: Element,
  statements: Set<string>,
  errors: string[],
): void {
  if (field.tag === "purpose") {
    if (field.children.length > 0) {
      errors.push("`purpose` must be direct text without child elements");
    }
    if (field.text.trim().length === 0) {
      errors.push("`purpose` must not be empty");
    }
    return;
  }
  if (field.tag === "codemap") {
    validateCodemap(field, errors);
    return;
  }
  if (field.tag === "command") return;
  const groups = field.tag === "scope"
    ? ["include", "exclude"]
    : field.tag === "contract"
    ? ["inputs", "outputs", "side-effects"]
    : field.tag === "test-files"
    ? ["file"]
    : undefined;
  if (!groups) {
    validateStatements(field, statements, errors);
    return;
  }

  if (field.text.trim() || field.cdata.length || !field.children.length) {
    errors.push(`Expected child groups in ${field.tag}`);
  }
  const seen = new Set<string>();
  for (const group of field.children) {
    if (!groups.includes(group.tag)) {
      errors.push(`Unexpected ${group.tag} in ${field.tag}`);
      continue;
    }
    if (group.tag === "file") {
      if (group.children.length) errors.push("file must be direct text");
      continue;
    }
    if (seen.has(group.tag)) errors.push(`Duplicate group ${group.tag}`);
    seen.add(group.tag);
    validateStatements(group, statements, errors);
  }
}

function validateStatements(
  container: Element,
  seen: Set<string>,
  errors: string[],
): void {
  if (
    container.text.trim() || container.cdata.length ||
    (!container.children.length && container.tag !== "scenarios")
  ) {
    errors.push(`Expected named statements in ${container.tag}`);
  }
  for (const statement of container.children) {
    const id = statement.tag;
    if (container.tag === "side-effects" && id === "none") {
      if (
        container.children.length !== 1 || statement.children.length ||
        statement.text.trim() || statement.cdata.length ||
        statement.attributes.size
      ) {
        errors.push("Use <none /> alone for absent side effects");
      }
      continue;
    }
    if (!isStatementId(id)) errors.push(`Invalid statement name: ${id}`);
    if (seen.has(id)) errors.push(`Duplicate statement: ${id}`);
    seen.add(id);
    if (
      statement.children.length ||
      !(statement.text + statement.cdata.join("")).trim()
    ) {
      errors.push(`Statement ${id} must contain direct text`);
    }
    if (container.tag === "scenarios") validateScenario(statement, errors);
  }
}

function validateScenario(statement: Element, errors: string[]): void {
  const target = statement.attributes.get("target");
  if (target === undefined) {
    errors.push(`\`${statement.tag}\` is missing a \`target\` attribute`);
    return;
  }
  if (!isFqid(target)) {
    errors.push(
      `\`${statement.tag}\` target \`${target}\` is not a valid FQID ` +
        "of the form `node-id.statement-id`",
    );
  }
}

export function isFqid(value: string): boolean {
  const dot = value.indexOf(".");
  if (dot <= 0 || dot === value.length - 1) return false;
  const nodeId = value.slice(0, dot);
  const statementId = value.slice(dot + 1);
  return tierOf(nodeId) !== undefined && isStatementId(statementId);
}

function validateCodemap(field: Element, errors: string[]): void {
  if (field.cdata.length === 0) {
    errors.push("`codemap` must be wrapped in CDATA");
  }
  if (field.text.trim().length > 0) {
    errors.push("`codemap` content must live inside CDATA only");
  }
  for (const section of field.cdata) {
    if (!/^[\w\s`\-+*/.,:;()[\]|&<>=!'"@#]*$/.test(section)) {
      errors.push(
        "`codemap` content is restricted to identifiers and relation operators",
      );
    }
  }
}

export function parseXml(content: string): Element {
  const source = content.replace(/^\uFEFF/, "").replace(
    /<\?[\s\S]*?\?>/g,
    (match) => " ".repeat(match.length),
  ).replace(/<!--[\s\S]*?-->/g, (match) => " ".repeat(match.length));

  const root = parseElement(source, 0);
  if (root === undefined) throw new Error("no root element found");
  const rest = skipWhitespace(source, root.end);
  if (rest < source.length) {
    throw new Error("trailing content after the root element");
  }
  return root.element;
}

function parseElement(
  source: string,
  start: number,
): { element: Element; end: number } | undefined {
  const open = source.indexOf("<", start);
  if (open < 0) return undefined;
  const nameMatch =
    /^<([A-Za-z][A-Za-z0-9-]*)((?:\s+[\w-]+\s*=\s*"[^"]*")*)\s*(\/?)>/
      .exec(source.slice(open));
  if (nameMatch === null) throw new Error(`invalid tag near index ${open}`);
  const element: Element = {
    tag: nameMatch[1],
    attributes: parseAttributes(nameMatch[2] ?? ""),
    children: [],
    text: "",
    cdata: [],
  };
  if (nameMatch[3] === "/") return { element, end: open + nameMatch[0].length };

  let cursor = open + nameMatch[0].length;
  for (;;) {
    const next = source.indexOf("<", cursor);
    if (next < 0) throw new Error(`unclosed tag \`${element.tag}\``);
    element.text += decodeEntities(source.slice(cursor, next));
    if (source.startsWith("<![CDATA[", next)) {
      const close = source.indexOf("]]>", next);
      if (close < 0) throw new Error("unterminated CDATA section");
      element.cdata.push(source.slice(next + 9, close));
      cursor = close + 3;
      continue;
    }
    if (source.startsWith("</", next)) {
      const close = source.indexOf(">", next);
      if (close < 0) throw new Error("unterminated closing tag");
      const closing = source.slice(next + 2, close).trim();
      if (closing !== element.tag) {
        throw new Error(
          `closing tag \`${closing}\` does not match \`${element.tag}\``,
        );
      }
      return { element, end: close + 1 };
    }
    const child = parseElement(source, next);
    if (child === undefined) throw new Error(`unclosed tag \`${element.tag}\``);
    element.children.push(child.element);
    cursor = child.end;
  }
}

function parseAttributes(source: string): Map<string, string> {
  const attributes = new Map<string, string>();
  for (const match of source.matchAll(/([\w-]+)\s*=\s*"([^"]*)"/g)) {
    attributes.set(match[1], decodeEntities(match[2]));
  }
  return attributes;
}

function decodeEntities(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function skipWhitespace(source: string, index: number): number {
  let cursor = index;
  while (cursor < source.length && /\s/.test(source[cursor])) cursor += 1;
  return cursor;
}

---
name: frostline-graph
description: Authoritative specification for the Frostline (FLI) architectural knowledge graph - 4-tier contract schema, statement grammar, FQID addressing, parents linking protocol, and codemap discipline. Load when creating or modifying architectural nodes (P/S/SS/M) in .frostline/graph/.
---

# Frostline (FLI) Graph Specification

## 1. System Model & Core Axioms

Frostline (FLI) is an architectural knowledge graph connecting project intent to codebase implementation via a Directed Acyclic Graph (DAG) of contracts and child-owned in-file parent declarations.

### Core Axioms

1. **Architectural Hierarchy:** The graph reflects the architectural decomposition of the system from global intent down to concrete implementation modules (`P -> S -> SS -> M`).
2. **Inheritance without Duplication:** Knowledge is anchored at the highest applicable abstraction level; descendants inherit context without duplication. Duplicate statements across nodes or levels are forbidden.
3. **Contract-Driven Authority:** Contracts are primary: implementation source code realizes specified contractual obligations.
4. **Physical Grounding (No Invented Abstractions):** Every node in the graph must represent a tangible codebase entity, directory, component, or deliverable. Artificial grouping nodes without distinct invariants are invalid.
   - *The Deletion Test:* If removing a node from the graph loses no unique architectural invariants or domain constraints that cannot live in its parent or children, the node must not exist.

---

## 2. Tier Matrix & Decomposition Topology

Every graph node is an individual XML file; the root tag matches the node's unique identifier. Architectural nodes (`p-*`, `s-*`, `ss-*`, `m-*`) live in `.frostline/graph/`.

### 2.1. Tier Matrix

| Tier             | Root Tag | Scope & Scale                                                  | Allowed Fields (Strict Closed Set)                                    |
| ---------------- | -------- | -------------------------------------------------------------- | --------------------------------------------------------------------- |
| **Project**      | `<p-*>`  | Global intent, deliverable unit, platform & macro-layout.      | `<purpose>`, `<scope>`, `<principles>`, `<technology>`, `<codemap>`   |
| **System**       | `<s-*>`  | Autonomous domain, major service, or system protocol boundary. | `<purpose>`, `<scope>`, `<principles>`, `<requirements>`, `<codemap>` |
| **Subsystem**    | `<ss-*>` | Functional cluster of modules, pipeline orchestration.         | `<purpose>`, `<scope>`, `<principles>`, `<requirements>`, `<codemap>` |
| **Module**       | `<m-*>`  | Atomic implementation component: interface contract and logic. | `<purpose>`, `<scope>`, `<requirements>`, `<contract>`, `<codemap>`   |

The verification plane (`<v-*>`) is specified by the project-local `frostline-verification` skill (`.agents/skills/`); verification nodes live in `.frostline/graph/` side by side with architectural nodes.

### 2.2. Topology & Hierarchy Normatives

- **Project Boundary Definition:** One `<p-*>` node corresponds to exactly one independently deliverable or releasable unit (e.g., an application, package, or tool with its own versioning, metadata, or lifecycle). A Git repository is not inherently a project.
- **Multi-Project Roots:** A single `.frostline/` catalog may contain multiple independent `<p-*>` root nodes.
- **Tier Collapse (Direct Attachment):** An intermediate tier (`ss-*` or `s-*`) is introduced **only** if the grouping holds its own distinct domain invariants, policies, or contracts. In the absence of intermediate invariants, a child module (`m-*`) attaches directly to an `<s-*>` or `<p-*>`.
- **Module Is a Membrane:** `<m-*>` is the atomic decomposition floor. There are no sub-module tiers and no finer decomposition inside `m-*`; internal structure belongs to source code, not to the graph.
- **Vertical-Only Parents:** The `parents:` linking hierarchy is strictly directed upward (`M -> SS/S/P`, `SS -> S/P`, `S -> P`). Horizontal links between siblings (`P -> P`, `S -> S`, `M -> M`) are forbidden.
- **Cross-System & Cross-Project Seams:** Interactions between peer nodes or independent projects must never use `parents:` links. They are expressed strictly via shared symbol references within `<codemap>` and cross-referenced statement FQIDs in requirements.

---

## 3. Graph Linking Protocol

A file declares its graph participation in its very first comment immediately following optional file preludes (UTF-8 BOM, shebang `#!`, XML prolog `<?xml ?>`):

```text
parents: @<path>[, @<path>]
```

### 3.1. Comment Syntax

- **`//` (C#, TS, Rust, Go):** `// parents: @.frostline/graph/m-payment.xml`
- **`#` (Python, Shell, YAML):** `# parents: @.frostline/graph/m-payment.xml`
- **`<!-- -->` (XML, HTML, MD):** `<!-- parents: @.frostline/graph/ss-billing.xml -->`
- **`--` (SQL, Lua):** `-- parents: @.frostline/graph/m-ledger.xml`

### 3.2. Role Mapping

| File Role                             | Target Parent Node                                 |
| ------------------------------------- | -------------------------------------------------- |
| Implementation Source (`src/`)        | `<m-*>` (Implementation Module)                    |
| Test Suites (`tests/`)                | `<v-*>` (Verification Node)                        |
| Verification Node (`.frostline/graph/`) | Verified Target Node (`m-*`, `ss-*`, `s-*`, `p-*`) |
| Architectural Node (`.frostline/graph/...`) | Superior Graph Node (`M -> SS/S/P`, `SS -> S/P`, `S -> P`) |

---

## 4. Field Definitions & Boundaries

- `<purpose>` describes why the node exists in direct text.
- `<scope>` groups named statements under `<include>` and `<exclude>`.
- `<principles>` contains stable design decisions.
- `<technology>` records project platform and framework choices.
- `<requirements>` defines behavior and invariants.
- `<contract>` groups module statements under `<inputs>`, `<outputs>` and `<side-effects>`. Use `<side-effects><none /></side-effects>` for no side effects.
- `<codemap>` projects implementation symbols and their relations in CDATA.

## 5. Statement Grammar & Addressing

Agents must not create new statements without user approval.
Agents may freely create, edit, restructure or remove codemap content.

Use lowercase kebab-case for XML names and file stems. The root tag equals the filename without `.xml`. Keep the tier prefix on node IDs.

Name each statement after its proposition. Its container determines the type. Omit type prefixes and serial numbers. Statement names must be unique across the entire node, including all groups. Reordering statements preserves their IDs. Keep IDs stable when rewording the same proposition.

A fully qualified identifier (FQID) has the form `node-id.statement-id`. For example, `m-payment.idempotent-retry` addresses a requirement in `m-payment.xml`.

```xml
<!-- parents: @.frostline/graph/ss-billing.xml -->
<m-payment>
  <purpose>Capture payments.</purpose>
  <scope>
    <include><capture>Submit payments to the acquirer.</capture></include>
    <exclude><refunds>Reverse settled payments.</refunds></exclude>
  </scope>
  <requirements>
    <idempotent-retry>Repeated keys return the cached receipt.</idempotent-retry>
  </requirements>
  <contract>
    <inputs>
      <request-headers><![CDATA[Headers: Map<string, string>.]]></request-headers>
    </inputs>
    <outputs>
      <receipt>Return the transaction ID and status.</receipt>
    </outputs>
    <side-effects>
      <gateway-request>Send the capture request to the gateway.</gateway-request>
    </side-effects>
  </contract>
</m-payment>
```

Use CDATA for signatures containing XML-special characters.

---

## 6. Codemap Specification

The `<codemap>` field is the node's single inventory surface: navigation anchors plus executable pseudocode in one projection. It contains a symbolic projection of the node onto concrete code elements, formatted as a Markdown list wrapped inside a `<![CDATA[ ... ]]>` block.

### 6.1. Invariants

1. **Symbols Only (No Prose):** Permitted content is strictly implementation code identifiers and relation operators. Natural language sentences, words, and comments are forbidden.
2. **Absolute Ban on FQIDs:** FQIDs (`node-id.statement-id`) belong exclusively to text fields and must never appear inside `<codemap>`. Codemap belongs strictly to source code symbols.
3. **Operator-Based Semantics:** State transitions, conditions, and dynamic semantics must be expressed strictly via relational and logical operators (e.g., `cond => state == val`), never descriptive text.
4. **Allowed Operators:** Strictly restricted to:
   - `->` (Invocation, dispatch, sequential flow)
   - `=>` (State transition, event emission, condition implication)
   - `==`, `!=` (Equality, value/state invariant)
   - `+` (Aggregation, composition, parallel execution)
   - `|` (Choice, variant, fallback)
   - `:` (Type signature, interface implementation)
5. **Tree Coverage:** A parent node's Codemap must cover the public boundaries, interfaces, and inter-relations of all its child sibling nodes at its resolution level.
6. **Public Surface:** Captures key facades, domain aggregates, entrypoints, and main data flows. Internal helpers, loop state, and method bodies are excluded.

### 6.2. Canonical XML Example (Project Tier)

```xml
<codemap>
<![CDATA[
* `apps/api_gateway` -> `services/account` + `services/payment` + `services/settlement`

* `ApiGateway.handle_request` -> `AuthTokenVerifier.verify` -> `RouteDispatcher.dispatch`
* `RouteDispatcher.dispatch` -> `AccountFacade` | `PaymentFacade` | `SettlementFacade`

* `PaymentFacade.charge(CreateChargeCmd)` -> `AccountFacade.hold_funds` -> `PaymentPipeline.execute`
* `AccountFacade.hold_funds` -> `Account.balance.available >= Cmd.amount` => `LedgerStore.create_hold`
* `Payment.account_id == Account.id`
* `Payment.amount.currency == Account.currency`

* `PaymentPipeline.execute` -> `GatewayRouter.route(PaymentMethod)`
* `GatewayRouter.route` -> `StripeAdapter` | `AdyenAdapter` | `BankRailsAdapter`
* `StripeAdapter` : `IGatewayAdapter`
* `AdyenAdapter` : `IGatewayAdapter`

* `IGatewayAdapter.charge` -> `GatewayResponse.status == Succeeded` => `Payment.status = Captured`
* `IGatewayAdapter.charge` -> `GatewayResponse.status == Failed` => `Payment.status = Failed`

* `Payment.status == Captured` => `EventOutbox.publish(PaymentCaptured)`
* `Payment.status == Failed` => `AccountFacade.release_hold` + `EventOutbox.publish(PaymentFailed)`

* `PaymentCaptured` => `LedgerFacade.commit_hold` + `ReceiptService.issue` + `WebhookDispatcher.broadcast`

* `SettlementCron.daily_reconcile` -> `GatewayReportParser.fetch_settled` + `LedgerFacade.unsettled_entries`
* `ReconciliationEngine.match` -> `SettlementBatch.status = Balanced` | `AlertService.notify_finance`
]]>
</codemap>
```

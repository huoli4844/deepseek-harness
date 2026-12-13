---
description: Operator-view UI specification for the Shaoshi workbench, placeholder edition
status: draft
owner: Shaoshi DSH product and engineering
created: 2026-11-23
expires: 2026-12-23
promotion-target: docs/developer/discussion/shaoshi-workbench
---

# YuanShu workbench: operator-view UI specification (placeholder edition)

English | [中文](operator-workbench-ui-spec.zh.md)

> Version: v0.1 · Date: 2026-11-23 · Status: design draft, not yet implemented. Scope: the company-operator view of the Shaoshi tenant (shaoshi), complementing `design.md` / `integration-design.md` at the UI layer. Important notice: every number in this document is a placeholder, not live data; the placeholder rules are defined in section 2.

---

## 1. Design goals and current state

### 1.1 Goals

Let the company operator **answer three questions in one screen**: how is the company doing now, where did something go wrong, and what must be decided today. The main line is "results → anomalies → projects → functions → evidence" rather than stacking charts per position.

### 1.2 Current facts (verification findings)

| Dimension | Fact |
|---|---|
| API scale | shaoshi exposes 308 operations, 211 of them mounted under `projects/{code}/`, naturally a "bookkeeping per project" view with no company-level entry point |
| Contract quality | 308/308 responses are `RuntimeRouteResponse` (arbitrary `data`), the 144 write operations are `GenericJsonRequest`, and there are **zero query parameters** (no pagination/filter/sort) |
| Frontend state | `packages/experimental/yuanshu-platform-core`, 11 sections; Live mode wires only 5 MCP tools (profile / home / briefing / decisions / position) |
| Frontend resolved fields | `platform-home.ts`: `risks` (id, title, risk_code, project_name, handler_name, deadline, status), `my_tasks` (id, name, code, project_name, owner_name, plan_end, status), `projects` (name), `milestones` (name), `kpis` (label, value, reason, etc.), `items` (title, etc.), `workflows` (label, etc.) |
| Permission constraint | The workbench projection is a position view, not a permission system; the `tenant_data_query_records` aggregation defaults to **published metrics**, and all 8 current metric definitions are draft while `kpi_results` is an empty table |
| Data gaps | No company-level aggregation API, no time-series snapshots, no report export, no unified approval state machine (the only explicit decision API is the controlled document version `decision`), no alerting API |

### 1.3 Three data-support tiers

Every element in the design draft must fall into one of the following three tiers and carry the corresponding status label in the UI:

- **Tier A · API ready** (label: `API ready · sample pending`)
  - `workbench_briefing`: the four count categories — overdue decisions, delayed purchases, inspection backlog, and open quality exceptions (`briefing.go:202-302`)
  - `workbench_home`: `risks` / `my_tasks` / `projects` / `milestones`
  - `workbench_decisions`: the decision-record list
  - `workbench_profile` / `workbench_position` / `workbench_navigator`: identity, position, navigation
- **Tier B · path exists, contract missing** (label: `fields TBD`)
  - `stage-tree` / `gates` / `risks` / `finance-summary` / `service-summary` / `quality-exceptions` / `delivery-followups`
  - The paths exist but responses are generic; frontend field mapping is confirmed only after the backend adds typed schemas
- **Tier C · no API** (label: `pending integration`)
  - The four company-level KPIs (total contract value, on-time task completion rate, incoming-inspection first-pass yield, on-time shipment rate)
  - Micro-trend time series, evidence linkage, suggested actions, approval buttons

---

## 2. Placeholder rules (mandatory)

### 2.1 Numeric placeholders

- Display uniformly as `— — —` in the secondary text color (`--color-text-tertiary`), keeping the 24px font size and the original layout.
- List-item placeholders display uniformly as `— Item 1`, `— Item 2`; never invent business titles.
- **Forbidden**: filling in 0, any concrete number, fake realistic percentages, or carrying Demo-mode fixture values into Live mode.

### 2.2 Status labels

Every placeholder element must display **both** the status label and the data source.

| Label | Meaning | Style | Follow-up action |
|---|---|---|---|
| `API ready · sample pending` | Tier A: API and fields are defined; only live data is missing | success background | One live-projection capture replaces the placeholders |
| `fields TBD` | Tier B: the path exists, the contract is generic | info background | Map fields after the backend adds typed schemas |
| `pending integration` | Tier C: no API today | warning background | Integrate after the aggregate projection or metric publication lands |

### 2.3 The four card elements

Every KPI card always contains: the metric name, the value (or placeholder), the metric-caliber note, and the source + status label. When the caliber is missing, display "caliber definition pending publication"; never derive it from the missing formula.

---

## 3. Global frame

### 3.1 Sidebar navigation (four groups)

| Group | Sections | Data support |
|---|---|---|
| Business view | Business overview, anomalies and decisions, project drill-down | Mostly Tier A, with Tier C placeholders |
| Function operations | Quality · supply · delivery · finance | Tiers B / C, mostly placeholders |
| My work | Today's work, my tasks, schedule, notifications, work groups | Tier A (home tasks / milestones) |
| Resources | Files and materials, work methods | Knowledge/SOP tools, designed separately |

> The existing Live-mode filter rules (`project-operations` for project managers only, `position-operations` for non-project-managers only) leave the company operator without a global page. The operator view should fill this capability gap without changing the original position-view filter logic.
>
> **Navigation integration (implementation constraint)**: the five screens are five **top-level menu items** laid flat into the "business view" group above, sharing the workbench's existing sidebar; the content-area component (`OperatorWorkbench`) receives only the current screen id and renders content, and **must not carry its own sidebar or title bar**. Never nest a second-level menu inside the business overview — that would create two navigation systems with same-named menus, leaving users unable to tell which one to click.

### 3.2 Top bar

Left: the current page title. The right side always shows three things: the current role (from `workbench_profile`), the time range (default: the current quarter), and the data refresh time (when no field exists, display "freshness not provided").

---

## 4. Five-screen specifications

### 4.1 Business overview (first screen)

**Layout**: 4 KPI cards + 2 queues + 1 data-health note. No wall of charts.

**4 KPI cards (all Tier C placeholders)**

| Metric | Placeholder caliber | Expected source | Integration condition |
|---|---|---|---|
| Total contract value | Tax-inclusive amount of signed contracts | `fin_contracts` | Requires a company-level aggregate projection + metric publication |
| On-time task completion rate | Actual completion ≤ planned completion | `prj_project_tasks` | Same as above; keep the caliber separate from the platform's `tsk_collab_tasks` |
| Incoming first-pass yield | Passed count / inspected count | `qwh_quality_inspections` | Same as above |
| On-time shipment rate | Shipped by the promised date | Requires a new API first | shaoshi has no shipment path, only `deliveries` |

**Four anomaly queues (Tier A)**: overdue decisions / delayed purchases / inspection backlog / open quality exceptions, sourced from `workbench_briefing`, with counts placeholdered as `—` and each entry carrying source and freshness; click to drill into the record.

**Today's decisions (Tier A)**: sourced from `workbench_decisions`, showing the title / impact / suggestion field slots; click to enter the decision center.

**Data-health note**: always shows "inventory turnover, after-sales tickets, and KPI attainment have no confirmed data yet → metric backlog"; never placeholder it and never fabricate zero values.

### 4.2 Anomalies and decisions

**Layout**: filter queue on the left + detail drawer on the right.

- Filter bar: all / overdue decisions / delayed purchases / inspection backlog / quality exceptions, with counts from `workbench_briefing` (Tier A).
- Queue entry: severity dot (red = overdue, amber = pending), item name, days overdue, source tool name.
- Detail drawer in four parts: key facts (Tier B, fields TBD), linked evidence (Tier C, needs `workbench_records` + `ontology_context` adaptation), suggested actions (Tier C, an Agent-assembled artifact), action buttons (Tier C, the Shaoshi supervision Action needs adaptation).
- Action buttons stay placeholdered in the disabled state, labeled "governance chain pending adaptation"; at implementation time they follow `action_preflight → request → approve → execute`.

### 4.3 Project drill-down

**Layout**: portfolio card → single-project 360 summary → detail drill-down.

- Portfolio card (Tier A): from `workbench_home.projects`, showing name, stage, progress, and risk tags; the progress field is unresolved today, labeled `fields TBD`.
- Single-project 360 with six panels (Tier B): stage tree / gates / risks / finance / quality / next action, mapping to `stage-tree` / `gates` / `risks` / `finance-summary` / `quality-exceptions` / `decision-queue`. Values inside panels are always placeholders, annotated with the source path.
- Globally load only the `projects` master data; fetch details on demand after a project is selected, avoiding spreading all 211 project APIs at once.

### 4.4 Function topics

Four ledgers: quality / supply / delivery / finance. All are currently Tier B / C: keep the page skeleton and filter controls, use placeholder rows in the list area, and annotate the corresponding table names (such as `qwh_quality_inspections`, `pur_purchase_orders`, `srv_shipments`, `fin_contracts`). Replace domain by domain as the backend ships typed projections.

### 4.5 Evidence and traceability

`workbench_records` provides reads constrained by position/domain/page/keyword/status and serves as the drill-down terminus. The linked evidence chain (decision → record → controlled document → knowledge citation) currently requires `ontology_context` / `ontology_objects_query` adaptation for Shaoshi bindings; show placeholder links first, labeled "evidence chain pending adaptation".

---

## 5. Component specification list

| Component | Fields | Tier | Placeholder rendering |
|---|---|---|---|
| KPI card | Metric name / value / caliber / source / status | C | Value `— — —` + pending integration + table name |
| Anomaly row | Severity / item / overdue / source | A | Count `—` + API ready |
| Decision row | Title / impact / suggestion | A | Placeholder title + API ready |
| Project card | Name / stage / progress / risk | A+B | Progress `—` + fields TBD |
| Project 360 panel | Panel name / key numbers / source path | B | Numbers `—` + source path |
| Detail drawer | Facts / evidence / suggestions / actions | B+C | Sectioned placeholders + matching labels |

---

## 6. API replacement path

### P0 · zero backend changes

- Wire the first screen's four anomaly queues, today's decisions, and the risk/task/project lists to real projections (Tier A capture-and-replace).
- Keep every Tier C element placeholdered; add no new APIs.

### P1 · governed backend projections

- Publish the metric definitions (review and publish the 8 drafts), produce rows in `kpi_results`, and replace the four KPI cards.
- Add typed response schemas for Tier B paths; add pagination / filter / sort query parameters to the list APIs.
- A unified approval state machine (submit / approve / reject) covering payment requests, acceptance, and engineering changes.

### P2 · data and capability completion

- Build the company-level aggregate dashboard API, time-series snapshots, and the event-cursor API.
- Add the inventory-balance ledger and after-sales ticket OCR entry.
- Add report export, alerting rules, and enumerable MES resource metadata.

---

## 7. Acceptance points

1. No fabricated values appear in Live mode; every `— — —` carries a status label and a source.
2. Tier A elements are replaceable item by item once live projections arrive, with no layout change required.
3. Placeholder rules are identical in Demo and Live modes; never mislead with "Demo has data, Live shows an empty list".
4. Every card has an explicit drill-down target; elements without one are labeled "drill-down not yet available".
5. No faked success: action buttons stay disabled until the Action adaptation lands.

---

## 8. Open questions

- Capturing real live projections (requires an employee session; unauthenticated local 3080 returns 401, so no capture was done this time).
- The actual response field structures of the Tier B APIs, to be confirmed by the backend or traffic capture.
- Whether the company-operator role is defined in the `workbench_profile` position mapping; if not, the position mapping must be added first.

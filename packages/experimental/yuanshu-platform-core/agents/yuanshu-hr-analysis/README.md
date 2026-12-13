---
description: "YuanShu HR investment analysis agent: consolidates authorized personnel, weekly-report work hours, payroll, and project data for a specified month and organization scope, and produces a fixed-template Excel after human review."
kind: "package-reference"
---

# YuanShu HR Investment Analysis Agent

English | [中文](README.zh.md)

Version: business definition draft 1.0. Status: DSH Web App declares the `yuanshu-hr-analysis` Agent preset and the workbench registers the matching skill. The dedicated analysis plugin and formal Excel template remain unimplemented, so the full analysis cannot yet run.

## Positioning and trigger

For authorized HR team members: for a specified month and organization scope, consolidate the YuanShu backend's authorized personnel, weekly-report or work-hour, payroll, project, and functional-work evidence into a recomputable HR investment analysis. The flow starts when an employee asks the YuanShu workbench for things like "generate last month's HR investment analysis" or "summarize a month's project allocations and HR work structure". The first version targets generating one Excel on demand.

## Inputs and the single deliverable

- Inputs: the current tenant and employee identity, the statistics month, the organization and personnel scope, the approved working-day calendar, the classification and adjustment rules, and the data snapshots available from the YuanShu backend. When the month or scope is missing, the initiator confirms it first.
- Single deliverable: one fixed-version Excel. The first six worksheets carry the overview, coverage and calculation basis, project structure, individual details, load and efficiency, and management suggestions; the last six carry allocation details, anomalies and review, HR work structure, HR metrics, HR process details, and data sources and gaps.
- The output's business columns, order, calculation sources, and historical regression conditions are maintained in the [Excel output content definition](../../skills/yuanshu-hr-analysis/references/输出内容定义.md). The HR team must confirm that definition; the formal executable template and field versions are maintained by the future analysis plugin and kept in sync with it. The file records the data snapshot, rule version, template version, statistics scope, and coverage.

## Required skills and plugins

| Dependency | Provider | Current status | Purpose |
| --- | --- | --- | --- |
| `yuanshu-hr-analysis` employee skill | YuanShu workbench plugin `@deepseek-ai/dsh-yuanshu-platform-core` | Skill files and Host registration are established; discoverable when the workbench plugin is active | Constrains the monthly analysis, human review, and Excel delivery flow. |
| Dedicated HR analysis capability | The HR analysis business plugin under development and the YuanShu backend | Not released yet | Provides authorized data snapshots, classification review, deterministic computation, reconciliation, task status, and fixed-template Excel export. |
| Agent preset | Built into the DSH Web App composition | Registered; visible in the agent roster after restarting the Host | Provides the dedicated persona, skill access, and a stop rule while analysis capability is missing. Detailed dependency diagnostics require the dedicated plugin. |

Other existing employee skills are not first-version dependencies. Ordinary enterprise data queries cannot substitute for the dedicated analysis capability, nor assemble a formal Excel that contains payroll.

### Handling missing dependencies

When the formal Agent preset starts, it first checks that the skill is discoverable, that the workbench plugin providing it is installed and enabled, and that the dedicated HR analysis capability is available. On a failed check the analysis stops, no file is generated, and the user is prompted with the confirmed reason:

| Check result | Prompt to the user |
| --- | --- |
| Workbench plugin not installed | "The YuanShu workbench plugin is missing. Install and enable it before using HR investment analysis." |
| Workbench plugin installed, but the employee connection or skill is not enabled | "The YuanShu workbench is installed, but the HR investment analysis skill is not available yet. Enable the employee connection, or update the workbench plugin and retry." |
| Skill available, but the dedicated HR analysis plugin is not installed although it has been released | "The HR analysis plugin is missing. Install and enable it before generating the Excel." |
| Dedicated plugin not released yet | "The computation and Excel export capability required by HR analysis has not been released; a formal file cannot be generated yet." |
| Plugin installed but the capability check failed | "The HR analysis capability is temporarily unavailable. Check the plugin status and retry after it recovers." |
| Plugin and skills ready, but the current account is not authorized | "The current account lacks HR analysis or export permission for the selected scope. Contact an administrator to check the authorization." |

A missing skill alone must not be taken as proof that the plugin is not installed; an authorization denial, an invalid connection, or a backend data gap must not be explained as an installation problem either. When the runtime cannot determine the exact cause, report "dependency status temporarily unconfirmed" and let the workbench record diagnostics, avoiding wrong installation guidance.

## Division of responsibilities and boundaries

| Part | Responsibilities and boundaries |
| --- | --- |
| Agent | Understands requests, checks scope, orchestrates data retrieval and review, proposes evidence-based classifications and written suggestions, and checks task status; it cannot set the payroll calculation basis itself or change template fields. |
| Employee skill | [HR investment analysis](../../skills/yuanshu-hr-analysis/SKILL.md) describes the employee-visible flow, human confirmation points, completion and failure states; it carries no backend connection logic. |
| Workbench and backend | Authorize by tenant, employee, action, and data scope; provide bounded data snapshots, deterministic computation, reconciliation, task recovery, audit, and Excel export. The dedicated analysis capability is still under development; existing ordinary read-only queries cannot stand in for it. |
| Human review | Authorized reviewers handle low-confidence classifications, gaps, work-hour adjustments, and rule conflicts, and record the conclusion, reason, operator, and time; the formal export stops while required review items are incomplete. |

Collect only authorized work data — never online duration, screen behavior, chat content, or location. The analysis serves workload and process improvement; personal performance evaluation requires separate authorization. A complete Excel containing personal payroll, hourly rates, or data that lets hourly rates be inferred is delivered only to authorized HR team members. Other views for department heads, management, and the employee themself need independent permissions and template versions and cannot be produced by dropping columns from the complete file.

The first version creates no A2UI report interface, preview file, Feishu document, or separate chart deliverable. The original request's automatic monthly report push, group alerts, and natural-language slice Q&A belong to later capabilities; task failures must still report status and reason. When the data source is empty, authorization cannot be confirmed, coverage or reconciliation fails, or the task result is unknown, do not claim successful generation; before retrying, query the original task status first to prevent duplicate exports.

## Acceptance baseline

Repeated runs on the same data snapshot and rule version produce identical worksheet structures and values; cross-month week windows, missing reports, manual adjustments, permission denials, failure recovery, and sensitive-field isolation all pass checks. Regression uses the six historical targets for July through October 2026 from the original request; the exact targets and tolerances are in the [Excel output content definition](../../skills/yuanshu-hr-analysis/references/输出内容定义.md). The November 2026 HR work structure sample sheet from the original request is used to verify the nine work-item categories and their output evidence. Business classifications and undecided calculation bases become formal acceptance criteria only after the HR team confirms them.

---
description: "Overview of YuanShu workbench business skills: loading and invoking the work-report, business-record creation, business-capability query, custom-page creation, HR-analysis, and operations-report skills."
kind: "package-reference"
---

# Workbench Business Skills

English | [中文](README.zh.md)

- The `/yuanshu-work-report` command loads the work-report skill. In conversation you can also say "write my daily report", "write my weekly report", or "write a project weekly report". Before creating a new report the skill first queries your own reports for the current period; a project weekly report confirms the project scope and reviews each item before saving. [Work report](yuanshu-work-report/SKILL.md)
- The `/yuanshu-business-record-create` command loads the business-record creation skill. In conversation you can also say "register a device" or "create an onboarding task": download a template, upload a sheet, or describe the content, then verify and save. [Business record creation](yuanshu-business-record-create/SKILL.md)
- The `/yuanshu-business-capabilities` command queries whether a given business supports creation and what material to prepare. You can also ask "can I create a project contract now?". [Business capability query](yuanshu-business-capabilities/SKILL.md)

- The `/yuanshu-custom-page-create` command loads the custom-page creation skill, guiding the employee to preview, confirm the name, and publish to "My personal page". [Custom page creation](yuanshu-custom-page-create/SKILL.md)
- The `/yuanshu-hr-analysis` command loads the HR investment analysis skill; you can also say "generate last month's HR investment analysis". It reviews data and attribution within the authorized scope, and once the workbench provides the formal analysis and export capability it delivers the single fixed-template Excel. [HR investment analysis](yuanshu-hr-analysis/SKILL.md)
- The `/yuanshu-ops-report` command loads the operations-report skill; you can also say "generate the company operations brief". It checks permissions per module, aggregates projects, finance, tasks, staffing, and cash flow, and delivers a fixed eight-sheet Excel after confirmation. [Operations report](yuanshu-ops-report/SKILL.md)

When adding a skill, follow the [development rules](AGENTS.md) and update the [skill package overview](技能包总览.md).

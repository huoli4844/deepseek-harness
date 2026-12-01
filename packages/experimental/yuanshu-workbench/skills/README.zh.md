---
description: "元枢工作台业务技能总览：工作报告、新建业务表单、查询业务能力、创建自定义页面、人力投入分析与整体运营情况简报技能的加载与调用。"
kind: "package-reference"
---

# 工作台业务技能

[English](README.md) | 中文

- 命令 `/yuanshu-work-report` 加载工作报告技能。在对话中也可以说「写日报」「写周报」或「写项目周报」。新建前先查询本人本期报告，项目周报按项目确认范围并逐项复核保存。[工作报告](yuanshu-work-report/SKILL.md)
- 命令 `/yuanshu-business-record-create` 加载新建业务表单技能。在对话中也可以说「新建设备」或「新建入职任务」，下载模板、上传表格或描述内容，核对后保存。[新建业务表单](yuanshu-business-record-create/SKILL.md)
- 命令 `/yuanshu-business-capabilities` 查询指定业务能否新增、需准备哪些资料。也可以问「现在能新增项目合同吗」。[查询业务能力](yuanshu-business-capabilities/SKILL.md)

- 命令 `/yuanshu-custom-page-create` 加载创建自定义页面技能，指引员工预览、确认名称并发布到「我的个人页」。[创建自定义页面](yuanshu-custom-page-create/SKILL.md)
- 命令 `/yuanshu-hr-analysis` 加载人力投入分析技能，也可以说「生成上月人力投入分析」。按已授权范围复核数据和归属，待工作台提供正式分析与导出能力后取得唯一的固定模板 Excel。[人力投入分析](yuanshu-hr-analysis/SKILL.md)
- 命令 `/yuanshu-ops-report` 加载整体运营情况简报技能，也可以说「生成公司整体运营情况」。逐模块核对权限，汇总项目、财务、任务、人员与现金流，经确认后交付固定八表 Excel 简报。[整体运营情况简报](yuanshu-ops-report/SKILL.md)

新增技能时遵循[开发规则](AGENTS.md)，并更新[技能包总览](技能包总览.md)。

# 企业全局只读分析

[English](README.md) | 中文

按 2026-12-07 正式接入说明，复用当前员工 Bearer 与租户绑定，统一访问 deepseek-harness 下八项业务分析能力。exact policy 仅允许七条 GET 模板与唯一 business-data/query POST；不开放任意方法、路径、SQL、请求头或身份覆盖。无菜单权限码不阻断这八项读取，后台仍负责认证、成员关系及租户业务库绑定。无权或故障不回退旧 shaoshi 接口。

模型工具 yuanshu_business_data 提供 tables/describe/query/dictionaries 四种模式；目录可按关键词分片发现，结构和字典详情按 offset 分片，content_hash 用于检查片段一致性。query 每次读取实时表结构并校验字段、筛选、排序和聚合，请求最多128KiB。默认单页200、最多1000；按 has_more/next_offset 继续，完整性异常明确失败，超模型预算不交付假完整JSON。响应业务数据不缓存。

金额、小数及大于JS安全整数的数值原文转为文本，避免先丢精度再解释。聚合优先后台执行；多页不是共享快照，不承诺完整导出一致性。查询默认包含软删除，调用方根据实时字段和业务目的显式处理；不同币种、单位和含税口径不得混加。复合外键需按约束名和全部列匹配，不因项目相同构造逐笔关系。

FlowGuideSource 复用本模块，图谱展示代理使用新前缀；节点返回分析表引用，即使原capabilities为空也能分析。旧evidence模式保留为明确选择的原业务GET工具，原权限不变；新分析优先通用query，不自动用原受限接口降级。原新增/修改/删除、日报周报、同步和智能体发布均不受此只读协议授权替代。

MCP工具继续通过现有已授权连接发现和执行，不新建连接；BusinessResult解包在 capability-catalog/business-result.ts 区分RPC错误、isError、outcome、HTTP状态和body.code，未知或超限不可作完整事实。

本次不把固定看板和个人数据卡整体改为通用表查询：既有卡片继续使用其GET定义；新企业GET在只读目录与代理中识别准确协议，复杂POST分析通过专用工具。对话个人页如需绑定结构化查询配置，须另扩展受控卡片契约，不能将请求体塞进原GET参数。

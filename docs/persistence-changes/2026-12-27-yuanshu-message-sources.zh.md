---
description: "记录持久化类型更改及其兼容性确认。"
kind: persistence-change
---

# 2026-12-27-yuanshu-message-sources

[English](2026-12-27-yuanshu-message-sources.md) | 中文

## 概述

第 4 版类型清单在收件箱插入消息、开发者消息、用户消息和标题请求中收录了已有的 `yuanshu-flow-guide` 和 `yuanshu-delete-review` 消息来源。

## 目录

- [声明](#declaration)
- [兼容性](#compatibility)
- [验证](#verification)
- [开发备注](#dev-note)

<a id="declaration"></a>
## 声明

```yaml persistence-change
schemaVersion: 1
id: 2026-12-27-yuanshu-message-sources
baseline: false
changes:
  - root: "event:agent/inbox/spliced"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    after: "5e948cda4e1b2281efc7e6c5945cc91d9797b8322d2c4e77deb25bcd5170eb49"
    decision: same-version
  - root: "event:developer/message"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    after: "c218abb86bb4d0ddba43744d722e8d4b87b73b31f11ae46baa4936296eee2043"
    decision: same-version
  - root: "event:session/title-llm-request"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    after: "dce2860ae458ab22fafe9269c12c4a7d767f3e6e538ac8d0ead68b1063f825b4"
    decision: same-version
  - root: "event:user/message"
    previous: "2026-12-16-browser-screenshot-css-viewport"
    after: "cf61efa9d436a4ad60dfa86c05f4cf74eb95c808e3bef063c3a2128850e7e947"
    decision: same-version
```

<a id="compatibility"></a>
## 兼容性

旧版元枢已写入这两种 `kind` 和删除复核的 `form` 值 `instructions`，旧版读取器可以照常读取当前写入的内容。当前读取器保留原有 `user` 消息和两种插件来源。此次仅调整类型声明的合并位置，事件标识、必填字段和会话版本均未变。工作依据仍排除两种自动生成的消息。

<a id="verification"></a>
## 验证

对照合并前后两处消息构造代码，并在定向测试中运行 `pnpm exec vitest run packages/experimental/yuanshu-platform-core/tests/flow-guide-runtime.spec.ts packages/experimental/yuanshu-platform-core/tests/daily-owner.spec.ts`。经 JSON 序列化和回放，两种来源、员工归属、流程目标和成功回执均保留，日报只采集员工输入。

<a id="dev-note"></a>
## 开发备注

无。

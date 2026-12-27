---
description: "Records a persistence type transition and its compatibility acknowledgement."
kind: persistence-change
---

# 2026-12-27-yuanshu-message-sources

English | [中文](2026-12-27-yuanshu-message-sources.zh.md)

## Summary

The version 4 inventory now includes the existing `yuanshu-flow-guide` and `yuanshu-delete-review` message sources in spliced inbox, developer and user messages and in title requests.

## Table of Contents

- [Declaration](#declaration)
- [Compatibility](#compatibility)
- [Verification](#verification)
- [Dev Note](#dev-note)

<a id="declaration"></a>
## Declaration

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
## Compatibility

Earlier YuanShu writers already stored these `kind` values and the delete review `form` value `instructions`. Those readers accept the same payloads from current writers. Current readers retain earlier ordinary `user` messages and both plugin sources. Only the declaration target changed. No event tag, required field or Session version changed. Work evidence still excludes both generated sources from employee input.

<a id="verification"></a>
## Verification

Compared the two source constructors across the merge. Ran `pnpm exec vitest run packages/experimental/yuanshu-platform-core/tests/flow-guide-runtime.spec.ts packages/experimental/yuanshu-platform-core/tests/daily-owner.spec.ts` with the focused tests. The JSON round trip preserves both sources, the employee identity, selected flow and receipt. Only the user message contributes to daily evidence.

<a id="dev-note"></a>
## Dev Note

None.

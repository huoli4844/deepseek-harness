---
name: hangyu-anomaly-disposal
description: Hangyu business anomaly disposal: read equipment, work-order, order, scheduling, and quality evidence for the anomaly object, and call hangyu_business_process step by step to write the swimlane-style business disposal flow; pause when human review is required.
---

# Hangyu Business Anomaly Disposal

## When to use

The user message starts with "Hangyu business anomaly disposal" (航宇业务异常处置) and provides the anomaly object, type, additional description, and `flow_id`. Follow this skill; do not create a separate fixed flow.

## Inputs

- `Anomaly object`: equipment, material, order, or work-order id
- `Anomaly type`: downtime, inventory loss, rush order, delay, reassignment, etc.
- `Additional description`: on-site description; not verified fact by itself
- `flow_id`: stable identifier for this disposal; every event must reuse it unchanged

## Required rules

1. Read-only queries only: do not write MES, scheduling, work-order, inventory, quality, or financial data; never claim that reassignment, unfreezing, release, or delivery has been completed.
2. Collect evidence before concluding; distinguish simulated scenarios, copied reference databases, and database records, and never total values from different sources or datasets together.
3. Write "unknown/missing" when records are absent; do not fill in zeros or fabricate equipment, personnel, qualifications, delivery dates, or amounts.
4. Do not substitute a hard-coded flow for this disposal; write every step through `hangyu_business_process` and connect nodes by dependency.
5. When human review is needed, emit a `confirmation` event and pause; continue only after the user confirms, and never assume approval.

## Flow event tool

Call `hangyu_business_process` once after each completed business step:

- `flow_id`: the flow_id from the input; do not rewrite it
- `event`: `start` / `task` / `decision` / `subflow` / `confirmation` / `conclusion` / `route` / `end`
- `node_id`: stable id; reuse it when updating the same node
- `parent_id`: predecessor node; omit for the start node
- `parent_ids`: multiple predecessor nodes for parallel joins, to avoid disconnected output nodes; may be used together with `parent_id`
- `title`: short business action
- `detail`: decision basis, evidence id, or gap
- `thought`: one verifiable sentence summarizing why this handling was chosen; do not write hidden chain-of-thought
- `lane`: business lane, for example "Sensing / Anomaly", "Collection / Evidence", "Equipment / Support", "Order / Delivery", "Scheduling / Capacity", "Decision / Human", "Execution / Conditions", "Quality / Release", or "Conclusion / Route"
- `status`: `done` / `running` / `waiting` / `pending` / `error`
- `requires_confirmation`: set true when human review is needed
- `confirmation_prompt`, `options`: confirmation dialog text and options

## Disposal steps

1. `start`: anomaly triggered; record object, type, time, and source.
2. `task`: collect evidence and link equipment, work orders, orders, scheduling, and maintenance/quality records; state missing items as unknown.
3. Parallel `task` calls: equipment impact, order/work-order impact, scheduling/alternative impact, and quality/safety impact; record actual ids and conclusions in each task.
4. `decision`: determine whether human confirmation is needed, whether alternatives are available, and whether execution conditions are met; write the basis in detail.
5. `confirmation`: when human review is truly needed, use `requires_confirmation=true`, a clear `confirmation_prompt`, and at most 4 options, then pause and wait.
6. After the user confirms, update the confirmation node with the same `flow_id` and `node_id`, then write execution, condition verification, quality/first-article, conclusion, and routing.
7. `conclusion`: state only evidence-backed conclusions; when not closed, write "conditional execution / pending receipt" without exaggeration.
8. `route`: route to a person, equipment/work order, or the next analysis entry; `end`: write closed or pending receipt.

## Evidence queries

Prefer Hangyu read-only APIs and data tables: equipment ledger, downtime/maintenance/operation events, work orders and operations, order lines, scheduling, capability tags, and quality records. Query results must cite business ids, data version/time, and source; when no record exists, state "no records" and do not treat it as zero or recovered.

## Output

Start the business answer with the current node/status, then key evidence, gaps, and routing. The flow canvas is generated from tool events; do not repeat the whole flow chart in the answer.

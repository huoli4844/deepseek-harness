# Swagger 中文标签与枚举补充清单（动态新增表单）

> 生成时间：2026-11-29，依据线上 `https://8-148-158-251.sslip.io/swagger/doc.json` 全量扫描。
> 共 **18 个对象、117 个字段** 缺中文标签。工作台表单标签取值优先级为 `title` → `description` 中文段 → 英文字段名；后台补齐后界面自动显示中文，前端无需改动。

## 改法（二选一，推荐方案 A）

**方案 A（推荐）：给字段加中文 `title`**

```json
"contact_email": { "type": "string", "title": "联系邮箱", "description": "联系邮箱 / Contact email" }
```

**方案 B：把 description 改为真实中文说明**（去掉「字段 xxx / field xxx」模板）

```json
"contact_email": { "type": "string", "description": "联系邮箱 / Contact email" }
```

## 一、缺中文标签的字段清单

### 到货单（`/api/v1/apps/shaoshi/arrivals`，schema：`arrivalPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `arrived_date` | string | 字段 arrived_date |
| `arrived_qty` | number | 字段 arrived_qty |
| `po_id` | integer | 字段 po_id |
| `po_item_id` | integer | 字段 po_item_id |
| `serial_no` | string | 字段 serial_no |

### 对比（`/api/v1/apps/shaoshi/comparisons`，schema：`comparisonPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `comparison_type` | string | 字段 comparison_type |
| `pr_id` | integer | 字段 pr_id |
| `quotation_ids` | array | 字段 quotation_ids |
| `selected_reason` | string | 字段 selected_reason |
| `selected_supplier_id` | integer | 字段 selected_supplier_id |

### 契约（`/api/v1/apps/shaoshi/contracts`，schema：`contractPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `contract_type` | string | 字段 contract_type |
| `counterparty_id` | integer | 字段 counterparty_id |
| `counterparty_name` | string | 字段 counterparty_name |
| `delivery_terms` | string | 字段 delivery_terms |
| `payment_terms` | string | 字段 payment_terms |
| `signed_date` | string | 字段 signed_date |
| `tax_amount` | number | 字段 tax_amount |

### 受控文档（`/api/v1/apps/shaoshi/controlled-documents`，schema：`controlledDocumentPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `doc_type` | string | 字段 doc_type |
| `sha256` | string | 字段 sha256 |
| `source_bucket` | string | 字段 source_bucket |
| `source_etag` | string | 字段 source_etag |

### 客户（`/api/v1/apps/shaoshi/customers`，schema：`customerPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `contact_email` | string | 字段 contact_email |
| `contact_person` | string | 字段 contact_person |
| `contact_phone` | string | 字段 contact_phone |
| `credit_limit` | number | 字段 credit_limit |
| `industry` | string | 字段 industry |
| `short_name` | string | 字段 short_name |

### 巡检计划（`/api/v1/apps/shaoshi/inspection-plans`，schema：`inspectionPlanPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `aql_value` | string | 字段 aql_value |
| `engineering_doc_id` | integer | 字段 engineering_doc_id |
| `inspection_type` | string | 字段 inspection_type |
| `sampling_method` | string | 字段 sampling_method |

### 巡检（`/api/v1/apps/shaoshi/inspections`，schema：`inspectionPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `arrival_id` | integer | 字段 arrival_id |
| `conclusion` | string | 字段 conclusion |
| `defective_qty` | number | 字段 defective_qty |
| `drawing_ref` | string | 字段 drawing_ref |
| `inspected_at` | string | 字段 inspected_at |
| `inspected_qty` | number | 字段 inspected_qty |
| `inspection_plan_id` | integer | 字段 inspection_plan_id |
| `inspection_type` | string | 字段 inspection_type |
| `qualified_qty` | number | 字段 qualified_qty |
| `quality_review` | string | 字段 quality_review |
| `sample_qty` | number | 字段 sample_qty |
| `technical_review` | string | 字段 technical_review |

### 少仕发票转移（`/api/v1/apps/shaoshi/invoice-transfers`，schema：`invoiceTransferPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `invoice_id` | integer | 字段 invoice_id |
| `po_id` | integer | 字段 po_id |
| `transfer_channel` | string | 字段 transfer_channel |

### 发票（`/api/v1/apps/shaoshi/invoices`，schema：`invoicePayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `contract_id` | integer | 字段 contract_id |
| `counterparty_id` | integer | 字段 counterparty_id |
| `invoice_amount` | number | 字段 invoice_amount |
| `invoice_date` | string | 字段 invoice_date |
| `invoice_no` | string | 字段 invoice_no |
| `invoice_type` | string | 字段 invoice_type |
| `items_json` | string | 字段 items_json |
| `paid_amount` | number | 字段 paid_amount |
| `payment_request_id` | integer | 字段 payment_request_id |
| `po_id` | integer | 字段 po_id |
| `tax_amount` | number | 字段 tax_amount |
| `tax_rate` | number | 字段 tax_rate |

### 物料（`/api/v1/apps/shaoshi/materials`，schema：`materialPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `brand` | string | 字段 brand |
| `critical_level` | string | 字段 critical_level |
| `drawing_no` | string | 字段 drawing_no |
| `lead_time_days` | integer | 字段 lead_time_days |
| `price_suggested` | number | 字段 price_suggested |
| `safety_stock` | number | 字段 safety_stock |
| `spec` | string | 字段 spec |

### 不合格品订单（`/api/v1/apps/shaoshi/ncm-orders`，schema：`ncmPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `defect_description` | string | 字段 defect_description |
| `defect_type` | string | 字段 defect_type |
| `defective_qty` | number | 字段 defective_qty |
| `disposition` | string | 字段 disposition |
| `disposition_qty` | number | 字段 disposition_qty |
| `exception_id` | integer | 字段 exception_id |
| `handler_user_id` | integer | 字段 handler_user_id |
| `inspection_id` | integer | 字段 inspection_id |
| `po_id` | integer | 字段 po_id |
| `rework_cost` | number | 字段 rework_cost |
| `scrap_cost` | number | 字段 scrap_cost |
| `seller_chargeback` | number | 字段 seller_chargeback |

### 付款申请（`/api/v1/apps/shaoshi/payment-requests`，schema：`paymentPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `apply_amount` | number | 字段 apply_amount |
| `contract_id` | integer | 字段 contract_id |
| `invoice_amount` | number | 字段 invoice_amount |
| `invoice_no` | string | 字段 invoice_no |
| `paid_amount` | number | 字段 paid_amount |
| `payment_date` | string | 字段 payment_date |
| `payment_stage` | string | 字段 payment_stage |
| `payment_type` | string | 字段 payment_type |
| `po_id` | integer | 字段 po_id |

### 少仕项目（`/api/v1/apps/shaoshi/projects`，schema：`projectPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `budget_amount` | number | 字段 budget_amount |
| `contract_amount` | number | 字段 contract_amount |
| `deputy_user_id` | integer | 字段 deputy_user_id |
| `goals` | string | 字段 goals |
| `manager_user_id` | integer | 字段 manager_user_id |
| `risk_level` | string | 字段 risk_level |
| `stage` | string | 字段 stage |

### 采购订单（`/api/v1/apps/shaoshi/purchase-orders`，schema：`purchaseOrderPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `incoterms` | string | 字段 incoterms |
| `payment_terms` | string | 字段 payment_terms |
| `pr_id` | integer | 字段 pr_id |
| `promised_date` | string | 字段 promised_date |
| `sourcing_method` | string | 字段 sourcing_method |

### 报价单（`/api/v1/apps/shaoshi/quotations`，schema：`quotationPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `lead_time_days` | integer | 字段 lead_time_days |
| `po_item_id` | integer | 字段 po_item_id |
| `pr_item_id` | integer | 字段 pr_item_id |
| `quality_score` | number | 字段 quality_score |
| `quoted_date` | string | 字段 quoted_date |
| `validity_date` | string | 字段 validity_date |

### 领用（`/api/v1/apps/shaoshi/requisitions`，schema：`requisitionPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `budget_available` | number | 字段 budget_available |
| `purpose` | string | 字段 purpose |
| `urgency` | string | 字段 urgency |

### 少仕库存检查（`/api/v1/apps/shaoshi/stock-checks`，schema：`stockCheckPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `check_leader_id` | integer | 字段 check_leader_id |
| `check_type` | string | 字段 check_type |
| `checker_ids` | array | 字段 checker_ids |

### 供应商（`/api/v1/apps/shaoshi/suppliers`，schema：`supplierPayload`）

| 字段 | 类型 | 当前 description |
|---|---|---|
| `admission_status` | string | 字段 admission_status |
| `bank_info` | string | 字段 bank_info |
| `contact_email` | string | 字段 contact_email |
| `contact_person` | string | 字段 contact_person |
| `contact_phone` | string | 字段 contact_phone |
| `payment_terms` | string | 字段 payment_terms |
| `short_name` | string | 字段 short_name |

## 二、状态类字段补充枚举含义

以下字段后台契约只有类型没有取值含义（无 `enum` / `x-enum-labels`），工作台无法渲染下拉框，也无法向员工解释取值含义；按治理规则前端不得猜测补值。请以**数据库字段备注（「值=含义」）**为准补齐：

| 对象 | 字段 | 当前契约 |
|---|---|---|
| 客户 | `status` | 整数或字符串，无 enum |
| 供应商 | `admission_status` | 整数或字符串，无 enum |
| 少仕项目 | `stage`、`risk_level` | 整数或字符串，无 enum |
| 采购订单 | `sourcing_method`、`incoterms` | 整数或字符串，无 enum |
| 契约 | `contract_type` | 整数或字符串，无 enum |
| 付款申请 | `payment_type`、`payment_stage` | 整数或字符串，无 enum |
| 不合格品订单 | `defect_type`、`disposition` | 整数或字符串，无 enum |
| 领用 | `urgency` | 整数或字符串，无 enum |
| 对比 | `comparison_type` | 整数或字符串，无 enum |
| 巡检计划 | `inspection_type`、`sampling_method` | 整数或字符串，无 enum |
| 巡检 | `inspection_type` | 整数或字符串，无 enum |
| 库存检查 | `check_type` | 整数或字符串，无 enum |
| 发票 | `invoice_type` | 整数或字符串，无 enum |
| 发票转移 | `transfer_channel` | 整数或字符串，无 enum |

补充格式示例：

```json
"status": { "type": "integer", "nullable": true, "enum": [1, 0],
  "x-enum-labels": { "1": "启用", "0": "停用" }, "title": "状态" }
```

> 枚举值与含义必须取自数据库字段备注或服务端真实约束，不得新造含义。

## 三、验收标准

1. 清单一中所有字段可通过 `title` 或中文 `description` 解析出中文标签；
2. 清单二中所有字段在 swagger 中带 `enum` + `x-enum-labels`（值与含义来自数据库备注）；
3. 工作台对话「新建客户」等表单全部字段显示中文，枚举字段为下拉框。

# 工作台动态表单 Swagger 改造需求

> 目标：让对话式新增（元枢工作台）能从线上 Swagger 目录自动生成复核表单。当前 7 个创建接口全部卡在「documented」状态（能查到接口，开不出表单），缺两样东西：**权限注解**和**可验证的成功回执**。
>
> 本文档依据工作台解析代码的精确判定规则编写，照此改造即可生效，无需工作台侧配合改动。

## 一、现状结论（2026-11-29 实测 `https://8-148-158-251.sslip.io/swagger/doc.json`）

| 接口 | 请求字段 | 必填标记 | 权限注解 | 成功回执 |
|---|---|---|---|---|
| POST `/api/v1/apps/shaoshi/customers` | ✅ 13 字段全部类型化 | ❌ `required: []` | ❌ 缺 | ❌ `RuntimeRouteResponse` 空壳 |
| POST `/api/v1/apps/shaoshi/projects` | ✅ 类型化 | ❌ 空 | ❌ 缺 | ❌ 同上 |
| POST `/api/v1/apps/shaoshi/suppliers` | ✅ 类型化 | ❌ 空 | ❌ 缺 | ❌ 同上 |
| POST `/api/v1/apps/shaoshi/materials` | ✅ 类型化 | ❌ 空 | ❌ 缺 | ❌ 同上 |
| POST `/api/v1/apps/shaoshi/purchase-orders` | ⚠️ `items` 字段是嵌套数组（工作台暂不支持，需保留但标注） | ❌ 空 | ❌ 缺 | ❌ 同上 |
| POST `/api/v1/apps/shaoshi/invoices` | ✅ 类型化 | ❌ 空 | ❌ 缺 | ❌ 同上 |
| POST `/api/v1/apps/shaoshi/payment-requests` | ✅ 类型化 | ❌ 空 | ❌ 缺 | ❌ 同上 |

全库 `x-yuanshu-workbench-create` 声明 0 条、`x-yuanshu-workbench-permission` 注解 0 条；所有响应均为通用 `RuntimeRouteResponse`（`code` / `message` / `data: {}`），无法程序化确认新建成功与新生成记录的 id。

## 二、接入判定规则（工作台按此自动识别，满足即变 form_ready）

对每个 `POST` 操作，工作台按以下条件判定（全部满足才生成表单）：

1. **路径**匹配：`/api/v1/apps/shaoshi/...` 或 `/api/v1/apps/deepseek-harness/...`（现有接口已满足）。
2. **标题**：`summary` 第一段（` / ` 前的部分）匹配 `^(创建|新增|新建|添加)`（现有「创建客户」等已满足）。
3. **权限注解**（❌ 当前缺失）：operation 上声明 `x-yuanshu-workbench-permission`。
4. **成功回执**（❌ 当前缺失）：`200` 或 `201` 响应的 JSON schema（或其 `data` 属性）中声明了 `id` 字段（`integer` 或 `string` 类型），且 `id` 在该层 `required` 数组里。
5. **请求体字段**全部可渲染（见第三节；现有 customers/projects/suppliers/materials/invoices/payment-requests 已满足）。
6. **operationId** 匹配 `^[\w.-]{1,160}$` 且全库唯一（现有已满足）。

## 三、需要后台做的三类改造

### 3.1 权限注解（每个接口一行扩展）

在 operation 层级添加：

```json
"x-yuanshu-workbench-permission": "customer:create"
```

- 值为权限名称字符串，允许字符：字母、数字、`_`、`.`、`:`、`-`，长度 1–256。
- **命名建议**：`<资源>:<动作>`，如 `customer:create`、`purchase-order:create`，与后台权限体系的既有命名对齐。
- 作用：工作台据此在**打开表单前**核对员工有效权限（无权不弹窗、不准备资料）；后台保存时的逐次鉴权保持不变，该注解只是目录声明，不改变任何安全行为。

### 3.2 成功回执类型化（每个接口一份响应 schema）

把 200/201 响应从通用 `RuntimeRouteResponse` 改为按操作的类型化 schema，`data` 中必须包含 `id`。以客户为例：

```json
"responses": {
  "200": {
    "description": "成功响应 / Successful response",
    "content": {
      "application/json": {
        "schema": { "$ref": "#/components/schemas/customerCreateResponse" }
      }
    }
  }
}
```

```json
"customerCreateResponse": {
  "type": "object",
  "properties": {
    "code": { "type": "integer" },
    "message": { "type": "string" },
    "data": {
      "type": "object",
      "properties": { "id": { "type": "integer", "description": "新建客户 id" } },
      "required": ["id"]
    }
  },
  "required": ["code", "message", "data"]
}
```

要点：`id` 所在层必须有 `required: ["id"]`；`data` 不要再用空对象 `{"type": "object"}` 或 `"data": {"type": "string"}` 这类兜底写法。若响应结构确实是通用信封，也可以只在 `data` 上做逐操作类型化。

### 3.3 补齐请求体的 required 数组与枚举标签

- **required**：把后台实际强制必填的字段（数据库 NOT NULL + 业务必填）写入请求体 schema 的 `required` 数组。当前 7 个接口全是 `required: []`，表单将把所有字段当可选渲染。
- **枚举标签**：凡是取值固定的字段（状态、类型等），在字段 schema 上声明：

```json
"status": {
  "type": "integer",
  "enum": [1, 2, 3],
  "x-enum-labels": { "1": "草稿", "2": "已提交", "3": "已作废" },
  "description": "状态"
}
```

- 枚举值类型必须与字段类型一致；每个枚举值都必须有中文标签；值唯一、数量 1–100。
- 可选辅助：`maxLength`（1–8000）、`format: "date"`（仅 string）、`nullable: true`。

### 3.4 可选：显式声明方式（替代 3.1 + 标题识别）

如果某个接口不想依赖「创建 X」标题匹配，可以直接在 operation 上写完整声明，一步到位：

```json
"x-yuanshu-workbench-create": {
  "version": 1,
  "title": "客户",
  "aliases": ["客户", "customer", "md_customers"],
  "permission": "customer:create",
  "receipt_field": "id"
}
```

- `version` 固定为 `1`；`title` ≤128 字；`aliases` ≤32 个、每个非空 ≤128 字（工作台按别名匹配「新建客户」这类口语）；`receipt_field` 填回执里新建记录 id 的字段名。
- 用了显式声明就不再要求 summary 匹配「创建 X」，但权限与回执仍按上面规则生效。

## 四、请求体字段约束清单（生成表单的硬性条件，现有字段大多已满足）

- 请求体：`requestBody.content."application/json".schema` 为**单键 `$ref`** 指向 `components/schemas` 下的定义（`$ref` 同层不能混其他键），或直接内联对象 schema；operation 不能同时携带 `requestBody` 和非空 `parameters`。
- schema 顶层键仅允许：`type`、`title`、`description`、`properties`、`required`、`additionalProperties`；`type` 必须为 `object`；字段数 1–100。
- **字段命名**：`^[a-zA-Z][a-zA-Z0-9_]{0,79}$`（字母开头，字母/数字/下划线，≤80），现有 camelCase 命名均满足。
- 字段 schema 键仅允许：`type`、`title`、`description`、`enum`、`format`、`nullable`、`maxLength`、`default`、`example`、`examples`、`x-enum-labels`；出现其他键（如 `allOf`、`items`、`$ref` 嵌套）该字段按「不支持」降级。
- 字段类型仅支持 `string` / `integer` / `number` / `boolean`；`format` 仅支持 string 的 `date`。
- **必填字段如果不支持渲染 → 整个表单拒绝生成**（宁缺毋滥）；可选字段不支持则保留展示、标注不可提交。`purchase-orders` 的 `items`（嵌套数组）属于后者，保持现状即可，但**不要把它设为 required**，否则整个采购订单表单无法生成。

## 五、发布与验证

1. 注解需要最终出现在工作台实际拉取的 `https://8-148-158-251.sslip.io/swagger/doc.json` 中。该文档由 `server/tools/api-inventory` 生成（来源：server internal Go 注释 + 路由推导兜底）——**请确认生成链路会透传 `x-yuanshu-workbench-*` 扩展与类型化响应**；若聚合时会覆盖响应 schema，需要保留逐操作定义而不是折叠成通用 `RuntimeRouteResponse`。
2. 发布后验证（任一即可）：
   - `curl -s https://8-148-158-251.sslip.io/swagger/doc.json | grep -c "x-yuanshu-workbench"` 应 ≥ 7；
   - 检查 `paths["/api/v1/apps/shaoshi/customers"].post` 下含 `x-yuanshu-workbench-permission`，且 200 响应 schema 的 `data.required` 含 `"id"`。
3. 工作台目录有 5 分钟缓存，发布后最多 5 分钟自动生效；在工作台对话里说「新建客户」，应返回 `state: form_ready` 并弹出 A2UI 复核表单。

## 六、逐接口任务清单

对以下 7 个接口逐一执行 3.1 + 3.2 + 3.3（3.4 可替代 3.1）：

- [ ] `POST /api/v1/apps/shaoshi/customers`（创建客户）
- [ ] `POST /api/v1/apps/shaoshi/projects`（创建少仕项目）
- [ ] `POST /api/v1/apps/shaoshi/suppliers`（创建供应商）
- [ ] `POST /api/v1/apps/shaoshi/materials`（创建物料）
- [ ] `POST /api/v1/apps/shaoshi/purchase-orders`（创建采购订单；注意 `items` 保持可选）
- [ ] `POST /api/v1/apps/shaoshi/invoices`（创建发票）
- [ ] `POST /api/v1/apps/shaoshi/payment-requests`（创建付款申请）

建议按「客户」先做一个打通端到端，确认工作台侧能弹出表单并保存成功，再批量铺开。

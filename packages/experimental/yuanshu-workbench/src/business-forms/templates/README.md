---
description: "YuanShu A2UI fixed modal templates: shared conventions, visual style contract, and cloud-catalog auto onboarding for the generic confirm and content-edit dialogs."
kind: "package-reference"
---

# A2UI Fixed Modal Templates

English | [中文](README.zh.md)

This directory is the development template source for YuanShu modals. The [generic confirm](confirm.v1.json) template confirms a single action, and the [content edit](edit.v1.json) template creates, edits, and prefills drafts. The JSON describes the fixed layout and the slots a business may fill, for plugins to bind at development time. For how the existing daily report generates A2UI v0.8 messages, see [a2ui.ts](../a2ui.ts).

| Item | Shared convention |
|---|---|
| Appearance | Reuse the business-form modal and platform components. Inside the workbench use the current theme and text size; the native conversation uses the Host theme and font size. Titles, fields, input controls, and buttons use the platform fonts. Width is set by the template and bounded by the viewport. Title and footer are fixed; long bodies scroll independently. Multi-column forms collapse to one column in narrow windows. |
| Content | Titles and buttons bind to local copy keys. Edit-field order, types, required flags, and validation are declared by the cloud contract or a compatible plugin, and the same business uses one declaration on every client. The model may only fill approved data fields. |
| Interaction | Action buttons follow the template order left to right. Cancel writes nothing; save-draft and formal submission each bind their own registered action. During a request, duplicate operations are blocked; on failure the inputs are kept and an error is shown. |
| Keyboard | On open, focus moves into the modal; confirm dialogs focus Cancel by default and edit dialogs focus the first editable field. Tab cycles inside the window, Esc is treated as Cancel, and focus returns to the trigger on close. |
| Integration | The Host binds the template version, field allowlist, copy, and actions from the cloud contract or a compatible plugin definition, and maps allowed content into the A2UI messages the Host supports. The Host owns the title, close, and focus. Sending the template JSON directly as a message and executing actions or styles passed in by the model are forbidden. |
| Special modals | When neither template can describe a business interaction, add a named template in this directory, state its applicable scenario, and link it from this page. Add a new version when changing an existing field order or action semantic; callers opt in explicitly. |

For acceptance, compare field order, button order, narrow-window scrolling, cancel, and write receipts with the same business input on macOS and Windows.

A `?` at the end of a field or action name marks an optional slot. `dialogGutter` takes the workbench's modal gutter token. The confirm template's `confirm` must bind the specific verb and target of the current operation.

## Visual style contract

Every interface generated from A2UI, a cloud contract, or field definitions must reuse the workbench's existing shell and controls. Styling is the renderer's responsibility; messages and field definitions must not carry colors, spacing, inline styles, or arbitrary class names.

| Dimension | Shared value |
|---|---|
| Theme | The workbench subtree overrides DSH tokens with `.theme` (dark) and `.theme.light`; modals mount on body and must inherit the workbench font size and text color through `BusinessFormModal` |
| Font | `--dsw-font-family`; body `--dsh-content-font-size` (13px), line height 1.6, headings 600; font sizes scale with `--work-font-scale` (small 0.92, standard 1, large 1.08) |
| Color | Text `--dsw-alias-label-primary/secondary`; control background `--dsw-alias-bg-layer-1`; borders `--work-line` or `--dsw-alias-border-l4`; focus `--dsw-alias-state-business-primary`; hardcoded color values are forbidden |
| Spacing | Form areas `--dsw-business-form-space-1/2/3` (4/8/12px); field grid gap 10px 12px |
| Radius | Controls `--dsw-radius-sm`; text areas and cards `--dsw-radius-md` |
| Controls | Strings/numbers use `Input`; multi-line uses `textarea` (at least 3 rows, vertically resizable); dates use `type=date`; enums use `select`; booleans use `checkbox`; unsupported fields show only a muted note and render no input |
| Layout | Title and footer fixed, body scrolls independently; fields default to two columns and collapse to one column at viewport ≤520px; fields spanning columns take the full row |
| States | Errors use `role=alert` with the error color; success notices close after 2 seconds; actions are disabled while submitting; fields unsupported by the contract use a `--work-muted` note |

The only entry for generated interfaces is `BusinessFormModal` (shell, title, close, focus, width) + `DynamicRecordFields` (field grid and controls) + the platform `Button` (footer). `DynamicRecordDialog` is the reference implementation. Fixed flows (such as reviewing project weekly reports one by one) may customize the body layout inside the same shell, but control styles must come from `business-forms.module.css` or the corresponding shared module. New renderers must reuse these shells and styles: never emit class-less `input/textarea/select`, never inline `style`, and never put styles into A2UI messages or field definitions.

## Auto-onboarding new businesses from the cloud catalog

After the cloud publishes a new create API that follows the conventions below, the workbench recognizes it on the next query after login refresh or once the five-minute catalog cache expires. The business uses the generic edit template, and the client registers no business name. The conversation's create action, aliases, fields, permissions, and receipts are all supplied by the cloud catalog.

| Published content | What the workbench reads |
|---|---|
| Action | Declare a unique `operationId` on the business application's static-path `POST`, plus an `x-yuanshu-workbench-create` object containing `version: 1`, the business name `title`, the business aliases or verified table name `aliases`, the employee permission code `permission`, and `receipt_field` naming the success-receipt identifier field. The permission code must actually appear in the employee's effective permission API. |
| Request | Declare the JSON object's fields with `properties`; local object Schema references are allowed. When `required` is declared, validate before submission. When it is not declared, the backend validates, and an explicit rejection re-prompts in the original modal and keeps the edited values. The current template reads plain strings, dates, integers, numbers, and enums with formal labels. Field display names prefer `title`, then the first paragraph of `description`, then the field name. Enums declare original values with `enum` and provide the original-value-to-display-name mapping with `x-enum-labels`. |
| Receipt | On successful creation, return JSON with 2xx. The identifier field sits inside the `data` object or at the response root, as a non-empty string or positive integer. With a `code` wrapper, the success business codes are 0, 200, or 201. |
| Permission and submission | The Host checks the current account, tenant, and action permissions before opening the form. On manual save it re-checks the action and permissions and converts values to the backend's required types per the field definitions. The backend must complete authentication for that tenant and employee identity. |

The current generic entry covers single-record creation across API modules and binds explicitly declared scalar path parameters through `path_params`; the review title displays the bound scope. Optional query parameters are omitted, required query parameters remain unsupported. Nested fields, attachments, cross-checking for duplicates, and special receipts keep their dedicated flows until supported. When the contract is missing, a field definition is unsupported, or permissions cannot be verified, the workbench does not open the generic submission for that action.

## Conversation edit and delete

`business_open_record_change` opens the fixed edit or confirm template. The current generic path supports one record identified by a string or integer `id` across API modules, including explicitly declared parent path parameters. Its `PUT`, `PATCH`, or `DELETE` operation must use `/{id}`, declare a permission and `x-a2ui` as `form/update` or `confirm/delete`. The same resource needs a permission-declared paginated `GET` list returning `items` or `list`. Pass verified parent values through `path_params`. Both the review and final record lookup use the bound parent path. Edit request fields must fit the supported template. Scalar local references and non-conflicting object `allOf` are normalized; unsupported constraints and multi-branch schemas remain explicit limitations. An operation that fails these checks is not enabled for generic writes.

The Host checks read and write permissions and locates the unique record before opening the UI. The edit dialog compares original and proposed values; the delete dialog shows the exact target. Only a click on the dialog's confirmation button calls the protected same-origin human route, which rechecks permissions, the operation contract, and the record before writing. Cancel does not write. Definite rejection retains the dialog; an uncertain outcome freezes repeat submission. The conversation tool cannot execute the write. Without an atomic version condition, the record comparison cannot eliminate the race between its final read and the write.

Business APIs for query, export, edit, delete, approval, and more may publish `x-yuanshu-workbench-permission` on their method and path, valued with the effective permission code used in the current employee's profile. The Host marks the authorization result in the capability query; execution still goes through the corresponding business tool, and the server validates by tenant and data scope. The menu permission catalog is used to check codes and cannot replace the employee's authorization result.

A fixed-path create API can also use the existing operation permission declaration and an OpenAPI success response. Bind an effective permission code with `x-yuanshu-workbench-permission` and declare a required string or integer `id` in the success response's root object or `data` object. With both conditions met, the generic form can be used directly.

In desktop source mode, `DSH_YUANSHU_FORM_PREVIEW=1 ./start-desktop.sh` enables the integration preview. The session still must be bound to an enterprise account. The mode reads Swagger only and generates forms for static create APIs with explicit fields that the templates support. The simulated save only validates fields in Host memory and confirms completion; it sends no business write request and produces no real receipt. Exiting and starting normally restores the formal mode.

## Project document workflow

The [project document template](project-document.v1.json) defines the selector/editor layout and human actions. The selector and editor use restricted A2UI surfaces declared in [project-document.ts](../project-document.ts). Their named renderer reuses BusinessFormModal and platform controls, adding a document preview and native save gesture. Template fields originate from DOCX placeholders rather than database columns. Generation and upload require separate human actions; source-version checks, local caching, partial upload receipts, and uncertain outcomes are owned by [the project document module](../../plugins/yuanshu-project-document/README.md).

## Batch import

The [batch import template](batch-import.v1.json) declares the restricted `ImportTable` component: target-field headers, source-column selectors, paginated copy previews, per-row copy edits, progress, and one human confirmation per run. The [surface definition](../batch-import.ts) is verified before rendering with the existing platform modal and archive table. The model cannot submit rows. The [owning module](../../plugins/yuanshu-batch-import/README.md) documents read-only source protection, permissions, sequential backend writes, partial success, cancellation and recovery.

The [batch delete template](batch-delete.v1.json) presents the verified results of a same-resource query. All eligible records start selected. Employees can deselect any or all of them. For project previews, employees can export the reviewed rows and use an edited Excel file to replace their selection by project code. An invalid file clears the selection. Human confirmation dispatches the selected record drafts sequentially and stops at the first failure.

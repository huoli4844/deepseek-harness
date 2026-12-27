---
description: "Send a report with screenshots, videos or log files to YuanShu using the current employee and tenant."
kind: "package-bundle"
---

# YuanShu issue reports

English | [中文](README.zh.md)

## Summary

Employees can open the floating feedback button on content or conversation pages and attach or paste screenshots, videos or log files. The Logs section in Settings can also attach a selected log file to a report. The draggable dialog records the page where it opened. The desktop distribution enables feedback by default. Disabling the workbench leaves feedback available.

## Table of Contents

- [Service and authorization](#service-and-authorization)
- [Verification](#verification)
- [Model Experience](#model-experience)
- [Known Limitations and Deferred Work](#known-limitations-and-deferred-work)

## Service and authorization

<a id="service-and-authorization"></a>

The Host uses the YuanShu cloud service unless `apiUrl` is configured. It forwards same-origin `POST /yuanshu-feedback` and `POST /yuanshu-feedback/upload` requests to `POST /api/v1/ai/feedback` and `POST /api/v1/ai/feedback/upload` respectively. The backend `issue_type` value `dsh_workbench` does not require a workbench plugin.

The Harness session and the backend check the current employee and tenant. The plugin does not connect to a database or extend permissions. It uploads up to ten image, video or log file attachments of at most 50 MB each before submitting the report. Success clears the form. Failure preserves the draft and attachments for retry. Disabling feedback removes the button, dialog and Host routes.

## Verification

<a id="verification"></a>

With the workbench disabled, open feedback from a content page or conversation and paste a screenshot. Verify that an expired session, upload failure or backend rejection leaves the form intact with an error. Disable the plugin and check that the button and routes disappear.

<a id="model-experience"></a>
## Model Experience

### Reports

#### What the model sees

The `shell.overlay` entry adds no model tools, prompts or messages.

#### Token effect

The backend receives reports and attachments directly. They add no model tokens.

#### KV Cache effect

Submitting a report leaves the conversation prefix unchanged.

## Known Limitations and Deferred Work

<a id="known-limitations-and-deferred-work"></a>

- A YuanShu login is required. A model account alone cannot submit enterprise reports. The backend owns report history and progress. Closing the dialog ends editing. Wait for the receipt before closing it. Retrying after a successful upload but failed report can create another attachment record.

### Dev Note

None.

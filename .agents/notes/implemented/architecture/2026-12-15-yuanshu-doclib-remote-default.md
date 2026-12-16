# Agent Note: YuanShu Document Library remote default

Status: implemented

English | [中文](2026-12-15-yuanshu-doclib-remote-default.zh.md)

## Problem

The document-library bundle defaulted to a local API address while the base workbench already configured the YuanShu remote API. New checkouts therefore needed machine-local configuration before drive and knowledge-base requests could reach the service.

## Decision

The base `yuanshu-doclib` bundle and plugin schema default `apiUrl` to `https://8-148-158-251.sslip.io`. `YUANSHU_REMOTE_API_URL` remains an explicit deployment override. The Host forwards the signed-in employee token and active tenant with remote requests.

When the plugin is enabled and an employee is signed in, workspace files are uploaded to that service's personal drive. Disabling `yuanshu-doclib` stops workspace synchronization and drive access. Files already uploaded remain on the remote service.

## Alternatives considered

**Keep the local API default and require each checkout to configure it.** This leaves new base-branch checkouts unable to reach the workbench's configured YuanShu service and recreates the machine-specific setup problem.

## Consequences

New base-branch checkouts can use remote drive and knowledge-base APIs without a local endpoint file. The same default also makes the documented workspace synchronization destination explicit. Deployments that use another API host must set `YUANSHU_REMOTE_API_URL` or override the plugin configuration.

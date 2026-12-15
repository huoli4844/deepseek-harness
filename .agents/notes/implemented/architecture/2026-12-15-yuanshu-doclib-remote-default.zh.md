# Agent Note: YuanShu Document Library remote default

Status: implemented

English | [中文](2026-12-15-yuanshu-doclib-remote-default.md)

## Problem

资料库 bundle 默认使用本地 API 地址，而基础工作台已配置元枢远端 API。新 checkout 因而需要先写入机器本地配置，网盘和知识库请求才能访问服务。

## Decision

基础分支的 `yuanshu-doclib` bundle 与插件 schema 均将 `apiUrl` 默认值设为 `https://8-148-158-251.sslip.io`。`YUANSHU_REMOTE_API_URL` 继续作为明确的部署覆盖项。宿主发起远端请求时会携带已登录员工令牌和当前租户。

启用插件且员工已登录时，工作区文件会上传到该服务的个人网盘。停用 `yuanshu-doclib` 会停止工作区同步和网盘访问。已上传的文件仍保留在远端服务。

## Alternatives considered

**保留本地 API 默认值，并要求每个 checkout 单独配置。** 这样新基础分支 checkout 仍无法访问工作台已配置的元枢服务，也会延续机器本地配置带来的问题。

## Consequences

新的基础分支 checkout 无需本地地址文件即可使用远端网盘和知识库 API。相同默认值也明确了工作区同步的目标服务。使用其他 API 主机的部署需要设置 `YUANSHU_REMOTE_API_URL` 或覆盖插件配置。

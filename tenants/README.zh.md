# 租户插件目录

[English](README.md) | 中文

租户专属插件不在基础启动清单里，也不是元枢后台返回的。哪些租户有哪些插件，由开发人员在仓库和安装包内手动维护：登录后 `@deepseek-ai/dsh-yuanshu-tenant-runtime` 按登录令牌里的租户标识读取本目录下的 `<租户标识>/`，找不到时不挂载任何租户插件。

## 目录约定

- 目录名是租户标识，取该租户的 `tenantCode` 或 `tenantId`，满足 `^[A-Za-z0-9_-]{1,64}$`，并与登录令牌返回的值一致。
- 每个租户目录固定包含 `tenant.json` 与 `cordis.patch.yml` 两个文件。
- 基础分支不放任何租户目录；租户分支只提交自己租户的目录。
- 技能与智能体由基础包 `yuanshu-platform-core` 维护，不放入租户目录。

## 示例

`tenants/hangyu/tenant.json`：

```json
{
  "id": "hangyu",
  "name": "航宇智造",
  "entries": ["yuanshu-hangyu"]
}
```

`tenants/hangyu/cordis.patch.yml`：

```yaml
- insert:
    - id: yuanshu-hangyu
      name: '@deepseek-ai/dsh-yuanshu-hangyu'
```

`id` 必须等于目录名；`entries` 可省略，省略时启用补丁里的全部 `insert` 条目。补丁只允许 `insert` 条目，或按 `id` 覆盖已有条目的 `disabled`、`config`；不要写 `!!js` 表达式。

## 本地开发

1. 在 `tenants/<租户标识>/` 建立上面两个文件，租户插件包本体放在 `packages/experimental/` 并随安装包构建。
2. 在固定配置 `config/yuanshu.json` 中把 `runtime.tenantsDir` 设为 `tenants`（相对路径基于配置文件根目录解析）或绝对路径；打包安装时指向安装包内的 `tenants/`。
3. 登录该租户后，工作台客户端调用 `/yuanshu-tenant/activate`；宿主找不到目录时会在日志给出缺少的路径，可用 `GET /yuanshu-tenant/state` 查看当前挂载的租户。
4. 登出或切换租户会释放已挂载条目；不要修改 `YUANSHU_DESKTOP_BUNDLES`、`apps/cli/src/bin.ts` 的 `launchBundles` 或 `start-desktop.sh` 的租户插件清单。

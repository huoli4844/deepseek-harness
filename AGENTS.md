# AGENTS.md

**工作区强制编码规则（优先于下列通用约定）：写/改任何代码前先读 [`../CODING_RULES.md`](../CODING_RULES.md)** —— 分层边界、文件行数上限与冻结清单、中文注释规则、数据占位符规则、质量门禁命令、环境踩坑。下文与 `docs/architecture.md` 讲的是框架机制，不替代编码约束。换模型同样适用。

DeepSeek Harness is an all-plugin Cordis agent harness. Read [docs/architecture.md](docs/architecture.md) before changing `packages/`; follow [docs/AGENTS.md](docs/AGENTS.md) for documentation.

## Coding standards

**Read and follow [DSH Core Guidelines](docs/core-guidelines/README.md) when writing code.**

Read [docs/defensive-patterns/README.md](docs/defensive-patterns/README.md) before changing a package surface, remote service, client component or state, conversation or Session behavior, or lifecycle, concurrency, subprocess, and teardown code.

## Pre-stable APIs and released Session data

Public APIs are pre-stable; update every consumer. Follow [version/status](docs/session-format-status.md) and [type acknowledgements](docs/cookbook/reviewing-persistence-type-changes.md). [Adjacent migration](.agents/notes/implemented/architecture/2026-08-31-released-session-format-migrations.md) may add a version-named successor but never move, overwrite, or delete committed generations; predecessors imply neither fallback nor downgrade support. SQLite uses monotonic `SCHEMA_VERSION`.

Acknowledge [declared persistence-type changes](docs/cookbook/reviewing-persistence-type-changes.md).

Record each externally perceptible breaking change immediately in an [upgrade guide](.agents/skills/dsh-create-upgrade-guide/SKILL.md).

**Application launch.** Only `dsh` profiles launch supported Node apps; package bins, demos, and public SDK argv escapes are forbidden ([rule](docs/architecture.md#application-launch)).

## Repository layout

```
vendor/      Vendored Cordis (vendor/README.md)
packages/    @deepseek-ai/dsh-<pkg> workspaces at packages/<group>/<pkg>/
  core/                 agent/session API
  api/                  remote BFF
  typert/               type graphs
  llm/                  model providers
  shell/                command execution
  subprocess/           child-process management
  ssh/                  SSH execution providers
  terminal/             persistent terminals
  ptc-runtime/          PTC execution
  sandbox/              process confinement
  deliverables/         turn deliverables
  fs/                   filesystem access
  lsp/                  language servers
  skill/                skill loading
  web/                  search/fetch tools
  computer-use/         computer interaction
  browser-use/          browser interaction
  compaction/           context compaction
  context/              request context
  subagent/             delegated agents
  team/                 shared task coordination
  jobs/                 background jobs
  bundle/               profile bundles
  workflow/             workflow execution
  todo/                 todo_write tool
  plan/                 logged planning
  goal/                 session goals
  schedule/             scheduled follow-ups
  preset/               agent composition
  guard/                loop/tool guards
  extensions/           runtime self-modification
  session/              durable sessions
  session-query/        browsing/search/export
  attachment/           binary attachments
  spill/                output spill
  storage/              non-session storage
  workspace/            workspace entities
  feedback/             human feedback
  identity/             anonymous identity
  settings/             user settings
  credentials/          credentials/authorization
  account/              DeepSeek
  acp/                  automation-only ACP
  interaction/          human interaction
  boot/                 application boot
  sdk/                  JSON-RPC SDK
  host/                 GUI host
  client/               GUI client
  mcp/                  external tools
  experimental/         evaluated capabilities without a product-support commitment
  test-support/         test infrastructure
  util/                 zero-dependency utilities
python/      Python SDK/runtime (python/README.md)
native/      @deepseek-ai/node-addon-system source (native/README.md)
benchmarks/  performance gates
.agents/     Agent workflows/notes
docs/        Documentation (docs/AGENTS.md)
scripts/     gates and generators
website/     VitePress documentation projection
```

Package groups: [packages/README.md](packages/README.md). [Experimental status](packages/experimental/README.md#status) differs from optional delivery; other packages need product use or an explicit [classification](scripts/product-package-policy.ts).

## Commands

```sh
pnpm install            # node ^24.22.3 || >=26.13.1
pnpm run clean           # remove build outputs and safe residue from deleted packages
pnpm run test           # unit tests
pnpm run test:coverage  # CI coverage gate: per-file 100% on packages/*/*/src
pnpm run test:e2e       # real-API tests; self-skip without DEEPSEEK_API_KEY
pnpm run test:expected  # owner-local process expectations
pnpm run test:snapshot  # keyless recorded-session replay through shipped profiles; filter: -t <name>
pnpm run test:snapshot:record  # re-record expected outputs (needs key)
pnpm run typecheck
pnpm run lint
pnpm run duplication    # cross-file TypeScript clone detection
pnpm run build          # build:artifacts + build:check, concurrently
pnpm run build:artifacts # artifacts: tsc emits lib/types, tsdown bundles runtime, Web
pnpm run build:check    # typecheck aggregate tests/scripts against current build:artifacts output
pnpm run hygiene        # publint + workspace/package/dependency checks + NodeNext consumer check
pnpm run check:windows-wine  # ONLY when diagnosing a known Windows failure (needs wine); CI owns this signal
pnpm run doc-sync       # documentation gates (scripts/run-gates.ts)
pnpm run test:docs      # quick documentation checks (no build; doc-quick aggregate)
pnpm run website:build  # VitePress build (doubles as dead-link check)
pnpm dsh --profile headless "task"  # run one task from source (needs DEEPSEEK_API_KEY)
pnpm run demo:ptc -- "task"  # headless PTC mode run (needs key)
pnpm run dev:web | dev:desktop  # build:artifacts, then launch; Web also rebuilds client bundles on edits. start:web | start:desktop skip the build
make web|dev-web|desktop|dev-desktop|build  # the same commands; ARGS='--no-open' forwards options
```

### Host sandbox failures

If a required `gh`, `pnpm`, build, test, or generator command fails because the sandbox blocks credentials, network, IPC, watching, or nested `sandbox-exec`, retry unchanged with the narrowest host escalation. Require sandbox evidence; never bypass test failures or the product sandbox.

### Run relevant checks locally

Before pushing, follow [dsh-pre-push-checks](.agents/skills/dsh-pre-push-checks/SKILL.md); report only commands run. After `gh stack sync`, validate immediately; do not merge before checks pass.

- Match evidence to the surface: focused behavior tests, model/user-output snapshots, `doc-sync` for docs, built smokes for published paths, and real-API e2e for providers.
- Never default to the full suite or repeat a passing check for commit or push. CI owns exhaustive coverage and the platform matrix; rehearse all locally only by explicit request, for CI diagnosis, or for an irreducibly repository-wide change.
- `test:coverage`, not `test`, is the CI coverage gate ([why](docs/testing.md)).
- Develop with `build:artifacts`; before claiming completion, run `build:check` after the latest `build:artifacts`, or `build` ([layout](docs/development.md#typescript-project-layout)).
- **Web browser automation and GIF recording:** launch with `pnpm dsh web --patch apps/web/tests/pin-browse-picker.overlay.yml` to use the [in-page directory picker](apps/web/tests/pin-browse-picker.overlay.yml); omit this override only when testing native picker behavior explicitly.

## Secrets / .env

Windows packaging/signing: [required reading](apps/desktop/windows-signing/README.md).

Real-API tests/demos read `DEEPSEEK_API_KEY`, optional `DEEPSEEK_BASE_URL`, and root `.env`. cordis.yml allows `!!js` (never `!js`) under plugin `config` and entry `disabled`; other metadata stays literal, so conditional composition also uses overlays ([primer](docs/cordis-primer.md#loader-configuration)). Never commit credentials. CI e2e skips without a key; [testing.md](docs/testing.md) owns key policy.

## Conventions

- Packages use `@deepseek-ai/dsh-<name>`; vendor is [rescoped](docs/rescope.md) and published. Harness packages declare `@deepseek-ai/cordis` in `peerDependencies`/`devDependencies`. Workspace dependency sections use DSH `workspace:*`, vendor/native `workspace:~` ([rules](.agents/notes/implemented/process/2026-08-10-npm-release-sequences.md)).
- ESM everywhere (`"type": "module"`). Use package names across packages and `.ts` in local relative imports. Config subprocesses run built `lib/` under plain Node; source regressions use their declared launcher ([testing policy](docs/testing.md#test-subprocess-launch-modes)). The `dsh` CLI source launch runs through tsx's ESM-only hook (`node --import tsx/esm`); modules it reaches must stay ESM (no CJS-only exports) ([source-launch contract](.agents/notes/implemented/architecture/2026-07-29-dsh-source-launch-tsx-esm.md)). Raw/Web `cordis.yml` bare plugins must appear in their resolver manifest's `dependencies`; `verify-cordis-config` enforces it.
- **Registrations are effects**: every contribution goes through `ctx.effect()` / `ctx.on()`; a registry's `register()` returns the disposer, directly or through its documented registration handle.
- **Typed events use declaration merging** and merge-extensible maps. Event JSDoc needs `@mode` and payload `@param`. Public service methods document parameters and non-void returns. `SessionEventMap` members are required-on-read unless the envelope carries `ignorable: true`. Bump `SESSION_FORMAT_VERSION` only when existing discriminators cannot prevent unsafe interpretation; same-version changes require safe reader behavior ([review](.agents/notes/implemented/process/2026-10-08-session-reader-compatibility-review.md)).
- **Switch on discriminant tags.** Closed unions end in `assertNever`; merge-extensible unions fall through a documented default.
- **Waterfall listeners MUST call `next()`** to delegate; returning without it short-circuits the chain ([semantics](docs/cordis-primer.md#cordis-waterfall-semantics)).
- **Model-visible ⟺ logged**: anything that reaches a model request must be reconstructable from the session log; a new model-visible input requires a session event.
- **Session projections:** follow [dsh-session-projection](.agents/skills/dsh-session-projection/SKILL.md) when creating, extending, or reviewing one, or migrating a fold helper to one.
- **Plugins, not loop changes**: new behavior goes on documented extension points; changing `agent-loop` requires updating docs/architecture.md.
- **A capability seam comprises Service Definition / Service Provider / Consumer roles.** It is complete, never one role; split only when roles evolve independently ([glossary](docs/glossary.md#capability-seam)).
- **Prefer maintained dependencies over hand-rolling** when they genuinely delete owned code and tests ([policy](.agents/notes/implemented/process/2026-07-26-dependencies-over-hand-rolling.md)).
- **Explicit > implicit at package boundaries**: defaulting is an explicit `resolve(request): Spec` step in the owning implementation, never a hidden `?? default` inside `run()` (the `dsh-shell` request/spec split is the template).
- **No hardcoded tunables in plugins**: deployment-varying choices are validated `Config` fields changeable from cordis.yml; a `DEFAULT_*` constant or test hook is not configurability. Protocol constants, external specs, and security invariants stay fixed.
- **Misconfiguration fails loud** at load when self-contained, otherwise at the earliest resolvable point; never silently skip a missing referent.
- **Opaque cross-boundary ids are branded** (`Branded<B>` from `dsh-brand`), never bare `string`.
- **Trust TypeScript at typed same-process boundaries.** Do not add runtime validation, fallback behavior, or hostile-input tests solely for values the static interface requires; validate at parser/config, queued, model/tool JSON, durable/file, worker, process, and wire boundaries.
- **No new assertions to `unknown`** (`as unknown` or `<unknown>`). Preserve or reduce the exact legacy baseline; use typed values or validation for replacements ([rule](.agents/notes/implemented/process/2026-09-19-no-unknown-casts.md)).
- **Source plane vs artifact plane, never mixed.** Static gates and tests resolve workspace imports through tsconfig `paths` to `src` and pass on a clean tree; gates consuming built `lib/` declare that dependency ([layout](docs/development.md#typescript-project-layout)).
- **Keep compiler faces explicit.** A package with both Host and Client programs exposes face-specific leaf configs and a solution-only root; repo-wide programs seed a face config, never the root solution ([layout](docs/development.md#typescript-project-layout)).
- **Error handling:** use typed, structured failures and localized, actionable reports. Coded errors and expected tool failures use `HarnessError`. Define handling ownership, containment, and failure guarantees; stop dependent work and visibly report untrusted state or unknown outcomes. Follow [dsh-error-handling](.agents/skills/dsh-error-handling/SKILL.md).
- **An empty `catch` names the error** and why; keep its `try` to one statement ([checker](scripts/verify-empty-catch.ts)).
- **Keep comments local.** Do not restate code, expand unrelated comments, or explain distant behavior without local need ([rationale](.agents/skills/dsh-prose-standard/SKILL.md)).
- **Ban `prove` + `nance`** ([rule](.agents/notes/implemented/process/2026-08-26-ban-ambiguous-origin-label.md)).
- **Prefer symmetry for parallel values**; unexplained asymmetry usually signals a missed extraction.
- **Tests describe behavior, not correctness.** Change obsolete behavior with its tests; explain why in the PR.
- **Create Agent Notes only for durable decision rationale;** mechanical/local edits are exempt, including local UI changes ([scope](.agents/notes/README.md#when-to-write-one)). Archived notes are frozen: never edit or treat them as current authority ([archive policy](.agents/notes/README.md#archiving-and-deletion)).
- **Official plugin artwork:** use [dsh-official-plugin-artwork](.agents/skills/dsh-official-plugin-artwork/SKILL.md) for official and official experimental plugin icons; obtain designer approval before landing new glyphs.
- **Client UI copy is locale-owned; YuanShu follows `../CODING_RULES.md` §6.** Route product text through typed dictionaries and `t` or localized primitive props; `verify-client-ui-i18n` rejects hardcoded copy ([decision](.agents/notes/implemented/architecture/2026-08-23-locale-owned-client-ui-copy.md)). English copy uses sentence case ([rule](.agents/skills/dsh-prose-standard/SKILL.md#required-coverage-by-prose-location)).
- **UI changes:** use [dsh-client-ui-ux](.agents/skills/dsh-client-ui-ux/SKILL.md) as the design and review entry point; load its references only as needed.
- **PR previews show the change:** when a PR changes Session content rendering, such as a message kind or a very long table, that the preview showcase lacks, add that content to [its generator](packages/experimental/webworker-runtime/tests/vfs-example-fixture.ts) and current fixture files.
- **Testing policy** — [docs/testing.md](docs/testing.md). Every non-trivial model- or product-user-visible change updates a keyless recorded-session snapshot; [snapshot ownership](snapshots/AGENTS.md) reserves the top-level tree for session-driven cases and keeps other expected output owner-local. Fixtures replay on macOS/Linux; fix fixtures, not normalizers.
- **Design each tool's UI presentation up front.** Host presenters stay pure; Web cards derive from raw events and persisted result metadata ([cookbook](docs/cookbook/adding-a-tool.md)).
- **Plan unit, e2e, and snapshot coverage** for capability seams, lifecycle paths, and transcript output; include missing snapshot-harness support in the same change.
- **Both SDKs project the loop.** Agent-loop, session-lifecycle, and `SessionEventMap` changes update the TypeScript and Python SDK expected outputs in the same PR; `pnpm run test` covers neither ([surfaces](docs/testing.md#when-a-snapshot-test-is-required)).
- **Choose PR history deliberately.** Split independent changes and fix the introducing PR before propagation. Rebase branches with `rerere.enabled`; merge-forward only on the PR author's explicit request, keeping in-progress checkpoints. Rewrites use `--force-with-lease`, abort on remote movement, never raw `--force` ([rationale](.agents/notes/implemented/process/2026-11-19-prefer-rebase-with-rerere.md)).
- **Labels:** one PR `kind/*`, all material `area/*`, and native Issue Type ([taxonomy](.agents/notes/implemented/process/2026-08-08-unified-github-label-taxonomy.md)).
- **PR descriptions:** write and update every PR description with [dsh-pr-description](.agents/skills/dsh-pr-description/SKILL.md).
- TODO markers: `FIXME`/`TODO`/`XXX` by urgency ([semantics](docs/development.md)).
- Files end with exactly one trailing newline; pre-commit and CI gate it with `git diff --check`.

## Review rules

Before finishing, self-review against [DSH Core Guidelines](docs/core-guidelines/README.md).

Read [defensive patterns](docs/defensive-patterns/README.md) before changing package APIs, remote services, client state, Sessions, lifecycle, concurrency, subprocesses, or teardown.

## Type safety and documentation

Everything compiles under `strict: true` with `noImplicitAny`; every remaining `any` explains why narrowing is infeasible. Every module and export has concise JSDoc for its non-obvious contract; function-like exports include `@param`/`@returns`, as enforced by `verify-export-jsdoc`. Heritage-declared members, plugin-protocol slots, and constructors keep their docs at the declaring Service Definition, protocol, or class.

Comments and docs state complete contracts and context, not reasoning transcripts. Use direct, concrete terms. Do not use metaphors. Before writing `contract`, `boundary`, or `shape`, ask whether a more exact term names the subject: write `response fields`, `JSON validation`, or `ESM exports` instead of `response shape`, `validation boundary`, or `module shape`. Keep `contract` for preconditions, postconditions, invariants, compatibility promises, and other obligations that callers, callees, implementers, providers, producers, or consumers rely on. Keep a literal process, wire, security, transaction, or lifecycle boundary. Do not narrate control flow or tests, preserve review history, or restate code. Keep behavior, failure, timing, ownership, and safe-use facts; link the rationale. Use [dsh-prose-standard](.agents/skills/dsh-prose-standard/SKILL.md) for decisions. Wire mechanically checkable invariants into an executed top-level gate and prove each changed acceptance path rejects an invalid case. Use narrow, justified exceptions instead of disabling a rule globally.

Docs accompany every code change: update affected README and JSDoc contracts together. Routine bilingual work follows [docs/AGENTS.md](docs/AGENTS.md); only explicit user invocation may run `dsh-translate-docs`. Current-state prose, one physical line per paragraph, one home per fact, and word budgets live there.

## Editing these instructions

`CLAUDE.md` symlinks root and package `AGENTS.md`; edit the real file. Keep rules self-contained and concise; justify any `verify-doc-budgets` ceiling increase.

## Vendoring policy

`vendor/` contains pinned sources. Follow the [sync procedure](vendor/README.md), reconcile local changes, then run `pnpm run test && pnpm run build`.

## 元枢员工工作台扩展开发入口

| 开发内容 | 目录级规则 |
|---|---|
| 元枢业务插件，按插件分目录 | [插件开发规则](packages/experimental/AGENTS.md) |
| 元枢员工技能，每个技能一个目录 | [技能包开发规则](packages/experimental/yuanshu-platform-core/skills/AGENTS.md) |
| 元枢业务智能体，每个智能体一个开发目录 | [智能体开发规则](packages/experimental/yuanshu-platform-core/agents/AGENTS.md) |
| A2UI 通用确认、内容编辑弹窗 | [固定模板与接入约定](packages/experimental/yuanshu-platform-core/src/business-forms/templates/README.md) |

## 元枢基础分支与业务分支划分

当前元枢工作台采用“同一仓库、分支隔离”的方式管理基础能力与租户业务能力。后续如需拆分为多个仓库，应保持本节定义的依赖边界和目录职责不变。

`yuanshu-dev-base` 已建立。目前的基础快照仍含待迁移的业务插件。以下规则约束后续提交，业务分支随各项业务迁移建立。

### 基础分支

基础分支固定命名为 `yuanshu-dev-base`。它是其他元枢业务分支的共同起点，负责沉淀与租户和具体业务领域无关的通用能力，包括：

- 登录、退出、令牌刷新、租户与员工上下文。
- MCP OAuth、scope、工具目录和后台 REST 能力发现。
- 插件注册、生命周期、通用工作台壳层和导航接入。
- 数字人、唤醒词、语音识别、流式语音合成与播放等通用交互能力。
- 通用待办抽象、权限、审计、日志、错误处理和配置能力。

基础分支禁止放入租户专属的待办字段、业务规则、页面文案、数据映射和接口适配。通用能力需要通过稳定的类型、宿主路由或插件契约向业务分支提供。

### 业务分支

业务分支从 `yuanshu-dev-base` 创建，按租户或业务领域命名。例如：

- `yuanshu-dev-hangyu`：航宇智造租户及其制造运营业务。
- `yuanshu-dev-shaoshi`：少仕租户及其专属待办和业务流程。
- `yuanshu-dev-manufacturing`：可复用的制造业务领域能力。

业务分支负责租户专属插件、业务页面、字段和状态、MCP 工具或后台接口适配、业务权限映射及领域验收用例。一个租户的待办插件不能直接复用另一个租户的业务插件；跨租户复用的部分应先下沉为基础能力或明确的通用契约。

### 提交与合并规则

- 基础能力提交到 `yuanshu-dev-base`，提交说明应能说明其通用性和影响范围。
- 租户或领域业务提交到对应业务分支，不直接提交到基础分支。
- 业务分支定期从基础分支同步，解决冲突时不得把业务规则反向带入基础层。
- 创建 Pull Request 前检查新增文件是否属于基础层或业务层，并在插件总览和插件 README 中同步登记。
- 提交和推送按仓库现有质量门禁执行。

### GitHub 分支与分块流程

所有远端分支都从已同步的 `yuanshu-dev-base` 或对应业务分支创建。禁止直接在 `main`、`dev` 或基础分支上开发未拆分的业务需求。

#### 分支命名

- 基础分支：`yuanshu-dev-base`。
- 长期业务分支：`yuanshu-dev-<tenant>` 或 `yuanshu-dev-<domain>`，例如 `yuanshu-dev-hangyu`、`yuanshu-dev-shaoshi`、`yuanshu-dev-manufacturing`。
- 短期开发分支：`feature/<scope>-<name>`、`fix/<scope>-<name>`、`refactor/<scope>-<name>`，从目标长期分支创建，完成后通过 Pull Request 合并回原分支。

#### 需求分块判断

一个改动同时满足以下条件时，可以作为一个独立提交或 Pull Request：有单一目标、影响范围清晰、能够独立验证、回滚时不会带走无关功能。按以下边界拆分：

- 基础能力、租户业务、视觉调整、测试补充和文档更新分别拆分。
- 不同租户分别拆分。航宇待办和少仕待办分别属于各自业务插件，不能放在同一个业务提交中。
- 同一功能按领域模型、数据层、视图模型、展示层、容器层分层提交时，保持依赖方向由底层指向上层。
- 一个提交不要同时修改基础插件、航宇插件、少仕插件和无关的 Harness 原生模块。
- 仅用于验证的脚本、日志、构建产物、压缩包和本地缓存不得提交到业务分支，除非它们是正式发布产物并有明确目录和说明。

#### GitHub 提交流程

1. 同步目标分支并确认工作区干净。
2. 从目标分支创建短期开发分支，并在分支名中写明范围。
3. 只实现一个可验收目标。新增插件时同步更新插件总览、插件 README 和必要的测试。
4. 按逻辑单元提交，提交说明使用 `<type>(<scope>): <summary>`，例如 `feat(yuanshu-avatar-voice): support configurable wake words`。
5. 推送短期分支，创建 Pull Request。基础能力 PR 的目标分支为 `yuanshu-dev-base`，租户或领域 PR 的目标分支为对应业务分支。
6. PR 描述写明目标、涉及插件、租户范围、接口变化、数据库或权限影响、验证命令和已知限制。
7. 通过类型检查、相关测试、静态检查、插件构建和人工验收后合并。合并后删除短期分支，长期业务分支保留。

#### 合并前阻断条件

以下任一情况存在时，暂缓合并：基础分支混入租户专属逻辑；业务插件直接依赖另一个租户插件；未登记新增插件；接口或字段没有正式契约依据；写操作缺少人工确认和成功回执；测试、构建或类型门禁失败且没有记录原因；提交包含凭据、数据库快照、临时产物或无法解释的批量改动。

#### 当前迁移状态

`yuanshu-dev-base` 的初始快照仍可能包含尚未迁移的业务插件。迁移时先从基础分支创建目标业务分支，再将对应插件和业务文件以可回滚的逻辑提交迁移。迁移完成前，不要把现有工作区的全部改动一次性提交到基础分支。

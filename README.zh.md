# DeepSeek Harness

[English](README.md) | 中文

DeepSeek Harness（`dsh`）是由 [DeepSeek AI](https://deepseek.com) 开发的开源 agent harness（智能体框架）。

它构建于**一切皆插件**的架构之上，由 [Cordis](https://github.com/cordiverse/cordis) 驱动，其设计参见论文 [_A Programming Paradigm for Spatiotemporal Composability_](https://arxiv.org/abs/2608.25512)。

文档：[https://deepseek-harness.github.io/deepseek-harness/](https://deepseek-harness.github.io/deepseek-harness/)

## 开发者预览

DeepSeek Harness 处于 _开发者预览_ 阶段，正在快速迭代。**未来将出现破坏兼容性的变更。**

运行本项目前，请阅读[安全说明](SAFETY.zh.md)。

<a id="run"></a>

## 运行

### 通过 `npm` 运行

安装 `Node.js`，然后运行：

```sh
npx @deepseek-ai/dsh web
```

该命令默认会在 `http://127.0.0.1:3080` 启动 Web UI，本机启动时还会用默认浏览器打开页面。通过 SSH 启动时只打印宿主机 URL，因为本地转发地址由 SSH 客户端或编辑器持有。传入 `--no-open` 可仅运行服务器而不打开浏览器。详见 [Web UI 指南](docs/user/guide/index.zh.md)。

<a id="run-from-source"></a>

### 从源码运行

如需从仓库源码运行：

```sh
git clone https://github.com/deepseek-ai/deepseek-harness.git
cd deepseek-harness
pnpm install
pnpm run build
pnpm dsh web
```

`pnpm run build` 会准备仓库产物。`pnpm dsh web` 会直接使用这些已构建产物，不会重新构建。

## 元枢工作台仓库划分

本仓库中的元枢员工工作台采用基础能力与业务插件分层管理。当前阶段使用同一仓库的分支隔离方案，后续可以在不改变依赖边界的前提下拆分为多个仓库。

从 `yuanshu-dev-base` 全新检出时，不包含航宇工作台、航宇待办与运行面板，以及少仕待办插件。桌面默认打包使用基础分支的包清单。分支归属见 [AGENTS.md](AGENTS.md)。

基础分支为 `yuanshu-dev-base`，用于维护登录与租户上下文、MCP 和后台接口接入、插件生命周期、工作台壳层、数字人语音交互、通用待办抽象以及权限、审计和日志等能力。基础分支不放入某个租户或业务领域专属的字段、页面、规则和接口映射。

业务分支从 `yuanshu-dev-base` 创建，按租户或业务领域命名，例如 `yuanshu-dev-hangyu`、`yuanshu-dev-shaoshi` 和 `yuanshu-dev-manufacturing`。业务分支维护对应租户或领域的插件、页面、数据映射、业务接口和验收用例。少仕与航宇等租户的待办能力保持为独立插件，不能使用同一个租户业务插件替代。

后续提交时，通用能力提交到 `yuanshu-dev-base`，业务能力提交到对应业务分支。业务分支定期同步基础分支，跨租户复用的代码先抽象为基础契约或通用插件，再进入基础分支。

GitHub 分支按 `yuanshu-dev-<tenant>`、`yuanshu-dev-<domain>` 和 `feature/<scope>-<name>` 等规则命名。一次提交或 Pull Request 只处理一个可验收目标，基础能力、租户业务、测试和文档按边界拆分。基础能力 PR 合并到 `yuanshu-dev-base`，租户业务 PR 合并到对应业务分支。提交前需要通过相关类型、测试、静态检查和插件构建，并在 PR 中说明租户范围、接口变化、验证结果和已知限制。完整流程见 [AGENTS.md](AGENTS.md) 的“GitHub 分支与分块流程”。

## 社区与支持

- 通过 [GitHub Discussions](https://github.com/deepseek-ai/deepseek-harness/discussions) 提交反馈或 bug 报告。
- 为你的插件仓库添加 [`dsh-plugin`](https://github.com/topics/dsh-plugin) 话题，便于被发现。
- 欢迎加入 DeepSeek Harness 企微群！扫描下方二维码填写入群问卷，小助手会定期发送入群邀请。

<table>
  <thead>
    <tr>
      <th align="center">入群问卷</th>
      <th align="center">微信公众号</th>
    </tr>
  </thead>
  <tbody>
    <tr>
      <td align="center"><a href="https://trtgsjkv6r.feishu.cn/share/base/form/shrcnIt5twSVdLGD52KJBckGCgg"><img src="https://cdn.deepseek.com/harness/readme/community-wecom-survey.png" alt="DeepSeek Harness 入群问卷二维码" width="180" height="180"></a></td>
      <td align="center"><img src="https://cdn.deepseek.com/harness/readme/community-wechat-official-account.png" alt="DeepSeek Harness 团队微信公众号二维码" width="180" height="180"></td>
    </tr>
  </tbody>
</table>

## 参与贡献

参见 [CONTRIBUTING.md](CONTRIBUTING.zh.md)。

## 开发

请先阅读[开发指南](docs/development.zh.md)与[架构文档](docs/architecture.zh.md)。

`pnpm run dev:web` 会在一个终端里完成构建、启动，并在源码修改时重建 client bundle；`make help` 列出 Web 与 Desktop 对应的 Make target。完整表格见开发指南的「应用命令」一节。

面向 agent：请遵循 [AGENTS.md](AGENTS.md)。

## 引用

```bibtex
@misc{deepseek-harness2026,
  title={DeepSeek Harness: Everything is a Plugin},
  author={DeepSeek-AI},
  year={2026},
  publisher={GitHub},
  howpublished={\url{https://github.com/deepseek-ai/deepseek-harness}},
}
```

## 许可证

[MIT](LICENSE)

第三方依赖及其许可证见 [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md)。

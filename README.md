# DeepSeek Harness

English | [中文](README.zh.md)

DeepSeek Harness (`dsh`) is an open-source agent harness developed by [DeepSeek AI](https://deepseek.com).

It is built on an **everything-is-a-plugin** architecture and powered by [Cordis](https://github.com/cordiverse/cordis), whose design is described in [_A Programming Paradigm for Spatiotemporal Composability_](https://arxiv.org/abs/2608.25512).

Documentation: [https://deepseek-harness.github.io/deepseek-harness/](https://deepseek-harness.github.io/deepseek-harness/)

## Developer preview

DeepSeek Harness is in _developer preview_ and iterating rapidly. **THERE WILL BE COMPATIBILITY-BREAKING CHANGES.**

Review the [safety notice](SAFETY.md) before running the project.

## Run

### Run from `npm`

Install `Node.js`, then run:

```sh
npx @deepseek-ai/dsh web
```

The command starts the Web UI at `http://127.0.0.1:3080` by default and opens it in the default browser for a local launch. An SSH launch only prints the host URL because the SSH client or editor owns the local forwarded address. Pass `--no-open` to run the server without opening a browser. See [Web UI guide](docs/user/guide/index.md).

### Run from source

To run from a repository checkout:

```sh
git clone https://github.com/deepseek-ai/deepseek-harness.git
cd deepseek-harness
pnpm install
pnpm run build
pnpm dsh web
```

`pnpm run build` prepares the repository artifacts. `pnpm dsh web` uses those built artifacts without rebuilding.

## Yuanshu workbench repository split

The Yuanshu employee workbench in this repository separates shared platform capabilities from tenant and business-domain plugins. The current phase uses branch isolation in one repository. The same dependency boundaries can be preserved if the code is later split into multiple repositories.

A fresh checkout of `yuanshu-dev-base` excludes the Hangyu workbench, Hangyu todo and session panel plugins, and the Shaoshi todo plugin. The default desktop build uses the same base package selection. See the [repository rules](AGENTS.md) for branch ownership.

The base branch is `yuanshu-dev-base`. It owns login and tenant context, MCP and backend API integration, plugin lifecycle, the workbench shell, digital-human voice interaction, generic todo abstractions, permissions, audit, and logging. Tenant-specific fields, pages, business rules, and API mappings do not belong in the base branch.

Business branches are created from `yuanshu-dev-base` and are named by tenant or business domain, such as `yuanshu-dev-hangyu`, `yuanshu-dev-shaoshi`, and `yuanshu-dev-manufacturing`. They own tenant or domain plugins, pages, data mappings, business integrations, and acceptance tests. Tenant-specific todo capabilities, including Shaoshi and Hangyu todo plugins, remain separate plugins.

Shared capabilities are committed to `yuanshu-dev-base`. Tenant and domain work is committed to the corresponding business branch. Business branches should regularly synchronize from the base branch. Code shared across tenants should first be expressed as a stable base contract or generic plugin before it is added to the base branch.

GitHub branches use names such as `yuanshu-dev-<tenant>`, `yuanshu-dev-<domain>`, and `feature/<scope>-<name>`. Each commit or pull request should cover one independently verifiable goal. Separate shared capabilities, tenant work, tests, and documentation by boundary. Base capability pull requests target `yuanshu-dev-base`, while tenant work targets its business branch. Before merging, run the relevant type checks, tests, static checks, and plugin builds, and record tenant scope, API changes, validation results, and known limitations in the pull request. See [AGENTS.md](AGENTS.md) for the complete branching and change-splitting workflow.

## Community and support

- Submit feedback or bug reports through [GitHub Discussions](https://github.com/deepseek-ai/deepseek-harness/discussions).
- Add the [`dsh-plugin`](https://github.com/topics/dsh-plugin) topic to your plugin repository for discoverability.
- Join <a href="https://discord.gg/4MrtZUhpxg">DeepSeek Harness Discord community</a>.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).

## Development

Start with the [development guide](docs/development.md) and [architecture documentation](docs/architecture.md).

`pnpm run dev:web` builds, serves, and rebuilds client bundles on source edits in one terminal, and `make help` lists the matching Make targets for Web and Desktop; the guide's application commands section owns the full table.

For agents, follow [AGENTS.md](AGENTS.md).

## Citation

```bibtex
@misc{deepseek-harness2026,
  title={DeepSeek Harness: Everything is a Plugin},
  author={DeepSeek-AI},
  year={2026},
  publisher={GitHub},
  howpublished={\url{https://github.com/deepseek-ai/deepseek-harness}},
}
```

## License

[MIT](LICENSE)

Third-party dependencies and their licenses are disclosed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).

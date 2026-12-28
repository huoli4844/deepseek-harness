# Desktop 本地编译说明

本文说明如何在本地编译元枢员工工作台桌面安装包，重点覆盖 Apple Silicon macOS 上同时构建 macOS 版和 Windows x64 版（未签名，仅本地/测试使用）。完整打包参数、签名、发布与 Actions 流程见 [Desktop 打包说明](README.zh.md)。

## 适用平台与产物

| 目标 | 编译宿主 | 命令 | 产物 |
|---|---|---|---|
| macOS arm64（未签名） | Apple Silicon macOS | `pnpm run package:desktop:mac:arm64:unsigned` | `.desktop-build/targets/mac-arm64/unsigned-artifacts/*-mac-arm64-unsigned.dmg` |
| macOS x64（未签名） | Intel macOS 或已安装 Rosetta 的 Apple Silicon | `pnpm run package:desktop:mac:x64:unsigned` | `.desktop-build/targets/mac-x64/unsigned-artifacts/*-mac-x64-unsigned.dmg` |
| Windows x64（未签名） | Windows x64 或 macOS 交叉编译 | `pnpm run package:desktop:win:x64:unsigned` | `.desktop-build/targets/win-x64/unsigned-artifacts/*-win-x64-unsigned.exe` |
| Windows arm64（未签名） | Windows 主机 | `pnpm run package:desktop:win:arm64:unsigned` | `.desktop-build/targets/win-arm64/unsigned-artifacts/*-win-arm64-unsigned.exe` |
| Windows 签名版 | Windows 主机与签名凭据 | `pnpm run package:desktop:win:x64` | `.desktop-build/targets/win-x64/artifacts/` |

以上路径均相对于 `apps/desktop/`。

## 一次性准备

### 基础依赖

1. 安装 Node.js 24（版本要求见 [development.md](../../../docs/development.zh.md)）并启用 Corepack；仓库已通过 `package.json` 固定 pnpm 版本。
2. 在仓库根目录执行 `pnpm install --frozen-lockfile`。
3. Windows 打包需要 Python 3；如果 Python 不在 `PATH` 中，设置 `PYTHON` 指向可执行文件。

### macOS 交叉编译 Windows x64 的工具链

交叉编译不需要 Wine、Windows 虚拟机或完整 LLVM，使用 Apple clang 的 clang-cl 模式、Rust 提供的 `rust-lld`、xwin 解包的 Windows SDK 和本地 .NET SDK。

1. 安装 Xcode Command Line Tools，确认 `xcrun --find clang` 可用：

   ```sh
   xcode-select --install
   xcrun --find clang
   ```

2. 安装 Rust 工具链。构建脚本会通过 `rustc --print sysroot` 自动定位 `rust-lld`；也可以手动确认路径：

   ```sh
   rustc --version
   ls "$(rustc --print sysroot)/lib/rustlib/$(rustc -vV | sed -n 's/^host: //p')/bin/rust-lld"
   ```

   需要覆盖路径时，通过 `DSH_WINDOWS_CROSS_RUST_LLD` 显式指定 `rust-lld`。

3. 安装 xwin 并解包 x86 与 x64 Windows SDK 到默认目录 `~/.dsh-cross/xwin-sdk`：

   ```sh
   cargo install --root "$HOME/.dsh-cross/xwin" xwin
   "$HOME/.dsh-cross/xwin/bin/xwin" --accept-license --arch x86 --arch x86_64 splat --output "$HOME/.dsh-cross/xwin-sdk"
   ```

4. 安装 .NET SDK 10 到默认目录 `~/.dsh-cross/dotnet`。如果本机已有 .NET SDK 10，也可以用 `DSH_WINDOWS_CROSS_DOTNET_ROOT` 指向现有安装目录。

5. 确认工具链目录结构符合默认布局：

   ```text
   ~/.dsh-cross/
   ├── xwin-sdk/       # xwin splat 解包结果（含 crt/ 与 sdk/）
   ├── dotnet/         # .NET SDK
   └── bin/            # 构建时自动生成的编译器包装脚本
   ```

   可以通过以下环境变量调整工具链位置：

   - `DSH_WINDOWS_CROSS_ROOT`：工具链总目录，默认 `~/.dsh-cross`
   - `DSH_WINDOWS_CROSS_XWIN_ROOT`：xwin 解包目录，默认 `<ROOT>/xwin-sdk`
   - `DSH_WINDOWS_CROSS_DOTNET_ROOT`：.NET SDK 目录，默认 `<ROOT>/dotnet`
   - `DSH_WINDOWS_CROSS_CLANG`：clang 可执行文件路径，默认由 `xcrun --find clang` 查找
   - `DSH_WINDOWS_CROSS_RUST_LLD`：`rust-lld` 可执行文件路径，默认由 rustup 工具链目录查找

6. 准备 `apps/desktop/.env.windows`。该文件被 Git 忽略，可从 `apps/desktop/.env.windows.example` 复制，至少填写 `DSH_DESKTOP_APP_ID` 和强制更新策略配置（`DSH_DESKTOP_MANDATORY_UPDATE_TEST_ORIGIN`、`DSH_DESKTOP_MANDATORY_UPDATE_PROD_ORIGIN` 或 `DSH_DESKTOP_MANDATORY_UPDATE_CONFIG`，其中 origin 必须是真实的 HTTPS 地址）。本地测试可以使用占位域名，正式分发前必须替换为真实配置。

## 日常编译命令

在仓库根目录执行：

```sh
# macOS arm64（Apple Silicon 原生）
pnpm run package:desktop:mac:arm64:unsigned

# macOS x64（Apple Silicon 需先安装 Rosetta）
pnpm run package:desktop:mac:x64:unsigned

# Windows x64（macOS 交叉编译或 Windows 本机）
pnpm run package:desktop:win:x64:unsigned
```

可用选项：

- 加 `--check` 只做配置与工具链预检，不执行构建，例如 `pnpm run package:desktop:win:x64:unsigned --check`。
- 加 `--dir` 只生成解包目录，不生成最终安装器。
- 如果需要指定版本号，在命令后追加 `-- --build-version <版本>`；完整版本规则见 [Desktop 打包说明](README.zh.md#release-versions)。

如果 Electron 下载因网络问题超时，可以临时设置镜像后重试：

```sh
ELECTRON_MIRROR=https://npmmirror.com/mirrors/electron/ pnpm run package:desktop:win:x64:unsigned
```

## 产物与构建记录

- 编译日志与阶段记录位于 `apps/desktop/.desktop-build/packaging-runs/<时间戳>/`，成功时 `result.json` 中 `success` 为 `true`。
- Windows x64 未签名产物位于 `apps/desktop/.desktop-build/targets/win-x64/unsigned-artifacts/`，包含：
  - `deepseek-harness-<版本>-win-x64-unsigned.exe`
  - `deepseek-harness-<版本>-win-x64-unsigned.exe.blockmap`
  - `win-unpacked/`（解包后的应用目录）
  - `installer-ui/`（交叉编译生成的 `window-frame.dll`、BMP 图片与 `strings.nsh`）
- macOS 未签名产物位于 `apps/desktop/.desktop-build/targets/mac-arm64/unsigned-artifacts/` 或 `mac-x64/unsigned-artifacts/`，包含 DMG 及更新用 ZIP。

## 交叉编译实现要点

- [native-package-builds.mjs](../scripts/native-package-builds.mjs) 中的 `windowsCrossCompilerEnvironment` 负责定位 xwin SDK、Apple clang、rust-lld 和 .NET SDK，并生成 `cl`、`clang-cl`、`lld-link` 等包装脚本。
- [prepare-windows-installer-cross.mjs](../scripts/prepare-windows-installer-cross.mjs) 在 macOS 上编译 32 位 `window-frame.dll` 并转换安装器图片，替代 Windows PowerShell 脚本。
- [package-target.ts](../scripts/package-target.ts) 在 macOS 上为 `win-x64` 注入交叉编译环境变量并调用各原生 helper 构建脚本；[desktop-toolchain-preflight.ts](../scripts/desktop-toolchain-preflight.ts) 的预检会验证 x86 编译器和 .NET SDK。
- shared-texture、app-cast、cua-animations 的构建脚本通过 `DSH_DESKTOP_TARGET_PLATFORM=win32` 选择 Windows 源文件、输出目录和构建参数。
- 交叉构建时 [smoke-prepared-runtime.ts](../scripts/smoke-prepared-runtime.ts) 只校验运行时归档与文件清单，不在 macOS 上执行 Windows 二进制。

## 验证与限制

- 本地构建都是**未签名**版本。macOS 应用未经公证，首次打开可能需要在“系统设置 → 隐私与安全性”中批准。
- Windows 安装包在 macOS 上只能完成编译、PE 架构、归档和打包结构校验，不能执行安装器或启动 Windows 版应用。分发前必须在真实 Windows x64 机器上验证安装、启动、卸载、升级、Office 集成和自动更新。
- 当前 macOS 交叉编译只支持 `win-x64` 未签名目标；`win-arm64` 和 Windows 签名打包仍需要 Windows 主机及对应工具链。
- 交叉构建使用 `apps/desktop/.env.windows` 中的占位策略配置时，只适合本地验证；正式发布必须替换为真实域名和策略配置。

## 常见问题

- **缺少 xwin SDK 路径**：确认已执行 `xwin --accept-license --arch x86 --arch x86_64 splat --output "$HOME/.dsh-cross/xwin-sdk"`，或设置 `DSH_WINDOWS_CROSS_XWIN_ROOT`。
- **找不到 `rust-lld`**：确认已安装 Rust；仍失败时设置 `DSH_WINDOWS_CROSS_RUST_LLD` 指向真实路径。
- **找不到 .NET SDK**：确认 `.NET SDK 10` 位于 `~/.dsh-cross/dotnet`，或用 `DSH_WINDOWS_CROSS_DOTNET_ROOT` 指定安装目录。
- **Electron 下载超时**：按上文设置 `ELECTRON_MIRROR` 后重试。
- **预检失败**：先运行 `pnpm run package:desktop:win:x64:unsigned --check`，根据输出修复缺失工具或配置后重新执行完整命令。

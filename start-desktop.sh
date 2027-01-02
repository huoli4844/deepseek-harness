#!/bin/bash
# DeepSeek Harness 桌面端（开发版）一键启动脚本
#
# 用法：
#   ./start-desktop.sh          编译工作台和桌面宿主 → 停旧实例 → 启动桌面端
#   ./start-desktop.sh build    只编译（不停止/启动桌面端），供合并依赖后校验
#   ./start-desktop.sh stop     停止桌面端
#   ./start-desktop.sh restart  重启（同 start）
#   ./start-desktop.sh logs     跟踪日志
#   ./start-desktop.sh status   查看状态
#
# 说明：
# - 只作用于本目录（deepseek-harness-dev），不触碰 dev-clean-20261123。
# - 使用本地 tsdown 打包工作台和桌面宿主，并用本地 tsx 启动桌面开发入口，
#   避免 pnpm run 在启动时触发依赖解析。
# - 脚本不含任何安装指令；依赖（tsx / tsdown / electron）缺失时直接报错，
#   并提示手动安装。
# - 端口固定 3080：元枢远端 CORS 白名单只放行 http://127.0.0.1:3080。
#   web 模式与桌面端互斥（都占 3080），启动时会自动停掉 web 端。
# - 必须清除外层注入的 NODE_OPTIONS / ELECTRON_RUN_AS_NODE，并使用
#   .local-tools/node-current（v24.22.3），否则 pnpm / electron 会挂起。
# - DSH_DESKTOP_WEB_LOGIN=1：使用 web 端同款元枢登录页。
# - 桌面开发入口会复用健康的航宇本地数据服务，或从同级 hangyu-backend
#   启动已配置的 Python 环境。缺少环境时工作台照常启动，航宇数据页提示不可用。
# - 日志：.local-tools/desktop-dev.log（启动）、.local-tools/build.log（编译）、
#   apps/desktop/.desktop-dev/hangyu-backend.log（航宇本地数据服务）。

set -u

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
LOG_FILE="$ROOT/.local-tools/desktop-dev.log"
BUILD_LOG="$ROOT/.local-tools/build.log"
PID_FILE="$ROOT/.local-tools/desktop-dev.pid"
PATTERN="desktop-build/development/.*[.]app/Contents/MacOS/"
CLIENT_PKG="$ROOT/packages/experimental/yuanshu-platform-core"
CLIENT_ARTIFACT="$CLIENT_PKG/lib/client.js"
TSDOWN_BIN="$ROOT/node_modules/.bin/tsdown"
TSC_BIN="$ROOT/node_modules/.bin/tsc"
TSC_COMPAT_BIN="$ROOT/node_modules/.bin/tsc-compat"
TSX_BIN="$ROOT/node_modules/.bin/tsx"

# 定位工作区要求的 Node（v24.22.3）：优先本目录，其次仓库根。
NODE_BIN=""
for _candidate in "$ROOT/.local-tools/node-current/bin" "$ROOT/../.local-tools/node-current/bin"; do
  if [ -x "$_candidate/node" ]; then
    NODE_BIN="$_candidate"
    break
  fi
done

dev_env() {
  if [ -z "$NODE_BIN" ]; then
    echo "错误：未找到 node-current（需要 Node v24.22.3），请检查 .local-tools/node-current。" >&2
    exit 1
  fi
  case ":$PATH:" in
    *":$NODE_BIN:"*) ;;
    *) export PATH="$NODE_BIN:$PATH" ;;
  esac
  unset NODE_OPTIONS ELECTRON_RUN_AS_NODE
  # 宿主 IDE 会注入 ELECTRON_FORCE_IS_PACKAGED=true，会让 dev 模式误判为已打包，
  # 进而读取不存在的 dsh/desktop-runtime.json 并退出；开发启动必须清掉它。
  unset ELECTRON_FORCE_IS_PACKAGED
  export DSH_CLIENT_COMMIT_HASH=0000000
}

# 合并远端后上游包源码会比 lib/ 产物新：逐个包比较源码与已编译入口的修改时间。
has_stale_libs() {
  local pkg artifact mtime oldest_mtime oldest_artifact
  for pkg in "$ROOT"/packages/*/* "$ROOT"/apps/*; do
    [ -d "$pkg/src" ] || continue
    [ -f "$pkg/package.json" ] || continue
    oldest_mtime=-1
    oldest_artifact=""
    for artifact in "$pkg/lib/index.js" "$pkg/lib/client.js"; do
      [ -f "$artifact" ] || continue
      mtime=$(stat -f '%m' "$artifact" 2>/dev/null || echo 0)
      if [ "$oldest_mtime" -lt 0 ] || [ "$mtime" -lt "$oldest_mtime" ]; then
        oldest_mtime=$mtime
        oldest_artifact=$artifact
      fi
    done
    [ -n "$oldest_artifact" ] || continue
    if [ -n "$(find "$pkg/src" -type f \( -name '*.ts' -o -name '*.tsx' \) -not -name '*.d.ts' -newer "$oldest_artifact" -print -quit 2>/dev/null)" ]; then
      return 0
    fi
  done
  return 1
}

# 与根目录 build:lib 等价的全量重建：Typert 契约 → 宿主库 → 客户端库。
rebuild_workspace_libs() {
  echo "检测到依赖库产物落后于源码，重建 Typert 契约与宿主/客户端库 ……"
  if ! "$TSX_BIN" "$ROOT/scripts/generate-typert.ts" >> "$BUILD_LOG" 2>&1; then
    tail -20 "$BUILD_LOG" >&2
    exit 1
  fi
  if ! "$TSX_BIN" "$ROOT/scripts/compile-referenced-projects.ts" host-libraries >> "$BUILD_LOG" 2>&1; then
    tail -20 "$BUILD_LOG" >&2
    exit 1
  fi
  if ! "$TSC_COMPAT_BIN" -p "$ROOT/tsconfig.host.json" >> "$BUILD_LOG" 2>&1; then
    tail -20 "$BUILD_LOG" >&2
    exit 1
  fi
  if ! "$TSC_COMPAT_BIN" -b "$ROOT/tsconfig.client.json" >> "$BUILD_LOG" 2>&1; then
    tail -20 "$BUILD_LOG" >&2
    exit 1
  fi
  if ! ( cd "$ROOT" && "$TSDOWN_BIN" --config-loader native --env.DSH_BUILD_FACE client ) >> "$BUILD_LOG" 2>&1; then
    tail -20 "$BUILD_LOG" >&2
    exit 1
  fi
}

# 工作台和桌面宿主的打包均以 tsc 输出为输入，启动前同步生成。
build_workbench() {
  if [ ! -x "$TSC_BIN" ] || [ ! -x "$TSDOWN_BIN" ]; then
    echo "错误：缺少 tsc 或 tsdown（依赖未安装），本脚本不会自动安装。" >&2
    echo "请手动执行：cd $ROOT && corepack pnpm install" >&2
    exit 1
  fi
  mkdir -p "$(dirname "$BUILD_LOG")"
  if [ ! -x "$TSC_COMPAT_BIN" ]; then
    echo "错误：缺少 tsc-compat（依赖未安装），本脚本不会自动安装。" >&2
    echo "请手动执行：cd $ROOT && corepack pnpm install" >&2
    exit 1
  fi
  # 合并远端后大量上游包源码更新，旧 lib/ 会让宿主服务注册失败（侧栏空白）。
  if has_stale_libs; then
    rebuild_workspace_libs
  fi
  # 老版本的语音契约会遗漏本地识别与 CUA 远程声明，首次升级先同步宿主与客户端的声明。
  if ! grep -q 'supportsLocalOnly' "$ROOT/packages/experimental/api-speech-to-text/lib/typert.remote-client.js" 2>/dev/null ||
     ! grep -q 'supportsLocalOnly' "$ROOT/packages/experimental/api-speech-to-text/lib/typert.host.js" 2>/dev/null ||
     ! grep -q 'cuaAccess/animationsAvailable' "$ROOT/packages/computer-use/cua/lib/typert.remote-client.d.ts" 2>/dev/null ||
     ! grep -q 'watchTimeout' "$ROOT/packages/interaction/user-questions/lib/typert.remote-client.d.ts" 2>/dev/null; then
    if ! "$TSX_BIN" "$ROOT/scripts/generate-typert.ts" >> "$BUILD_LOG" 2>&1; then
      tail -20 "$BUILD_LOG" >&2
      exit 1
    fi
  fi
  # 原生模型及目录选择契约已迁移；同步整组客户端，避免旧接口与重复插槽注册。
  echo "同步模型目录、远程接口与工作区选择组件 ……"
  if ! "$TSC_BIN" -b "$ROOT/packages/client/ui-slots/tsconfig.json" "$ROOT/packages/client/ui-sidebar/tsconfig.json" "$ROOT/packages/api/remotes/tsconfig.json" "$ROOT/packages/client/ui-model-selection/tsconfig.json" \
    "$ROOT/packages/client/ui-directory-picker-browse/tsconfig.json" "$ROOT/packages/client/ui-directory-picker-native/tsconfig.json" \
    "$ROOT/packages/host/directory-picker-auto/tsconfig.json" "$ROOT/packages/client/ui-workspace/tsconfig.json" \
    "$ROOT/packages/client/ui-settings-models/tsconfig.json" "$ROOT/packages/client/ui-settings-subagent/tsconfig.json" \
    "$ROOT/packages/client/ui-settings-general/tsconfig.json" \
    "$ROOT/packages/client/ui-settings-account/tsconfig.json" \
    "$ROOT/packages/client/audio-runtime/tsconfig.json" "$ROOT/packages/experimental/api-speech-to-text/tsconfig.json" \
    "$ROOT/packages/experimental/client-ui-voice-input/tsconfig.json" \
    "$ROOT/packages/computer-use/cua/tsconfig.json" "$ROOT/packages/experimental/liveshare/tsconfig.json" >> "$BUILD_LOG" 2>&1; then
    tail -20 "$BUILD_LOG" >&2
    exit 1
  fi
  local pkg
  for pkg in "$ROOT/packages/client/ui-slots" "$ROOT/packages/client/ui-sidebar" "$ROOT/packages/api/remotes" "$ROOT/packages/client/ui-model-selection" \
    "$ROOT/packages/client/ui-directory-picker-browse" "$ROOT/packages/client/ui-directory-picker-native" \
    "$ROOT/packages/host/directory-picker-auto" "$ROOT/packages/client/ui-workspace" \
    "$ROOT/packages/client/ui-settings-models" "$ROOT/packages/client/ui-settings-subagent" \
    "$ROOT/packages/client/ui-settings-general" \
    "$ROOT/packages/client/ui-settings-account" \
    "$ROOT/packages/client/audio-runtime" "$ROOT/packages/experimental/api-speech-to-text" \
    "$ROOT/packages/experimental/client-ui-voice-input" \
    "$ROOT/packages/computer-use/cua" "$ROOT/packages/experimental/liveshare"; do
    if ! ( cd "$pkg" && "$TSDOWN_BIN" ) >> "$BUILD_LOG" 2>&1; then
      tail -20 "$BUILD_LOG" >&2
      exit 1
    fi
  done
  for pkg in "$ROOT/packages/experimental/yuanshu-doclib" "$ROOT/packages/experimental/yuanshu-organization-center" "$ROOT/packages/experimental/yuanshu-profile-center" "$CLIENT_PKG" \
    "$ROOT/packages/experimental/yuanshu-work-records" "$ROOT/packages/experimental/yuanshu-engineering-calendar" "$ROOT/packages/experimental/yuanshu-procurement-center" \
    "$ROOT/packages/experimental/yuanshu-project-management" "$ROOT/packages/experimental/yuanshu-material-center" \
    "$ROOT/packages/experimental/yuanshu-quality-center" "$ROOT/packages/experimental/yuanshu-finance-center" \
    "$ROOT/packages/experimental/yuanshu-human-center" "$ROOT/packages/experimental/yuanshu-executive-center" "$ROOT/packages/experimental/yuanshu-daily-affairs" "$ROOT/packages/experimental/yuanshu-my-tasks" \
    "$ROOT/packages/experimental/yuanshu-ai-assistant" "$ROOT/packages/experimental/yuanshu-voice-runtime" "$ROOT/packages/experimental/yuanshu-avatar-voice" "$ROOT/packages/experimental/yuanshu-avatar-proactive" "$ROOT/packages/experimental/yuanshu-avatar-3d" "$ROOT/packages/experimental/yuanshu-feedback" \
    "$ROOT/packages/experimental/yuanshu-skills"; do
    echo "编译 ${pkg##*/} 宿主和客户端 ……"
    if ! ( cd "$pkg" && "$TSC_BIN" -b tsconfig.host.json tsconfig.client.json && "$TSDOWN_BIN" ) >> "$BUILD_LOG" 2>&1; then
      echo "错误：${pkg##*/} 编译失败，最后 20 行日志：" >&2
      tail -20 "$BUILD_LOG" >&2
      echo "完整编译日志：$BUILD_LOG" >&2
      exit 1
    fi
  done
  echo "编译元枢租户运行时 ……"
  if ! ( cd "$ROOT/packages/experimental/yuanshu-tenant-runtime" && "$TSC_BIN" -b tsconfig.json && "$TSDOWN_BIN" ) >> "$BUILD_LOG" 2>&1; then
    tail -20 "$BUILD_LOG" >&2
    exit 1
  fi
  echo "编译元枢预制插件更新器 ……"
  if ! ( cd "$ROOT/packages/experimental/yuanshu-plugin-updater" && "$TSC_BIN" -b tsconfig.json && "$TSDOWN_BIN" ) >> "$BUILD_LOG" 2>&1; then
    tail -20 "$BUILD_LOG" >&2
    exit 1
  fi
  echo "编译元枢固定配置库 ……"
  if ! ( cd "$ROOT/packages/yuanshu/yuanshu-config" && "$TSC_BIN" -b tsconfig.json && "$TSDOWN_BIN" ) >> "$BUILD_LOG" 2>&1; then
    tail -20 "$BUILD_LOG" >&2
    exit 1
  fi
  echo "编译元枢登录服务 ……"
  if ! ( cd "$ROOT/packages/yuanshu/yuanshu-login-server" && "$TSC_BIN" -b tsconfig.json && "$TSDOWN_BIN" ) >> "$BUILD_LOG" 2>&1; then
    tail -20 "$BUILD_LOG" >&2
    exit 1
  fi
  echo "编译桌面宿主代码 ……"
  if ! ( cd "$ROOT/apps/desktop-host" && "$TSC_BIN" -b && "$TSDOWN_BIN" ) >> "$BUILD_LOG" 2>&1; then
    echo "错误：桌面宿主编译失败，最后 20 行日志：" >&2
    tail -20 "$BUILD_LOG" >&2
    echo "完整编译日志：$BUILD_LOG" >&2
    exit 1
  fi
  echo "编译桌面宿主和预加载桥 ……"
  if ! ( cd "$ROOT/apps/desktop" && "$TSC_BIN" -b && "$TSDOWN_BIN" --config-loader native ) >> "$BUILD_LOG" 2>&1; then
    echo "错误：桌面宿主编译失败，最后 20 行日志：" >&2
    tail -20 "$BUILD_LOG" >&2
    echo "完整编译日志：$BUILD_LOG" >&2
    exit 1
  fi
}

# 结束任何占用 3080 监听端口的进程：先 TERM，仍监听则 KILL。
kill_port_3080() {
  local pids
  pids=$(lsof -tiTCP:3080 -sTCP:LISTEN 2>/dev/null | sort -u)
  if [ -n "$pids" ]; then
    echo "3080 端口仍被占用（pid：$(echo "$pids" | tr '\n' ' ')），正在结束……"
    kill $pids 2>/dev/null
    sleep 2
    pids=$(lsof -tiTCP:3080 -sTCP:LISTEN 2>/dev/null | sort -u)
    if [ -n "$pids" ]; then
      echo "进程未退出，强制结束（kill -9）……"
      kill -9 $pids 2>/dev/null
      sleep 1
    fi
  fi
}

# 等待 3080 监听；启动器退出时立即返回，不继续等到超时。
wait_port_3080() {
  local seconds="$1" launcher_pid="$2"
  for _ in $(seq 1 "$seconds"); do
    if ! kill -0 "$launcher_pid" 2>/dev/null; then
      return 2
    fi
    if lsof -nP -iTCP:3080 -sTCP:LISTEN 2>/dev/null | grep -q LISTEN; then
      return 0
    fi
    sleep 1
  done
  return 1
}

# 打印产物时间、监听进程、端口与访问地址。
print_runtime_summary() {
  local listen pid
  echo "—— 运行结果 ——"
  if [ -f "$CLIENT_ARTIFACT" ]; then
    echo "工作台产物：$(stat -f '%Sm' -t '%F %T' "$CLIENT_ARTIFACT")  $CLIENT_ARTIFACT"
  fi
  listen=$(lsof -nP -iTCP:3080 -sTCP:LISTEN 2>/dev/null | tail -1)
  pid=$(echo "$listen" | awk '{print $2}')
  echo "监听进程 pid：${pid:-未监听}"
  echo "监听端口：$(echo "$listen" | awk '{print $1" "$9}')"
  echo "访问地址：http://127.0.0.1:3080/login"
  echo "日志：$LOG_FILE"
}

is_running() {
  pgrep -f "$PATTERN" > /dev/null 2>&1
}

stop_app() {
  if is_running; then
    pkill -f "$PATTERN" 2>/dev/null
    sleep 3
    echo "已停止桌面端。"
  else
    echo "桌面端未在运行。"
  fi
}

# web 端若在运行会占用 3080 端口，先停掉
stop_web_if_needed() {
  if [ -x "$ROOT/start-web.sh" ] && pgrep -f "apps/cli/src/bin.ts web" > /dev/null 2>&1; then
    echo "检测到 web 端在运行（占用 3080 端口），自动停止……"
    "$ROOT/start-web.sh" stop
    sleep 1
  fi
}

start_app() {
  dev_env
  build_workbench

  if [ ! -x "$TSX_BIN" ]; then
    echo "错误：缺少 tsx（依赖未安装），本脚本不会自动安装。" >&2
    echo "请手动执行：cd $ROOT && corepack pnpm install" >&2
    exit 1
  fi
  # electron 的 index.js 在缺少 dist/ 时会自行联网下载（表现为长时间“卡住”），
  # 这里提前拦截并提示手动安装；只解析包路径，不 require 入口文件。
  local electron_dir electron_ver
  electron_dir=$(cd "$ROOT/apps/desktop" && node -p "require('path').dirname(require.resolve('electron/package.json'))" 2>/dev/null)
  if [ -n "$electron_dir" ] && [ ! -d "$electron_dir/dist" ]; then
    electron_ver=$(node -p "require('$electron_dir/package.json').version" 2>/dev/null)
    echo "错误：桌面端依赖的 Electron 二进制缺失（${electron_ver:-未知版本} 的 dist/ 为空），本脚本不会自动下载安装。" >&2
    echo "请手动执行：cd $ROOT && corepack pnpm rebuild electron" >&2
    echo "（需联网下载约 130MB；在此之前可先用 web 版：./start-web.sh）" >&2
    exit 1
  fi

  stop_web_if_needed
  if is_running; then
    echo "检测到桌面端已在运行，先停止旧实例……"
    stop_app
  fi
  kill_port_3080
  if lsof -nP -iTCP:3080 -sTCP:LISTEN 2>/dev/null | grep -q LISTEN; then
    echo "错误：3080 端口无法释放，无法启动。" >&2
    lsof -nP -iTCP:3080 -sTCP:LISTEN 2>/dev/null
    exit 1
  fi
  mkdir -p "$(dirname "$LOG_FILE")"
  echo "启动桌面端（源码模式，web 登录 + 宿主端口 3080）……日志：$LOG_FILE"
  cd "$ROOT"
  nohup env \
    -u ELECTRON_RUN_AS_NODE \
    -u ELECTRON_FORCE_IS_PACKAGED \
    -u NODE_OPTIONS \
    -u HTTP_PROXY -u HTTPS_PROXY -u http_proxy -u https_proxy \
    DSH_DESKTOP_WEB_LOGIN=1 \
    DSH_DESKTOP_OPEN_DEVTOOLS=0 \
    DSH_CLIENT_COMMIT_HASH=0000000 \
    "$TSX_BIN" "$ROOT/apps/desktop/scripts/dev.ts" --skip-build > "$LOG_FILE" 2>&1 &
  local launcher_pid=$! started=$SECONDS
  echo "$launcher_pid" > "$PID_FILE"

  wait_port_3080 40 "$launcher_pid"
  case $? in
    0)
      echo "✓ 桌面宿主已监听（启动阶段 $((SECONDS - started)) 秒）"
      print_runtime_summary
      ;;
    2)
      echo "错误：桌面启动器已退出，最后 20 行日志：" >&2
      tail -20 "$LOG_FILE" >&2
      exit 1
      ;;
    *)
      echo "⚠ 40 秒内 3080 端口未就绪，启动器仍在运行。日志：$LOG_FILE" >&2
      exit 1
      ;;
  esac
}

case "${1:-start}" in
  start)   start_app ;;
  build)   dev_env; build_workbench ;;
  stop)    stop_app ;;
  restart) stop_app; sleep 1; start_app ;;
  logs)    tail -f "$LOG_FILE" ;;
  status)
    if is_running; then
      echo "运行中（pid $(pgrep -f "$PATTERN" | head -1)）"
      lsof -nP -iTCP:3080 -sTCP:LISTEN 2>/dev/null | tail -1
    else
      echo "未运行。"
    fi
    ;;
  *)
    echo "用法：$0 {start|stop|restart|status|logs}"
    exit 1
    ;;
esac

# 最新本地能力目录

[English](README.md) | 中文

工作台在宿主用户目录 `$DSH_HOME/yuanshu-workbench/capabilities.sqlite` 保存能力定义；未设置 DSH_HOME 时使用 `~/.dsh`。不访问或修改云端业务数据库，不保存令牌、角色权限或业务记录。SQLite 文件权限为 0600，目录创建权限为 0700，插件卸载关闭连接。

## 数据结构（user_version=1）

迁移入口为 `schema.ts`。SQLite 不支持 PostgreSQL 的 COMMENT ON，字段含义以本表维护。

| 表 | 字段 | 定义 |
| --- | --- | --- |
| catalog_sources | source_key | 主键。REST 为配置的服务地址；MCP 为服务地址、服务器名、租户和员工组合。均不含令牌。 |
| catalog_sources | checked_at | 最近成功校验的 Unix 毫秒时间，不是后台发布时间。 |
| catalog_sources | etag / last_modified | 后台返回的条件请求标识；NULL 表示未提供。 |
| catalog_sources | document_json | 当前 OpenAPI 原文，含可解析的引用；MCP 为 JSON null，定义按工具单独保存。 |
| catalog_capabilities | source_key / capability_key | 联合主键，前者关联来源；REST 能力键为 HTTP 方法加路径，MCP 为工具名称。 |
| catalog_capabilities | kind | rest=HTTP 接口，mcp=MCP 工具；必填，无默认值。 |
| catalog_capabilities | name | operationId 或工具名，接口未提供 operationId 时为空字符串。 |
| catalog_capabilities | method / path | HTTP 方法与路径模板；MCP 为空字符串。 |
| catalog_capabilities | summary / tag | 原始业务说明与首个模块标签，未提供则为空字符串。 |
| catalog_capabilities | permission | 后台正式权限映射；NULL 表示未提供，不能据此授予执行权限。 |
| catalog_capabilities | search_text | 规范化名称、方法、路径、摘要和模块标签，供参数化 SQL 关键词筛选。 |
| catalog_capabilities | detail_json | 当前能力原始定义；摘要检索不读取该列，选中后单独读取。 |

建立来源＋方法、来源＋名称、来源＋路径索引。中文检索先用相邻双字与关键词在 SQL 中筛选，再复用只读接口相关性排序。目录规模下采用参数化 LIKE；目前未引入向量模型、额外网络检索或分词服务。

## 更新与一致性

- 登录异步刷新；同一宿主并发 Swagger 请求合并。重启后五分钟内的持久化快照可复用，登录仍主动向云端校验。
- Swagger 使用 If-None-Match，未提供 ETag 时使用 Last-Modified。304 只更新校验时间；200 解析通过后在一个事务中替换该来源的快照和能力行，删除已下线接口。解析或写入失败回滚。无历史表，不保留旧接口版本。
- 五分钟是新鲜度窗口，不是云端变化推送。过期后下次访问刷新，刷新失败不把过期目录用于动作发现或执行。云端不提供条件请求标识时仍需下载完整文档。
- MCP 登录发现后保存当前授权连接的输入、输出 Schema。新增目录检索工具核实会话身份与 MCP profile 一致后才读取该来源；过期时刷新当前连接，结果不能代替实际工具执行时的授权。服务端列表变化仍由原有 MCP manager 管理。
- 定义是可清除重建的缓存，不是授权凭证。业务请求继续经原有权限检查、当前租户身份和人工确认流程执行。

## 模型按需读取

- `yuanshu_api_search` 返回最多二十条摘要（默认八条）、准确路径、operationId、必填参数名称和权限状态；不附完整字段说明。`yuanshu_api_describe` 读取选定 GET 的参数和返回定义，较大定义通过 next_offset 分页，再由 `yuanshu_api_query` 查询业务数据。
- `business_find_service_operations` 返回分页摘要；选定后由既有 `business_describe_service_operation` 获取字段与限制，不改变保存确认规则。
- `yuanshu_mcp_search` 返回分页工具摘要；`yuanshu_mcp_describe` 按工具名提供输入输出定义。实际执行继续使用当前 MCP manager 注册的工具。
- 本次没有移除 MCP manager 原本向模型注册的工具 Schema，也未修改 Harness 的工具调度机制。因此，MCP 工具初始注册造成的上下文开销仍存在；本地库与按需检索主要减少重复发现和目录结果冗余，不宣称消除全部 MCP token 开销。

## 验证边界

使用临时 SQLite、模拟云端目录和真实 Swagger 快照验证事务、删除同步、缓存复用、条件请求、身份隔离与模型输出体积。未用真实员工凭据执行新增/删除业务数据。详情切片为 JSON 文本片段，调用方按 next_offset 继续读取至完整；不把大定义一次灌入模型。

离线基准可在仓库根目录执行 `env -u NODE_OPTIONS ./node_modules/.bin/tsx packages/experimental/yuanshu-platform-core/scripts/benchmark-capability-catalog.ts ../swagger/openapi.json`。当前快照包含 2,344 项操作和 996 项可解析 JSON 读取能力；本机两次内存 SQLite 基准初次索引约 52–74ms，各三十次本地“项目”检索中位约 0.5–0.94ms。默认八条结果的定义摘要由 3,776 字符降至 1,605 字符，减少约 57%。该测试不包含网络、磁盘写入和大模型推理耗时；字符数变化不能直接当作整轮 token 节省比例。

“数据同步”弹窗展示本地数据库连接状态和最近检测时间，支持单独检测。宿主检查业务运行时正在使用的同一 SQLite 连接及两张能力表可读性；未初始化显示“尚未就绪”，读库失败显示“连接异常”，不会因为文件存在就报告成功。单独检测不触发云端 MCP/Swagger 刷新，不向客户端返回数据库文件路径或内部异常。

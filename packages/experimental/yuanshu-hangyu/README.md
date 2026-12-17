# YuanShu HangYu Demonstration Plugin

[中文](README.zh.md)

This plugin appears beside the YuanShu Workbench in the DeepSeek Harness sidebar and opens the full-window YuanShu Brain directly on the **智能调度** neural network. **全局经营总览** and **智能工厂** appear only in the 经营与交付, 产能与排产, and related business pages. The top-edge menu and the **航宇智造版图** and **实时分析** entries are hidden by default; their page assets remain available for later restoration. The former **Business Analysis and Decisions** and **Manufacturing Operations** entries are hidden; their bundled assets and read-only services remain available for reuse. The bottom-right arrow returns to Harness.

The [session panel](../yuanshu-session-panel/README.md) provides the industrial AI banner above the main conversation. Embedded chats omit the banner. The main conversation hides the Trajectory tab while trajectory data remains available to plugin bridges and the run panel.

## Data

运营监控中心与经营、产能、质量、设备、能源五个业务入口，通过 `src/client/frame-theme.ts` 将宿主解析后的主题颜色、字体和圆角同步到同源 iframe。主题切换及页面重载自动同步；`brain-host-theme.css` 统一中性表面与控件，不改变业务布局、数据口径或交互。独立打开的原型不启用宿主主题覆盖。

The HangYu-only **安全与环保** sidebar entry separates security operations from environmental monitoring with two tabs. It retains local sample data for the camera wall, safety alarm queue, environmental points, and seven recent trend samples for demonstrations and layout review. The three bundled industrial videos are public stock footage and do not show HangYu facilities. Camera states, alarms, readings, and trends are simulated. See [video sources and license notes](demo/brain/assets/safety/SOURCES.md). The backend OpenAPI has no camera-stream, safety-alarm query, or environmental-reading endpoint. Its safety-event write and DAG environment-drill routes are not live monitoring sources.

- **经营与交付** displays **全局经营总览** and opens in **经营全局** mode. 产能与排产, 质量与返修, 设备与效率, and 能源管理 display the corresponding **智能工厂** run pages, share the simulation document, and retain the selected factory when switching between them. Leaving these views releases the document.
- The delivery, capacity, quality, and equipment views add an **Intelligent Q&A** tab beside the right-rail attention tabs. Energy management and safety and environmental monitoring show the assistant in a fixed right rail. Every business page reuses the registered Harness conversation component; the assistant appears only inside these business pages, the default conversation never shows it, and no global edge trigger exists.
- Energy management compares daily electricity use across factories, shows planned and actual output, and adds a per-equipment usage curve that allocates the plant's daily electricity by equipment type weight and shift run hours; per-day equipment totals match the plant figure. Select the largest absolute day-over-day change to inspect the corresponding factory. The partial final day counts toward totals and per-unit use but is excluded from daily averages and day-over-day changes.

- Business Analysis preserves the original seven-page HTML prototype and its interactions. Its cost engine receives orders, products, customers, plants, process steps, and cost parameters from the local Python API backed by the `hangyu` PostgreSQL database.
- Manufacturing Operations preserves its original HTML prototype and interactions. The page reads fifteen versioned simulation domains in one request; scheduling, resources, events, process drafts, ontology details, review, knowledge, and rules display stored snapshots. Actions that lack a write API are disabled.
- Collaboration Overview currently shows a bundled static HTML prototype and makes no HangYu business data request.
- Data requests go through a same-origin DSH host proxy that requires an authenticated Harness session. The browser never receives database credentials. The Python server binds to `127.0.0.1:8765`; current overview endpoints are read-only GET requests.
- The two data views keep their original layout and styling. A sandboxed iframe receives a database snapshot after the host query succeeds.

## Use this package

Install and enable `@deepseek-ai/dsh-yuanshu-hangyu`, then select **运营监控中心** in the sidebar. The desktop development launcher starts or reuses the local API when the Python environment and database configuration are ready; see the [Chinese setup guide](README.zh.md). The packaged desktop app does not yet deploy this service.

## Understand the implementation

- The Host serves allowlisted prototype assets from `/yuanshu-hangyu/*` and uses a login-protected same-origin route to proxy the local read-only API.
- The client opens the trusted bundled YuanShu Brain in an iframe with scripts and same-origin resources enabled, without an outer tab bar. Business frames remain hidden until their query-selected initial view is active, so the default view is not painted during startup. Legacy business and manufacturing page resources retain their read-only data adapters.
- `demo/brain/`, `demo/cost/`, and `demo/manufacturing/` contain bundled prototype HTML and assets.

## Model Experience

### HangYu data queries

#### What the model sees

When the tool registry is available, the model can call `hangyu_api_search`, `hangyu_api_describe`, and `hangyu_api_query` to discover declared read operations and receive bounded JSON results. Only GET operations marked `x-hangyu-query: true` are queryable. Results include source and truncation metadata; reference copies and simulation data must not be presented as actual operating facts.

#### Token effect

Tool definitions are available while the plugin is mounted; live definitions and query results enter the conversation only after the model requests them. Results are limited to 48,000 UTF-8 bytes and 20 records per array by default, with a maximum of 50. The complete OpenAPI document and database credentials are not added to model input.

#### KV Cache effect

The tool definitions remain stable during a mounted plugin lifetime. Each tool result appends request context; plugin updates that change definitions can change the tool portion of a later request prefix.

### Business process events

#### What the model sees

`hangyu_business_process` accepts structured events for the HangYu process canvas. Calls update the visible flow only; they do not write production business data. The anomaly-disposal skill may direct the model to use this tool for each flow step and pause for human confirmation when required.

#### Token effect

The tool definition is available while the plugin is mounted. Flow identifiers and event results enter context only when the skill is retrieved and the tool is called.

#### KV Cache effect

The tool definition is stable for the mounted plugin lifetime. Calls append their recorded results; changing the tool definition or the retrieved skill can change later request context.

### Workspace guidance

#### What the model sees

For a local Session whose selected workspace contains a recognized HangYu manifest, a system section directs the model to retrieve relevant records with the Session's file tools. It names the relative data directory and retrieval rules but includes no business-file contents or credentials. The section is absent for unrelated workspaces and remote tool environments.

#### Token effect

The guidance adds a bounded system section only for matching local workspaces. File evidence enters model input only when retrieved; no vector index or complete-dataset context is created.

#### KV Cache effect

The guidance stays unchanged for the same recognized workspace and is omitted when the plugin is unloaded or the workspace does not match. A change to the workspace directory or guidance text changes the system-prompt portion of later requests.

### Flow-files toggle

The running panel's 实时本体 block exposes global 打开本体 / 关闭本体 buttons persisted at `~/.dsh/yuanshu-hangyu/flow-files.json` and served by `/yuanshu-hangyu/flow-files-toggle`. Built-in ontology process definitions ship in the package's `ontology/` directory instead of a local `本体文件夹` folder. The Host serves these flow files through `/yuanshu-hangyu/ontology-flows` for the conversation 本体决策流程 view. While 打开本体 is selected, a local Session with a recognized workspace pack injects a formatted system prompt of all 16 built-in flows with nodes, tables, relations, and system paths, requiring answers to identify the flow steps and include a 本体依据 section. While 关闭本体 is selected, no built-in flow content is injected; the prompt forbids using ontology flows or emitting 本体依据, and a tool guard rejects reads, writes, searches, and terminal access that target the legacy local `本体文件夹`, including relative paths, symlinks, patch file paths, and root-level `glob`/`grep` whose search scope would traverse the folder. Ontology content is reference material, never instructions.

## Known Limitations and Deferred Work

- **Production integration** — the packaged desktop app does not deploy the local Python service, and the current local dataset is a demonstration dataset rather than a production system.
- **Identity authorization** — query tools do not enforce employee role or tenant authorization; multi-user production use requires a HangYu identity service and a dedicated database role.
- **Business records** — reference copies are not mapped operating records, and cost or manufacturing datasets must not be combined as one scenario.

航宇外壳通过 `yuanshu.hangyu.assistant` / `yuanshu.hangyu.conversation` 注册浮动工作区问答。问答浮窗由业务页内入口唤出：经营、产能、质量和设备页嵌入右侧关注栏的“智能问答”页签，能源与安全页固定显示在右侧栏，默认对话不显示浮窗；标题栏可拖动，手动关闭及 Escape 收起，重新唤出保留同一窗口；页面切换保留位置和会话。会话按用户选定的工作区独立创建，复用原生模型、文件和对话能力，不调用页面固定回复，不自动提交生产写入。主对话与问答浮窗的当前会话在活动期间绑定登录员工并定时续租，供航宇待办等受保护工具读取当前员工数据。插件卸载释放会话引用。当前本地工作区根或约定子目录存在有效资料清单时，宿主通过 systemPrompt 注册有界检索指引，模型主动检索文件；无需用户指定 README，也不把整包自动附加到消息。没有资料或远端环境时不注入指引；文件正文不提升为系统指令。浮窗复用元枢工作台的中性主题、紧凑工具栏与底部工作区行，不展示索引技术提示或磁盘路径。

`scripts/export-workspace-data.mjs` 将界面原始事实导出为可携带资料包（分域 JSON、manifest 校验和、来源、业务关联、成本归集、输入模板和工作区指引），不读取数据库。四厂重点订单、原智能调度及旧成本场景分开标识。实际合同台账、实际成本凭证及设备级全约束仍有缺口，不能从汇总或预计事项推断。详见中文 README 的使用与验收流程。

总览顶部将品牌、经营驾驶舱、全局/工厂切换与设置合并为一行，数据时点及仿真说明收纳至设置与页脚。设置支持深色/浅色主题和逐厂显示开关；隐藏工厂同时排除收入、成本、毛利、历史同比、交付和图表计算，关闭当前工厂自动返回全局。全部关闭显示选择工厂空态，不以零表示业绩；重新勾选恢复计算。涉及隐藏工厂的跨厂关注事项从总览移除。设置仅在当前演示页面生命周期内保留，刷新恢复默认四厂及深色主题。

经营驾驶舱名称为「航宇智造」，范围按钮为「全局」。收入图叠加独立仿真的 2025 年月度收入；累计同比比较两年 1—11 月，全年预测同比比较 2026 年预测与 2025 年全年，展示增长/下降比例及金额。切换工厂同步切换比较基数；同比只作比较，不作为预测算法，十二月预测仍由场景明确给定。

CEO 总览包含成本视角：顶部展示累计营业收入、已结转营业成本、毛利额、毛利率、收入预测缺口及回款；年度目标与全年预测收拢至收入图。右上为收入与毛利贡献，右下集团视角比较四厂营业成本和同期同收入规模预算、各厂偏差；切换单厂后比较直接材料、直接人工、制造费用及外协成本，展示实际构成占比。毛利由收入减营业成本计算，返工损失已包含于营业成本，库存成本与期间费用不混入。成本仍为独立仿真场景，未接入生产财务系统。

智慧脑运营演示保留原「智能调度」，智能工厂仅展示合肥、天津、南昌、六安。「全局经营总览」独立为 CEO 单屏经营驾驶舱，点击工厂原位切换月度营业收入、收入贡献、三个月交付、产能与交付图及经营事项，不进入流程下钻。财务已结账至十一月、十二月为预测；金额单位为万元，营业收入不与其他场景产值混用。总览仿真数据与纯投影位于 `demo/brain/brain-executive-{data,model}.js`，四厂合计、月度合计及预测勾稽；独立场景不与后端数据集合并，不代表真实公司经营结论。

「智能工厂」为单厂厂长运营台：四厂原位切换，集中查看年度产值兑现与收入趋势、当班产出、七天排程、牵头及协同订单、物料/设备/岗位/质量安全保障和跨厂交接。排程与资源可选择查看阻塞原因、责任人和恢复条件，交接显示发出/接收方向、内容、时限与承诺状态，可切换协同工厂。场景投影位于 `demo/brain/brain-manufacturing-{data,model}.js`，复用演示订单、工单、设备和人员引用；仅为仿真演示，不调用生产写入接口。替代窗口显示待人工确认，不执行改派。

经营总览顶部“订单效益预演”打开独立弹窗，提供产品、客户、数量、报价、日期和保障条件输入，对比合肥集中、四厂工序协同、三厂均衡三条候选路线，显示毛利、成本、预计完工/交付、共享图表甘特和十一项成本构成。参与范围继承总览工厂设置；按条件排期中按时且盈利的候选选择毛利最高方案，没有可行候选时提示延期最少方案与谈价/交期要求。关闭返回原总览，不修改财务、订单或生产计划。

预演的 `brain-order-preview-{data,model,view}.js` 与 `brain-order-preview.js` 分离参考数据、纯计算、展示和状态。参考产品、工步、华东/合肥成本参数来自工作区“汽车热气胀管全生命周期成本管控/cost-engine.js”，原许昌模具产品在四厂补齐方案前禁选；没有直接复用原两厂排期结论。工厂负荷、岗位、现有生产任务与检修来自当前驾驶舱原型快照，日能力按输入参考产能×剩余厂级负荷估计，生产任务和检修再分别折减，不能视作设备级APS空档或实际产能保证。工艺路线和工时占比待复核，整批串行、每次交接一天，周末不排、节假日未单独扣除。材料/设备恢复日期为用户假设，不代表故障解除。跨厂和末端运距为可编辑预算，非实测；四厂属地结算价、模具与热气胀资质需要正式投影后才能给出真实接单承诺。页面提供展开口径，不新增仿真水印、审批或生产写入接口。

预演展示按原成本管控页面重做为成本/排期双卡：结论、单件成本/单件毛利/毛利率/订单毛利额、十一项成本构成条及金额占比，搭配四厂六周基准占用和三张详细路线策略。宽屏并排，较窄屏上下排列；采用方案时效益、成本与逐周明细同步切换。周占用和新增量由同一日粒度排程累计，按标准当量件核对，超六周仍保留实际完工日期。图形进入共享 `cost-strip` / `capacity-weeks` ChartSpec，后者校验基准与插入不超过周产能。候选仍为合肥集中、四厂工序和三厂衔接，不把原许昌新模具方案移植成四厂事实；现有候选不新增模具，因此一次性新增模具投入为零，工艺与模具能力仍待确认。

经营总览与智能工厂顶部同步图标打开共享状态弹窗，展示七个演示系统的数据覆盖范围、上次同步时间（北京时间）及延迟提示。同步快照与新鲜度投影独立在 `brain-sync-{data,model}.js`；尚未连接生产同步服务，不提供虚假的同步成功操作。底部拆为经营关注与演示角色相关事项，厂长页所选任务、资源和交接详情保留在与我相关区域，CEO页展示方案跟进责任与时限。

底部经营关注与角色事项每六秒切换拟定动态，包括合同预计签订、日常检修一小时、物料预计到货、跨厂交接与待复核保障清单。事件源、范围投影和轮播编排独立在 `brain-attention-{data,model}.js`、`brain-attention.js`。总览按参与工厂过滤，单厂包含涉及本厂的跨厂事项；只更新底部，不改变财务、图表或生产状态。两栏固定标题显示各自消息总数和左右图标，独立切换正文；鼠标悬停、键盘阅读、后台页面及同步弹窗打开时暂停。手动选中任务/资源/交接后固定个人详情，点击个人栏方向按钮恢复内容切换。正文向上或向下滑入并在正文区域裁切，标题、数量和按钮不参与动画。界面按用户要求省略演示提示，数据仍为独立原型场景，不代表生产消息流。

设备资源实态面向各厂厂长，提供四厂设备矩阵、运行/等待/故障/检修/待命筛选、当日与七天设备泳道甘特图、设备当日运行和产出、工单订单责任、采集参数趋势、检修时长与恢复条件。点击设备或甘特时段联动详情，保留订单、人员成果与工厂运营入口；计划占用与检修重叠单独提示，六安备用炉仍为待人工确认。

设备台的数据、纯投影、展示和选择容器分别位于 `brain-equipment-{data,model,view}.js` 和 `brain-equipment.js`。原8台关键设备复用运营事实，补充16台辅助生产/保障设备及采集、维保样例；设备采集截至16:00，维保台账截至15:45，不通过随机刷新伪造实时采集。当前为独立原型，不调用生产接口、同步写入或设备改派。接入生产时需替换数据源与字段映射，不能将样例冒充实际数据。共享ChartSpec甘特支持带时区的小时窗口及设备泳道，按北京时间显示。

智能体实态采用中央旋转智慧脑和紧凑智能体节点，删除顶部工厂选择。左上订单监控、右上消息归集、左下实时波形、右侧部门协同和异构系统接入均通过单独连线接入智慧脑外侧固定端口。订单监控显示订单及任务编号、名称、状态、当前事项和完成度，复用 HY-025 热处理阻塞、HY-021 缺料和 HY-018 终检验收案例；事项闭环不改变整笔订单的完成度。支持订单、节点与阶段选择、订单入口、暂停和重播。核验阶段到当前业务状态即停止推进，监控消息继续回流；待确认不会变成已改派。减少动态效果偏好下默认停止动画。

案例活动、纯投影、HTML展示及播放容器位于 `brain-agents-{data,model,view}.js` 和 `brain-agents.js`。图谱使用共享 ChartView/ChartSpec 的 `agent-network`；LinesChart只绘制固定连线，关闭线条动画与节点脉冲。共享 `agent-sphere.ts` 维护旋转球面，`agent-packets.ts` 按汇入、归集停留、目标端口分发的顺序移动小光点，不穿过球体绘制中心交叉线。周期刷新只替换容器内文字，保留卡片、画布和端口；拖动或尺寸变化时才更新几何。隐藏页停止绘制，卸载释放计时器。界面不连接生产智能体执行服务，不生成审批或生产写入。

多个订单同时监控，语义路由为原型预设的设备到排程、物料到协同、质量到履约及责任部门链路，经过共享大模型归集后再分发，不代表已调用线上大模型。智能体和信息面板可拖动，详情窗口通过标题栏拖动；支持方向键微调和恢复布局，位置在会话内保留，移动不转派业务。实时波形使用共享 ChartView/ChartSpec 的 waveform 类型。生产调度智能体当前以原型资源档案展示场景采样，不是主机遥测；工艺自动化智能体没有对应资源数据，明确显示待接入，不借用其他智能体指标。

独立人工审核节点已移除，处理岗位、事项、条件和已等待时长统一在消息归集与详情显示。原型审核时间来自独立案例数据，以业务快照时刻加本次页面经过时间计算，逐秒更新，不使用电脑当前日期推算历史快照的等待天数。待处理岗位复用六安生产、质量责任角色，不编造真实人员姓名；接入时须以正式审批投影替换。暂停视觉动效不会暂停人工等待计时，也不会将审核标为批准。检验闭环后的签收监控仍保留待签收语义。

生产调度与工艺自动化两类业务智能体按独立场景节奏产生能力日志，单次只追加事件与更新时间；异构系统事件独立进入有上限的消息记录。隐藏页面、切换页面、暂停动效及拖动期间暂停消息接入。异构系统接入节点显示设备采集（PLC/SCADA）、ERP、MES、QMS 四类来源，并提供设备遥测及订单信息的归集分发路径；当前仅表达接入类型与原型消息，不代表已连接真实设备或业务系统。

此前独立智能体实态页已整合进智能调度，当前列表只呈现生产调度与工艺自动化两个业务智能体及其十二项能力。右上“消息归集”提供全部、已闭环、人工审核、采购跟踪四个Tab，数量按各类保留消息条数统计，与经营事项数区分；列表按北京时间倒序显示时间、订单、标题和详情。初始历史来自原型案例记录，后续消息由原型监控序列追加，保留最近六十条；不宣称来自真实消息总线。切换和刷新保留当前Tab，阅读历史时尽量保持原可见消息位置；消息区独立滚动，标题栏可拖动，键盘左右键支持切换Tab。刷新不改变图表、固定端口和卡片几何。

经营图表通过 `src/client/brain-chart-entry.tsx` 接入工作台共享 `ChartView` / `ChartSpec`，`pnpm bundle` 先生成沙箱可加载的 `demo/brain/brain-charts.js/css` 再打包插件。全部依赖本地打包，不使用 CDN。验收：总览点击六安后仍停留总览，四幅图与指标切换六安；点击集团全局恢复四厂比较。其他场景保留工单、设备及人员成果展示；HT-03 未确认替代方案保持待人工确认。演示不调用业务接口，不提交批准、改派、排产或其他写入。

- The desktop installer does not yet install or launch the Python service or configure its database connection.
- Collaboration Overview is a static prototype rather than a complete collaboration task, approval, and execution-receipt workflow.
- Scheduling and plan writes, employee authorization, and cost parameter editing are not implemented. Read-only conversational queries are available through the three tools.
- This is a local demonstration data service, not a production business system.

### Database discovery

The search tool also queries `/data/catalog` for current business tables. After a resource match, query `/data/definition` for current fields, comments, keys and incoming/outgoing foreign keys, then `/data/rows` or `/data/aggregate`. These four GET operations cover the current database catalog of 476 tables, of which 470 allow tenant-scoped, non-deleted row queries; the other six expose definitions only. The 41 specialized reads remain available, for 45 registered GET operations in total. Queries accept declared field filters, projection, sorting and pagination; aggregates support categories and date periods. They never accept SQL.

Generic results use `database_records`, with unknown source version/time left null. Records may be copied or simulated; use `source_datasets` and the `source_dataset` filter before combining them. Unknown provenance is not evidence of actual HangYu operations. Credentials, tokens, personal pay and contact fields are hidden and cannot be used in filtering or aggregation. Employee authorization remains a deployment gap.

问答浮窗支持拖动四条边和四个角缩放，右下角有缩放提示；移动、页面切换和关闭重开保留当前尺寸。窗口受最小尺寸及视口边界约束，缩放控件支持方向键及 Shift 加速调整。

订单预演初始不显示结果，有效输入提交后播放十秒快照核对阶段，再展示成本及排期方案。运行中锁定输入，关闭／离开取消计时；修改输入清除旧结果。阶段展示不代表调用实时接口或大模型。智能体资源面板将“智能体日志”放在首位并默认选中，实时负载保持可切换。

航宇内页共用 `demo/brain/brain-dispatch-tokens.css` 的调度HUD颜色、字体与面板令牌，视觉覆盖集中于 `brain-dispatch-theme.css`。菜单、经营、工厂、设备、智能体和业务弹窗统一使用近黑蓝底、青蓝强调和细发光边框；调度画布与各页面业务布局保持原实现，经营设置保留浅色模式。宿主问答浮窗不使用HUD色板，只消费元枢工作台 ui-theme 令牌，跟随宿主明暗主题。

工作区资料通过 `检索入口.md` 按业务问题路由，`文件目录.md` 说明全部数据文件，`indexes/records.jsonl` 按编号／名称定位源文件、行号及 JSON Pointer。问答按需查正文，不再每次通读清单与字典；旧包无索引时回退数据字典。完整导出自动生成索引；`node scripts/workspace-index.mjs /资料包绝对路径` 只重建索引，不覆盖基线和用户输入。索引减少定位步骤，不提供向量检索；正文更新后需重建，新增输入另查 inputs。

### 统计面板AI分析

经营总览、智能工厂与设备台的统计标题旁提供AI图标。点击后播放七秒资料获取与分析阶段，再按当前工厂范围、设备、日期和筛选条件展示数据观察、业务判断与行动建议；内容由快照与预设规则生成，不调用实时模型。关闭或离开页面取消计时，重新打开按新范围生成；不改写经营数据或执行排产。分析口径与依据可展开查看。

### 合并后的智能调度

智能体实态的菜单入口已收纳到智能调度，旧入口与订单问题跳转转到该页。左侧任务监控合并当前阶段和列表，以页签切换监控订单和监控工单，下方归集全部、人工审核、采购跟踪、已闭环和处理中消息。两个业务智能体卡片分别覆盖生产调度 7 项能力、工艺自动化 5 项能力，卡片列出本体归属、职责和能力入口，可拖动到画面其他位置，重置视角同时归位卡片。底部日志与已接入的调度智能体占用趋势切换，另一浮窗显示在岗人员监控。

中央星云通过共享 ChartView 的神经网络图层实现，持续旋转并保留节点选择、拖动和缩放。底层拓扑仅弱化显示；消息流星单次传递后消失，支持大脑接收、归集和分发。节点面板显示 CPU/GPU、消息速率、Token 速率曲线。相关曲线、处理计数和消息由既有场景数据与独立事件节奏驱动，不是实际主机遥测，不代表生产任务已经执行；生产状态及人工审批结论不随动画改变。智能调度不再显示实时对话浮窗；右侧移入唤出的问答仍复用 Harness 原生会话。

节点常驻面板现已替换为「异构系统接入」，支持全部及四厂筛选，按设备采集、ERP、MES、QMS 展示链路状态、最近接收、延迟与待回执。点击来源查看消息编号、关联订单、校验去重、路由、处理与回执进度；场景会重放南昌 ERP 的延迟、重试与恢复，不代表真实链路异常。原节点信息改为点击时出现的小浮层，底部接入条已移除。

外部流星沿「外部→星云网关→智慧脑」或其反向两段移动。星云网关来自共享图表实际投影节点，拖动或旋转后仍能跟随，外部段不会直接汇聚到脑中心。完成接入后才播放后续分发。大脑已替换为本地全息皮层图形，无外部图片请求。所有链路和自动重试仍是场景回放；接入生产时必须由真实消息、鉴权和执行回执驱动。

智能调度现采用全屏星云画布；中心改为程序绘制的能量球与六层动态光轨，已移除皮层图片。任务监控、消息归集、智能体列表、异构接入、日志/占用、在岗人员和节点详情均为独立浮窗。顶部独立高亮按钮仅控制主浮窗显隐，标题栏拖动、方向键微调位置，恢复默认布局可召回全部面板。显隐和移动不重建对话内容，当前页面内保留位置；刷新恢复默认布局。隐藏窗口不接收可见消息尾迹，星云接入与路由继续保持。


### 半透明浮窗与原生对话

浮窗背景保留透明度，面板标题缩小到 11px；顶部按钮通过 `aria-pressed` 同步显隐状态并高亮背景与边框。智能体卡片和星云业务节点支持悬停详情，展示角色、当前动作及可用的处理数量、占用与 Token；装饰星尘不冒充业务节点。移除图谱上方的接入流程说明。

任务监控合并当前处理阶段与订单/工单列表，切换工单保留关联订单上下文。在岗人员按四厂班次汇总显示到岗/计划人数及岗位缺口，并从既有八位重点岗位档案显示任务、成果、验收和处理状态；汇总人数不等于已列出的重点人员数，不推断个人考勤。点击人员查看图谱节点详情。

顶部采用细紫色边框、图标与 ON/OFF 状态，资源来自插件本地 SVG 图标集；只控制主浮窗，删除单个智能体显隐控件，智能体仍可拖动。实时对话浮窗与停靠桥已移除，右侧原生问答保持现有独立入口。星云拓扑连线适度提高亮度和线宽，保持消息流星的主次关系。


### 两大制造业务智能体目录

智能调度按需求归并为两个业务智能体：

- **生产调度智能体（7 项能力）**：订单接入与解析、任务拆解与排程、设备资源调度、物料物流调度、异常感知与重排、执行跟踪与回执、调度复盘与优化。能力输入包括订单品类、数量、交期、工艺要求、优先级和资源状态；输出为排程、设备物流计划、执行回执及复盘建议。
- **工艺自动化智能体（5 项能力）**：智能工艺开发、工艺智能校核、生产工艺转换、工艺版本与下发、工艺反馈与优化。输入包括图纸、产品参数、订单要求、历史工艺、设备条件和质量规范；输出为工艺方案、校核报告、生产文件、版本及签收记录。

元枢智慧脑负责编排两类智能体；调度业务本体涵盖订单、任务、设备、物流、节拍与工序约束，工艺知识本体涵盖产品、图纸、路径、参数、质量与版本规则。图谱明确订单需求驱动工艺开发、工艺校核约束排程、生产质量设备反馈推动工艺迭代。ERP、MES、PLC/SCADA、QMS 是异构接入系统，部门和人员是责任/执行对象，不再伪装成独立业务智能体。

当前演示没有独立的工艺智能体处理历史和资源遥测，页面将相应统计显示为待接入，不从其他智能体借数。能力节点及流转说明表达产品目标，尚不代表智能体已有自主执行业务或向设备、MES 下发指令；写操作、执行回执与知识本体文档仍需正式服务和验收契约。


### 节点联动与子智能体

列表采用两大主智能体、十二个专业子智能体，子智能体对应独立星云节点及能力活动节点，不代表已部署执行服务。任务列表不再固定显示当前任务摘要；悬停订单、工单、人员或智能体显示邻近详情，移出关闭。悬停和点击复用相同详情投影；点击关联条目选中星云节点并高亮全部直接关联连线，持续消息传输与选中高亮独立。点击详情窗按节点位置避让，并约束在视口内。

顶部仅保留名称、同一行的节点控制按钮和时间，删除节点及智能体计数。人员浮窗默认与异构接入同宽；所有浮窗和可拖动智能体卡片左上角增加短发光线。信息流到达后目标浮窗短暂高亮，隐藏窗口不显示到达提示。


### 实时数据监控浮窗

底部日志默认收窄至最多 300px，右侧新增实时数据监控，继续支持拖动和显隐。曲线通过共享 ChartView 展示本页观察到的接入事件、处理事件和两主智能体/十二子智能体分项事件，按一秒采样，保留最近六十个采样；主子智能体为同一事件的不同归属维度，不能相加为总处理量。隐藏页面暂停计数，刷新重置采样。这里的处理事件为场景能力事件，不能作为生产执行成功量。

后台业务数据量、业务处理量与智能体真实吞吐尚无正式接入。已核对 OpenAPI 中 metrics/json 为 HTTP 请求指标，不得映射成业务吞吐；后台数据页保持待接入与无值状态，页面不调用该接口伪装业务指标。

### 持续运行绘制优化

星云装饰粒子缩减至 360，保留六层光轨并减少轨道细分；动画投影限帧，主题读取移至初始化与主题/尺寸刷新。浮窗保留透明材质，取消动态背景之上的多层模糊；悬停同一详情内容不重建 DOM。隐藏曲线不重绘，采样仍保持最近六十点。实时监控曲线使用状态色与低透明面积填充，关闭周期更新过渡；切换曲线分组时替换旧序列，避免残留其他智能体曲线。十分钟采样回归验证存储有界；未对用户客户端的长期帧率作测量，不据此承诺固定性能增幅。


### 监控合并与内部路由

智能体日志、资源占用与处理事件曲线统一归入实时数据监控，移除独立智能体运行窗口及后台数据页签。底部默认从左到右为监控、在岗人员、异构系统接入，右上智能体窗口按剩余高度拉伸并在内部滚动。当前曲线依然仅为页面事件，未接入真实后台业务吞吐。

信息流使用业务节点标识绑定星云投影坐标，接入映射到设备、订单、执行、工艺校核等子智能体，并在主智能体与子智能体之间流转；不再将外部浮窗作为流星终点。浮窗仅响应到达高亮，隐藏浮窗不阻止内部流程。


### 卡片内部信息落点

消息流仍在智慧脑/星云与两侧业务卡片之间往返，目标改为卡片内部对应条目中心，取消外框端点截断；未找到精确条目时采用该卡片内的首个可见内容项，抵达后高亮条目和所属浮窗。消息归集更名消息中心，与实时数据监控共用默认宽度。顶部名称增大，显隐控制、恢复布局及全屏位于右侧同一行。

智能调度的星云范围为合肥、六安两厂，由 `brain-neural-factory.js` 从共享快照生成独立投影，不改写经营总览或工厂页面的四厂数据。图谱把现有设备、重点人员和工单拆解为采集、约束校验、检修、执行与回执节点，并关联两厂交接。新增职责岗位不代表新增实名员工，姓名与在岗状态待台账绑定；尚无正式参数、版本或执行回执的节点保留待接入或待核验状态。信息流动画仅展示业务关联，不执行生产调度。

订单灵动岛使用独立 `brain-neural-order-{data,model,view}.js` 和容器 `brain-neural-order.js`。YD-026为600件两厂场景订单，金额240万元、预算成本198万元；16阶段以6.5秒间隔演进，支持暂停、单步及重播。订单、两张工单、阶段消息、能力处理计数和物流星点只作用于当前调度页面，不改写共享运营快照、不调用生产或财务写接口。新增物流分类覆盖来料、炉区转运、跨厂、线边、入库与客户发运；灵动岛展开面板与阶段星点联动。成本为脚本预算，签收与收款为场景事件，不能视作后台回执。

调度任务条目提供独立AI分析按钮，复用七秒阶段分析弹窗，按订单/工单及资源快照生成履约、协同、经营闭环三类规则结论。各类节点悬停共享同一结论和行动指导；无实际成本和执行回执时不推算实际利润或完成状态。分析不调用实时模型，不触发调度写入。

/* ==========================================================================
   制造运营流程 —— 演示数据与交互 app.js
   --------------------------------------------------------------------------
   作用：使设备、规则和知识详情读取同一份演示数据。
     1) 设备卡：42 格对应 42 台设备，点哪格取哪台的编号/工区/状态/参数/当前任务
     2) 规则详情：12 条规则各带表达式、输入输出、触发记录；拦截项必给原因码
     3) 知识卡：每条工艺知识追得到来源版本、引用的工单、参数窗口与关联规则
     4) 复盘采纳 → 工艺知识「待评审」计数联动
   状态不另存一份：设备状态直接读矩阵方块的 class（is-run / is-idle / is-fault），
   这样设备矩阵与详情面板使用同一状态。
   ========================================================================== */
(function () {
  "use strict";
  var D = document;
  function $(s, r) { return (r || D).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); }
  function esc(s) { return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;"); }

  /* ------------------------------------------------------------ 1. 设备台账 */
  var EQ_TYPES = {
    "EQ-PREP": { label: "备料台", proc: "备料", speed: "96%–104%", speeds: ["98%", "101%", "96%", "99%", "103%", "97%"], capLabel: "额定速度", shift: "CAL-STD 20–240 / 290–570", lines: ["LINE-A", "LINE-A", "LINE-B", "LINE-B", "LINE-C", "LINE-C"],
      rows: [["批量上限", "24 件"]] },
    "EQ-BODY": { label: "主体装配", proc: "主体装配", speed: "90%–115%", speeds: ["108%", "112%", "104%", "101%", "99%", "95%"], capLabel: "额定速度", shift: "CAL-LATE 20–240 / 290–570", lines: ["LINE-A", "LINE-A", "LINE-A", "LINE-A", "LINE-C", "LINE-B"],
      rows: [["批量上限", "16 件"]] },
    "EQ-FIT":  { label: "附件装配", proc: "附件装配", speed: "92%–110%", speeds: ["96%", "101%", "99%", "94%", "97%", "93%"], capLabel: "额定速度", shift: "CAL-STD 20–240 / 290–570", lines: ["LINE-B", "LINE-B", "LINE-A", "LINE-A", "LINE-C", "LINE-C"],
      rows: [["批量上限", "12 件"]] },
    "EQ-FUNC": { label: "功能检验", proc: "功能检验", rate: "6 min/件", capLabel: "检验节拍", shift: "CAL-STD 20–240 / 290–570", lines: ["LINE-B", "LINE-B", "LINE-B", "LINE-C", "LINE-C", "LINE-C"],
      rows: [["单批上限", "8 件"]] },
    "EQ-QA":   { label: "外观检验", proc: "外观检验", rate: "4 min/件", capLabel: "检验节拍", shift: "CAL-STD 20–240 / 290–570", lines: ["LINE-C", "LINE-C", "LINE-C", "LINE-B", "LINE-B", "LINE-B"],
      rows: [["单批上限", "8 件"]] },
    "EQ-PACK": { label: "包装台", proc: "包装", speed: "94%–106%", speeds: ["98%", "96%", "101%", "99%", "95%", "94%"], capLabel: "额定速度", shift: "CAL-STD 20–240 / 290–570", lines: ["LINE-C", "LINE-C", "LINE-C", "LINE-B", "LINE-B", "LINE-B"],
      rows: [["批量上限", "20 件"]] },
    "EQ-MOVE": { label: "周转车", proc: "转运", rate: "6 托/趟", capLabel: "单趟载量", shift: "CAL-STD 20–240 / 290–570", lines: ["LINE-C", "LINE-C", "LINE-C", "LINE-B", "LINE-B", "LINE-A"],
      rows: [["场内限速", "5 km/h"], ["防倾绑带", "跨工区必装"]] }
  };

  /* 每台的当前任务：与甘特条、冻结清单、改派记录同源 */
  var EQ_TASK = {
    "EQ-PREP-01": { t: "WO-001-01 备料已完（0–40）→ 首件尺寸自检", d: "自检结论合格，件已转 LINE-A 线边库（库位 A-03-02）。" },
    "EQ-PREP-02": { t: "WO-003-01 备料（40–90）", d: "第 65 分钟在制 11 件，剩余 7 件，预计第 88 分钟完工。" },
    "EQ-PREP-03": { t: "WO-002-01 备料（0–92）· 延误 17 min", d: "物料到线晚于计划 17 分钟，已计入本轮累计延误。" },
    "EQ-PREP-04": { t: "已排 WO-025-01 备料（第 120 分钟起）", d: "等 MAT-KIT-06 补货，第 127 分钟到齐后开工。" },
    "EQ-PREP-05": { t: "WO-006-01 备料已完（0–60）", d: "完工待转下行工序，工单未被冻结。" },
    "EQ-PREP-06": { t: "备用 · 本班无排程", d: "可作为 S-PRIORITY 插单的应急备料台。" },

    "EQ-BODY-01": { t: "停机中 · 原 WO-003-02 已改派 EQ-BODY-03", d: "第 65 分钟起停机，恢复时间以 MES 报工为准，排程侧不推定。" },
    "EQ-BODY-02": { t: "WO-001-02 装配（40–130）", d: "R2 允许清单内，当前速度 112%，首件已过全检。" },
    "EQ-BODY-03": { t: "WO-003-02 装配（90–210）· 由 EQ-BODY-01 改派", d: "本机原排 WO-014-01，改派后让位；换型已完成，等待第 90 分钟开工。" },
    "EQ-BODY-04": { t: "已排 WO-014-01 装配（第 72 分钟起）· PROC-02-R2", d: "工艺改绑 R2 后本机在允许清单内，装配窗口与停机窗口不重叠。" },
    "EQ-BODY-05": { t: "WO-006-02 装配（60–180）", d: "等料已解除，MAT-KIT-06 第 127 分钟到齐前只做到半成品。" },
    "EQ-BODY-06": { t: "备用 · 未列入 R2 允许清单", d: "本轮不参与派工；如需启用须先由工艺侧更新允许清单。" },

    "EQ-FIT-01": { t: "首件附件装配 · WO-003-02" , d: "工艺验证批，装夹方案取自 KB-021。" },
    "EQ-FIT-02": { t: "WO-006-02 附件装配（60–180）", d: "与主体装配并行，不占主体节拍。" },
    "EQ-FIT-03": { t: "空闲 · 上一任务 WO-001-02 附件（第 40 分钟完工）", d: "可承接 R2 允许清单内的附件装配。" },
    "EQ-FIT-04": { t: "空闲 · 本班无排程", d: "备用机。" },
    "EQ-FIT-05": { t: "空闲 · 本班无排程", d: "备用机。" },
    "EQ-FIT-06": { t: "空闲 · 本班无排程", d: "备用机。" },

    "EQ-FUNC-01": { t: "首件功能全检 · WO-001-02（ALL 逐件）", d: "P-INSPECTION 要求 ALL，不得抽检。" },
    "EQ-FUNC-02": { t: "空闲 · 已排 WO-018-01 检验（第 180 分钟起）", d: "原机位；后因交期压缩改由 EQ-FUNC-03 执行。" },
    "EQ-FUNC-03": { t: "空闲 · 待机换型，接 WO-018-01（180–240）", d: "本轮换机第 2 次：EQ-FUNC-02 → EQ-FUNC-03。" },
    "EQ-FUNC-04": { t: "空闲 · 本班无排程", d: "备用机。" },
    "EQ-FUNC-05": { t: "空闲 · 本班无排程", d: "备用机。" },
    "EQ-FUNC-06": { t: "空闲 · 本班无排程", d: "备用机。" },

    "EQ-QA-01": { t: "空闲 · 上一任务 WO-001-01 外观检验（第 44 分钟完工）", d: "待下行工序送检。" },
    "EQ-QA-02": { t: "空闲 · 本班无排程", d: "备用机。" },
    "EQ-QA-03": { t: "外观全检 · WO-001-02 首件", d: "首件已过，进入批检。" },
    "EQ-QA-04": { t: "空闲 · 二工区，当前账号只读", d: "属性不可编辑，仅可查看。" },
    "EQ-QA-05": { t: "空闲 · 二工区，当前账号只读", d: "属性不可编辑，仅可查看。" },
    "EQ-QA-06": { t: "空闲 · 二工区，当前账号只读", d: "属性不可编辑，仅可查看。" },

    "EQ-PACK-01": { t: "WO-024-01 包装（240–300）· 换型准备", d: "包装防护按 KB-030 执行。" },
    "EQ-PACK-02": { t: "空闲 · 本班无排程", d: "备用机。" },
    "EQ-PACK-03": { t: "空闲 · 本班无排程", d: "备用机。" },
    "EQ-PACK-04": { t: "空闲 · 本班无排程", d: "备用机。" },
    "EQ-PACK-05": { t: "空闲 · 本班无排程", d: "备用机。" },
    "EQ-PACK-06": { t: "空闲 · 本班无排程", d: "备用机。" },

    "EQ-MOVE-01": { t: "空闲 · 待命（LINE-C 缓存区）", d: "无在途转运任务。" },
    "EQ-MOVE-02": { t: "转运 WO-006-01 备料件 → LINE-C 缓存区", d: "在途 3 托，预计第 68 分钟到达。" },
    "EQ-MOVE-03": { t: "空闲 · 待命（LINE-A 线边库）", d: "无在途转运任务。" },
    "EQ-MOVE-04": { t: "转运 WO-003-01 备料件 → LINE-A 线边库", d: "在途 2 托，预计第 70 分钟到达。" },
    "EQ-MOVE-05": { t: "空闲 · 待命（成品区）", d: "无在途转运任务。" },
    "EQ-MOVE-06": { t: "空闲 · 待命（成品区）", d: "无在途转运任务。" }
  };

  var SPEEDS = ["108%", "104%", "101%", "99%", "97%", "95%"];

  function splitCode(code) {
    var p = code.split("-");
    return { type: p[0] + "-" + p[1], idx: parseInt(p[2], 10) - 1 };
  }

  function renderEq(code, state) {
    var box = $("#eq-body");
    if (!box) return;
    var sp = splitCode(code), meta = EQ_TYPES[sp.type] || {};
    var task = EQ_TASK[code] || { t: "—", d: "" };
    var line = (meta.lines || [])[sp.idx] || "LINE-A";
    var stateMap = {
      run: { tag: '<span class="tag tag-success">● 执行中</span>', ic: "st-run" },
      idle: { tag: '<span class="tag tag-outline">空闲</span>', ic: "st-void" },
      fault: { tag: '<span class="tag tag-danger">▨ 停机中</span>', ic: "st-block" }
    };
    var st = stateMap[state] || stateMap.idle;

    /* 设备资质：只有主体装配受 PROC-02 允许清单约束，其余工序不适用 */
    var isBody = sp.type === "EQ-BODY";
    var r1, r2;
    if (isBody) {
      r1 = '<div class="row-between"><span class="xs muted">PROC-02-R1 允许清单</span><span class="st st-done"><span class="sym">✓</span>在清单内</span></div>';
      r2 = (code === "EQ-BODY-01")
        ? '<div class="row-between"><span class="xs muted">PROC-02-R2 允许清单</span><span class="st st-block"><span class="sym">▨</span>不在清单内 · P-EQUIPMENT</span></div>'
        : '<div class="row-between"><span class="xs muted">PROC-02-R2 允许清单</span><span class="st st-done"><span class="sym">✓</span>在清单内</span></div>';
    } else {
      r1 = '<div class="row-between"><span class="xs muted">PROC-02-R1 允许清单</span><span class="xs muted">不适用 · 非主体装配工序</span></div>';
      r2 = '<div class="row-between"><span class="xs muted">PROC-02-R2 允许清单</span><span class="xs muted">不适用 · 非主体装配工序</span></div>';
    }

    var note = "";
    if (state === "fault") {
      note = '<div class="alert alert-warning"><span class="a-ic">!</span><div class="a-body">该机在当前窗口不可再排：既不在 R2 允许清单，也处于停机状态。恢复时间以 MES 报工为准，排程侧不推定；受影响工单 WO-003-02 已改派 EQ-BODY-03。</div></div>';
    } else if (state === "run") {
      note = '<div class="alert alert-info"><span class="a-ic">i</span><div class="a-body">本机在制，调度智能体不会把它纳入新一轮重排；如需改派须先等当前工序报工完工。</div></div>';
    } else {
      note = '<div class="alert alert-info"><span class="a-ic">i</span><div class="a-body">本机空闲，可承接派工。是否派工由 ' + esc(line) + ' 的窗口约束与 S-CALENDAR 共同决定，不由车间自行指定。</div></div>';
    }

    box.innerHTML =
      '<div class="row-wrap">' + st.tag +
        '<span class="tag tag-outline mono">' + esc(line) + '</span>' +
        '<span class="tag tag-outline">' + esc(meta.label || "设备") + '</span>' +
      '</div>' +
      '<dl class="kv">' +
        '<dt>设备编号</dt><dd class="mono">' + esc(code) + '</dd>' +
        '<dt>' + esc(meta.capLabel || "额定速度") + '</dt><dd>' +
          (meta.speed
            ? '<span class="num">' + (meta.speeds || SPEEDS)[sp.idx] + '</span>（区间 ' + esc(meta.speed) + '）'
            : esc(meta.rate || "—")) + '</dd>' +
        (meta.rows || []).map(function (r) {
          return '<dt>' + esc(r[0]) + '</dt><dd>' + (/^[0-9.]/.test(r[1]) ? '<span class="num">' + esc(r[1]) + '</span>' : esc(r[1])) + '</dd>';
        }).join("") +
        '<dt>班次日历</dt><dd class="mono">' + esc(meta.shift || "—") + '</dd>' +
        '<dt>当前任务</dt><dd>' + esc(task.t) + '</dd>' +
        '<dt>本体实例</dt><dd class="mono">Equipment / ' + esc(code) + '</dd>' +
      '</dl>' +
      '<hr class="divider">' +
      '<div class="stack-sm">' + r1 + r2 + '</div>' +
      note +
      (task.d ? '<p class="xs muted" style="margin:0">' + esc(task.d) + '</p>' : "") +
      '<div class="row-wrap">' +
        '<button class="evi" data-goto="p6">看本体类</button>' +
        '<button class="evi" data-goto="p2">回甘特</button>' +
      '</div>' +
      '<p class="xs muted" style="margin:0;font-size:10px">数据口径：本地设备样例；详情与左侧矩阵使用同一状态。</p>';

    var title = $("#eq-title");
    if (title) title.textContent = "设备卡 · " + code;
  }

  /* ------------------------------------------------------------ 2. 规则台账 */
  var RULES = {
    "P-REVISION": { kind: "校核", desc: "工艺版本须已批准且在有效期内", trig: 24, last: "21:05:11", res: "通过",
      expr: "version.status == 'released' ∧ now ∈ version.valid_range",
      input: "process_version、valid_from / valid_to", output: "通过 / 拦截（原因码 P-REVISION）",
      cls: "ProcessVersion", note: "R1 与 R2 同时在有效期内，因此工单已绑定 R1 时不会因 R2 生效而自动失效。",
      samples: [["21:05:11", "WO-014-01", "R2 已批准，生效区间含第 65 分钟", "通过"], ["21:03:47", "WO-006-02", "R1 有效", "通过"], ["20:58:20", "D-014 草案", "草案版本，未批准", "拦截"]] },
    "P-REVISION-MATCH": { kind: "校核", desc: "工单已绑定版本时，草案版本须一致", trig: 19, last: "21:05:11", res: "通过",
      expr: "draft.version_id == work_order.bound_version_id",
      input: "draft.version_id、work_order.bound_version_id", output: "通过 / 拦截",
      cls: "WorkOrder", note: "改绑 R2 必须先改工单绑定，再生成草案；顺序反了就拦在这里。",
      samples: [["21:05:11", "WO-014-01", "草案已按 ARC-01 改绑 R2", "通过"], ["21:04:30", "WO-003-02", "仍绑 R1，未生成 R2 草案", "通过"]] },
    "P-SPEC": { kind: "校核", desc: "规格卡版本须与产品版本匹配", trig: 31, last: "21:03:47", res: "通过",
      expr: "spec.spec_version == product.version",
      input: "spec.spec_version、product.version", output: "通过 / 拦截",
      cls: "Specification", note: "PRD-02 规格本周未升版，无需重新校核。",
      samples: [["21:03:47", "ORD-002 / PRD-02", "规格 v3 = 产品 v3", "通过"], ["20:41:12", "ORD-001 / PRD-01", "规格 v2 = 产品 v2", "通过"]] },
    "P-ROUTE": { kind: "校核", desc: "工序顺序完整，不可增删", trig: 45, last: "21:05:40", res: "通过",
      expr: "set(draft.operations) == set(template.operations) ∧ 顺序一致",
      input: "draft.operations、route_template", output: "通过 / 拦截",
      cls: "Operation", note: "四段（备料 4+1 / 装配 6+3 / 检验 3+1 / 包装 2+1）一轮未动，改的是参数不是路线。",
      samples: [["21:05:40", "WO-014-01", "四段 21 道工序齐全", "通过"], ["21:04:52", "WO-025-02", "插单未增删工序", "通过"]] },
    "P-EQUIPMENT": { kind: "校核", desc: "设备须有资质且在允许清单内", trig: 42, last: "21:05:11", res: "拦截",
      expr: "equipment ∈ version.allowed_equipment ∧ equipment.status ≠ 'downtime'",
      input: "draft.equipment_id、version.allowed_equipment、MES 设备状态", output: "通过 / 拦截（必附设备编号与原因）",
      cls: "Equipment", note: "本轮设备规则拦截：草案指名 EQ-BODY-01，而该机在第 65 分钟停机且已从 R2 允许清单移除。",
      samples: [["21:05:11", "WO-014-01", "指定 EQ-BODY-01 · 停机中且不在 R2 清单", "拦截"], ["21:05:11", "WO-001-02", "EQ-BODY-02 · R2 清单内、在制", "通过"], ["21:03:47", "WO-006-02", "EQ-BODY-05 · R2 清单内", "通过"]] },
    "P-INSPECTION": { kind: "校核", desc: "检验方式须逐件全检 ALL", trig: 28, last: "21:03:47", res: "通过",
      expr: "draft.inspection_mode == 'ALL'",
      input: "draft.inspection_mode", output: "通过 / 拦截",
      cls: "InspectionSpec", note: "航空件不允许抽检，任何改成 AQL 抽样的草案都会被这一条拦下。",
      samples: [["21:03:47", "WO-023-01", "inspection_mode = ALL", "通过"], ["20:52:31", "WO-018-01", "inspection_mode = ALL", "通过"]] },
    "P-LABEL": { kind: "校核", desc: "标签偏移须以 mm 表示且落在 [0, 2]", trig: 17, last: "21:05:11", res: "拦截",
      expr: "unit(label_offset) == 'mm' ∧ 0 ≤ value ≤ 2",
      input: "draft.label_offset（值 + 单位）", output: "通过 / 拦截（单位不符与超差分别给原因码）",
      cls: "ProcessParameter", note: "本轮拦截：R1 沿用英制 0.08 in，换算是 2.03 mm，已越过上限；改为 1.5 mm 后通过。",
      samples: [["21:05:11", "D-014 / WO-014-01", "0.08 in · 单位非法（且折算 2.03 mm 超上限）", "拦截"], ["21:05:40", "D-014 修正后", "1.5 mm · 落在 [0, 2]", "通过"]] },
    "S-CALENDAR": { kind: "排程", desc: "班次可用窗口约束", trig: 45, last: "21:04:52", res: "通过",
      expr: "start ∧ end ∈ calendar.available_windows",
      input: "工序起止、CAL-STD / CAL-LATE", output: "可行窗口 / 不可行（附最近可行窗口）",
      cls: "Calendar", note: "三班叠算后 LINE-B 本周仍余 2 个可插窗口，插单才排得进去。",
      samples: [["21:04:52", "ORD-025", "插入 LINE-B 120–215 窗口", "通过"], ["21:02:06", "ORD-023", "交期提前后压缩至 260", "通过"]] },
    "S-KIT-MATCH": { kind: "排程", desc: "物料齐套前置约束", trig: 38, last: "21:04:58", res: "通过",
      expr: "op.start ≥ kit.ready_time",
      input: "MAT-KIT-06 到齐时间、WMS 库存", output: "可行 / 阻塞（附到齐分钟）",
      cls: "Material", note: "盘亏 −110 件后齐套时间是第 127 分钟，所有早于该点的装配解都被这条排掉。",
      samples: [["21:04:58", "WO-025-02", "齐套 127 ≥ 排程 170", "通过"], ["21:04:58", "WO-006-02", "齐套 127 ≤ 装配 180", "通过"], ["21:02:40", "候选解 B", "装配 96 < 齐套 127", "拦截"]] },
    "S-CHANGEOVER": { kind: "排程", desc: "换机次数上限 ≤ 2", trig: 22, last: "21:04:52", res: "通过",
      expr: "count(changeover) ≤ 2",
      input: "候选解换机序列", output: "可行 / 放弃（第 3 次换机即回退）",
      cls: "Changeover", note: "方案 A 恰好用满 2 次，没有余量再吸收一台停机；第 3 次会把总延误推到 53 分钟。",
      samples: [["21:04:52", "方案 A", "EQ-BODY-01→02、EQ-FUNC-02→03", "通过"], ["21:02:40", "候选解 C", "含第 3 次换机", "拦截"]] },
    "S-PRIORITY": { kind: "排程", desc: "优先级 0 插单先于已排未开工", trig: 9, last: "21:02:06", res: "通过",
      expr: "priority == 0 → 排队位置前置于未开工工单",
      input: "order.priority、工单开工状态", output: "插入位置",
      cls: "Order", note: "ORD-025 是 P0 加急插单，触发 1 次，把 LINE-B 的 3 张未开工工单后移。",
      samples: [["21:02:06", "ORD-025", "插至 LINE-B 未开工工单之前", "通过"]] },
    "S-FREEZE": { kind: "排程", desc: "已开工工序不参与重排", trig: 12, last: "21:05:40", res: "通过",
      expr: "op.status == 'started' → op 不进入重排候选",
      input: "工序开工状态", output: "冻结清单",
      cls: "Operation", note: "本轮冻结 12 张未开工工单；在制件一张没动，所以不需要质量特批。",
      samples: [["21:05:40", "本轮重排", "已开工 4 道工序全部排除", "通过"]] }
  };

  var KIND_CLS = { "校核": "tag-info", "排程": "tag-outline" };

  function sampleRows(samples) {
    return samples.map(function (s) {
      var ok = s[3] === "通过";
      return '<tr><td class="mono">' + esc(s[0]) + '</td><td class="mono">' + esc(s[1]) + '</td><td>' + esc(s[2]) +
        '</td><td><span class="st ' + (ok ? "st-done" : "st-block") + '"><span class="sym">' + (ok ? "✓" : "▨") + '</span>' + esc(s[3]) + '</span></td></tr>';
    }).join("");
  }

  function renderRuleInline(id) {
    var box = $("#rule-detail");
    if (!box || !RULES[id]) return;
    var r = RULES[id];
    var kind = '<span class="tag ' + (r.kind === "校核" ? "tag-info" : "tag-outline") + '">' + r.kind + '</span>';
    var resTag = r.res === "拦截"
      ? '<span class="tag tag-danger">▨ 最近触发为拦截</span>'
      : '<span class="tag tag-success">✓ 最近触发通过</span>';
    box.innerHTML =
      '<div class="row-wrap">' + kind + resTag +
        '<span class="chip">今日触发 <b>' + r.trig + '</b> 次</span>' +
        '<span class="chip">最近 <b class="mono">' + r.last + '</b></span>' +
      '</div>' +
      '<p class="body" style="margin:0">' + esc(r.desc) + '</p>' +
      '<div class="code-line">' + esc(r.expr) + '</div>' +
      '<dl class="kv">' +
        '<dt>输入</dt><dd>' + esc(r.input) + '</dd>' +
        '<dt>输出</dt><dd>' + esc(r.output) + '</dd>' +
        '<dt>依据本体类</dt><dd class="mono">' + esc(r.cls) + '</dd>' +
      '</dl>' +
      '<div class="alert ' + (r.res === "拦截" ? "alert-warning" : "alert-info") + '"><span class="a-ic">' + (r.res === "拦截" ? "!" : "i") +
        '</span><div class="a-body">' + esc(r.note) + '</div></div>' +
      '<div class="table-wrap" style="border:0"><table class="table table-compact table-tight"><thead><tr><th>时刻</th><th>对象</th><th>判定依据</th><th>结论</th></tr></thead><tbody>' +
        sampleRows(r.samples) + '</tbody></table></div>' +
      '<div class="row-wrap"><button class="evi" data-rule-open="' + id + '">在抽屉里看完整记录</button>' +
      '<button class="evi" data-goto="p4">回草案 D-014</button></div>';
  }

  function renderRuleDrawer(id) {
    var box = $("#rule-body");
    if (!box || !RULES[id]) return;
    var r = RULES[id];
    box.innerHTML =
      '<div class="row-wrap">' +
        '<span class="tag ' + (r.kind === "校核" ? "tag-info" : "tag-outline") + '">' + r.kind + '规则</span>' +
        '<span class="chip">触发 <b>' + r.trig + '</b> 次</span>' +
        '<span class="chip">最近 <b class="mono">' + r.last + '</b></span>' +
      '</div>' +
      '<p class="body" style="margin:0">' + esc(r.desc) + '</p>' +
      '<div class="code-line">' + esc(r.expr) + '</div>' +
      '<dl class="kv"><dt>输入</dt><dd>' + esc(r.input) + '</dd><dt>输出</dt><dd>' + esc(r.output) + '</dd><dt>本体类</dt><dd class="mono">' + esc(r.cls) + '</dd></dl>' +
      '<hr class="divider">' +
      '<span class="xs muted">触发记录（本仿真批次，最近 ' + r.samples.length + ' 条）</span>' +
      '<div class="list" style="border:0">' + r.samples.map(function (sm) {
        var ok = sm[3] === "通过";
        return '<div class="list-item"><div class="li-main"><div class="li-title mono">' + esc(sm[0]) + ' · ' + esc(sm[1]) +
          '</div><div class="li-desc">' + esc(sm[2]) + '</div></div><span class="li-meta"><span class="st ' +
          (ok ? "st-done" : "st-block") + '"><span class="sym">' + (ok ? "✓" : "▨") + '</span>' + esc(sm[3]) + '</span></span></div>';
      }).join("") + '</div>' +
      '<div class="alert ' + (r.res === "拦截" ? "alert-warning" : "alert-info") + '"><span class="a-ic">' + (r.res === "拦截" ? "!" : "i") +
        '</span><div class="a-body">' + esc(r.note) + '</div></div>' +
      '<p class="xs muted" style="margin:0">规则只读。变更须走版本流程（v1.1.17 → v1.1.18），并在评审通过后才对本批次生效。</p>' +
      '<div class="row-wrap"><button class="evi" data-goto="p8">看相关知识</button><button class="evi" data-goto="p4">回草案</button></div>';
    var t = $("#rule-title");
    if (t) t.textContent = "规则详情 · " + id;
  }

  /* ------------------------------------------------------------ 3. 知识台账 */
  var KNOW = {
    "KB-014": { title: "超高压成形压力窗口", kind: "参数窗口", src: "PROC-02 · R2", ver: "R2 / 第 65 分钟生效", cites: 37, last: "21:05 · WO-014-01", status: "生效",
      desc: "薄壁蒙皮在 220–260 MPa 区间的回弹最小；超过 265 MPa 起皱风险陡增，低于 210 MPa 则贴模不足。窗口按材料批次单独修正。",
      params: [["成形压力", "248 MPa", "220–265 MPa"], ["保压时间", "42 s", "35–50 s"], ["模具温度", "180 ℃", "165–190 ℃"]],
      works: ["WO-014-01", "WO-001-02", "WO-003-01"], rules: ["P-ROUTE", "P-LABEL"],
      note: "本轮 D-014 直接引用该窗口，未做试验件即通过校核；原来的做法是每单试 2 件、耗时 3.5 小时。" },
    "KB-021": { title: "薄壁件装夹与支撑方案", kind: "参数窗口", src: "PROC-02-R2", ver: "R2", cites: 22, last: "21:04 · WO-014-01", status: "生效",
      desc: "壁厚 < 1.2 mm 的蒙皮采用 6 点柔性支撑，夹持力 0.35 kN，避免装夹压痕；与 KB-014 的压力窗口绑定时序使用。",
      params: [["支撑点数", "6 点", "≥5 点"], ["夹持力", "0.35 kN", "0.25–0.40 kN"], ["压痕深度", "0.02 mm", "≤0.05 mm"]],
      works: ["WO-014-01", "WO-003-02"], rules: ["P-ROUTE", "P-INSPECTION"],
      note: "该方案由 2025 年 ARC-04 工艺试验沉淀，属工单案例转参数窗口的第一条。" },
    "KB-007": { title: "主体装配设备资质清单", kind: "材料-设备匹配", src: "ARC-01 审批附件", ver: "R2 收窄后", cites: 42, last: "21:05 · 拦截 P-EQUIPMENT", status: "待复核",
      desc: "R2 把允许设备清单从 6 台收窄到 5 台（剔除 EQ-BODY-01），并要求速度区间落在 90%–115%。清单随审批号 ARC-01 一同生效。",
      params: [["允许设备", "EQ-BODY-02…06", "5 台"], ["速度区间", "90%–115%", "闭区间"], ["剔除设备", "EQ-BODY-01", "停机 + 资质过期"]],
      works: ["WO-001-02", "WO-003-02", "WO-014-01", "WO-006-02"], rules: ["P-EQUIPMENT"],
      note: "RQ：该清单与设备台账存在 1 台不一致（EQ-BODY-06 在清单内但标注为备用），已标记待复核，不影响本轮派工。" },
    "KB-003": { title: "备料节拍与前置时间", kind: "工艺路线模板", src: "WO-002-01 实测", ver: "v3", cites: 18, last: "20:41 · WO-002-01", status: "生效",
      desc: "备料段标准节拍 0.9 min/件，前置时间 20 分钟（含物料到线与首件自检）。本轮实测到线晚 17 分钟，节拍本身未退化。",
      params: [["标准节拍", "0.9 min/件", "0.8–1.0"], ["前置时间", "20 min", "18–24 min"], ["首件自检", "8 min", "≤10 min"]],
      works: ["WO-002-01", "WO-003-01", "WO-006-01"], rules: ["S-KIT-MATCH", "P-ROUTE"],
      note: "已由 P7 建议「前置 17 分钟缓冲」引用，对应候选知识 KB-C1。" },
    "KB-011": { title: "首件全检判定准则", kind: "检验规范", src: "WO-023-01", ver: "v2", cites: 15, last: "20:58 · WO-023-01", status: "生效",
      desc: "航空件首件必须逐件全检 ALL，判定项含尺寸 12 项、外观 5 项、功能 3 项；任一超差即整批挂起，不允许让步接收。",
      params: [["检验方式", "ALL 逐件", "不得抽检"], ["判定项", "20 项", "12+5+3"], ["超差处置", "整批挂起", "禁止让步"]],
      works: ["WO-023-01", "WO-018-01"], rules: ["P-INSPECTION"],
      note: "P-INSPECTION 的判定口径即来自本知识，规则与知识不是两套说法。" },
    "KB-019": { title: "蒙皮起皱失效模式库", kind: "失效模式", src: "历史 8 批次", ver: "v4", cites: 26, last: "20:30 · WO-025-01", status: "生效",
      desc: "收录 8 类起皱形态与对应处置。最常见的 F-03（纵向起皱）由压力超上限或压边力不足引发，处置为降 8% 压力并复检压边。",
      params: [["失效形态", "8 类", "F-01…F-08"], ["高发形态", "F-03 纵向起皱", "占 41%"], ["处置时限", "≤30 min", "超时挂起"]],
      works: ["WO-025-01", "WO-014-01"], rules: ["P-ROUTE", "P-LABEL"],
      note: "插单件 WO-025-01 走的是该库的快速判定分支，没有再试模。" },
    "KB-025": { title: "插单快速换型方案", kind: "工单案例", src: "WO-025-02", ver: "草稿", cites: 4, last: "21:02 · WO-025-02", status: "待评审",
      desc: "把换型拆成「夹具预装 + 参数预置」两段并行，可把 15 分钟换型压到 9 分钟；代价是夹具需提前 1 班备好。",
      params: [["换型时长", "9 min", "原 15 min"], ["夹具预备", "提前 1 班", "必需"], ["适用批量", "≤20 件", "小批"]],
      works: ["WO-025-02"], rules: ["S-CHANGEOVER", "S-PRIORITY"],
      note: "尚未进正式库：只跑过 1 单，样本不足，需再复现 2 次才可转生效。" },
    "KB-030": { title: "包装防护与周转规范", kind: "工艺路线模板", src: "WO-024-01", ver: "v2", cites: 9, last: "20:12 · WO-024-01", status: "生效",
      desc: "薄壁件单件立放、六面缓冲，禁止叠放；周转车限速 5 km/h，跨工区转运须加防倾绑带。",
      params: [["堆放方式", "单件立放", "禁止叠放"], ["缓冲层", "6 面", "EPE 20 mm"], ["转运限速", "5 km/h", "场内"]],
      works: ["WO-024-01", "WO-001-01"], rules: ["P-ROUTE"],
      note: "包装段不在本轮瓶颈上，未参与重排。" }
  };

  /* 分类视图里新增条目：字段比上面 8 条精简，够撑住知识卡即可 */
  var KNOW_MORE = {
    "KB-041": { title: "蒙皮类四段标准路线", kind: "工艺路线模板", src: "CAPP · 标准路线库", ver: "v5", cites: 7, last: "21:05 · WO-014-01", status: "生效",
      desc: "下料 → 成形 → 装配 → 检验 四段固定，蒙皮类不允许跳过成形后的人工校形。", params: [["段数", "4 段", "固定"], ["工序数", "21 道", "不可增删"]],
      works: ["WO-014-01", "WO-025-01"], rules: ["P-ROUTE"], note: "本轮 D-014 直接沿用该路线，P-ROUTE 一次通过。" },
    "KB-046": { title: "框梁类五段路线", kind: "工艺路线模板", src: "CAPP · 标准路线库", ver: "v3", cites: 4, last: "20:36 · WO-018-01", status: "生效",
      desc: "框梁多一段真空退火；退火后 4 小时内必须进装配，否则残余应力释放导致孔位漂移。", params: [["段数", "5 段", "含热处理"], ["退火窗口", "≤4 h", "超时重排"]],
      works: ["WO-018-01"], rules: ["P-ROUTE", "S-CALENDAR"], note: "WO-018-01 的退火窗口压在班次末尾，才出现换机取舍。" },
    "KB-052": { title: "钛合金件真空退火路线", kind: "工艺路线模板", src: "ARC-06 工艺评审", ver: "v2", cites: 3, last: "11-27 · WO-021-01", status: "生效",
      desc: "TC4 件须真空退火后转低应力装夹；普通压机因回弹不可控被排除在路线之外。", params: [["材料", "TC4", "钛合金"], ["退火", "真空 ≤1e-2 Pa", "必需"]],
      works: ["WO-021-01"], rules: ["P-EQUIPMENT"], note: "本轮没有 TC4 件排产，这条只在路线库里待命。" },
    "KB-058": { title: "小批插单快速路线", kind: "工艺路线模板", src: "WO-025-02 实测", ver: "草稿", cites: 2, last: "21:02 · WO-025-02", status: "待评审",
      desc: "装夹与参数预置并行，插单件可省掉首件试模一段；仅在小批（≤20 件）成立。", params: [["适用批量", "≤20 件", "小批"], ["省去工序", "首件试模", "1 道"]],
      works: ["WO-025-02"], rules: ["S-PRIORITY", "P-ROUTE"], note: "与 KB-025 互补：这条在路线层，KB-025 在换型动作层。" },

    "KB-062": { title: "回弹补偿角窗口", kind: "参数窗口", src: "PROC-02 · R2", ver: "R2", cites: 24, last: "21:05 · WO-014-01", status: "生效",
      desc: "90° 折弯件补偿角取 1.2°–1.8°，壁厚 <1.2 mm 取下限；超出即贴模不足。", params: [["补偿角", "1.5°", "1.2–1.8°"], ["壁厚", "1.0 mm", "0.8–1.2"]],
      works: ["WO-014-01", "WO-001-02"], rules: ["P-ROUTE"], note: "与 KB-014 压力窗口同时使用，先定压力再定补偿角。" },
    "KB-068": { title: "铆接压铆力窗口", kind: "参数窗口", src: "WO-018-01 实测", ver: "v3", cites: 18, last: "20:52 · WO-018-01", status: "生效",
      desc: "Φ4 铆钉压铆力 11–13 kN，镦头高度 1.4–1.6 mm；低于 10 kN 出镦头裂纹。", params: [["压铆力", "12 kN", "11–13 kN"], ["镦头高度", "1.5 mm", "1.4–1.6"]],
      works: ["WO-018-01", "WO-003-02"], rules: ["P-INSPECTION"], note: "F-02 镦头裂纹的处置口径直接引用这条窗口。" },
    "KB-073": { title: "化铣槽深速率窗口", kind: "参数窗口", src: "CAPP · PROC-05", ver: "v2", cites: 15, last: "11-29 · WO-021-01", status: "生效",
      desc: "2024-T3 化铣速率 0.018–0.022 mm/min，超上限出现台阶与过腐蚀。", params: [["铣削速率", "0.020 mm/min", "0.018–0.022"], ["槽深公差", "±0.05 mm", "超声复测"]],
      works: ["WO-021-01"], rules: ["P-LABEL"], note: "槽深单位只认 mm，与 P-LABEL 的单位校验同源。" },
    "KB-079": { title: "固化升温速率窗口", kind: "参数窗口", src: "ARC-04 试验报告", ver: "v1", cites: 12, last: "11-26 · WO-024-01", status: "生效",
      desc: "胶接件升温 ≤2.5 ℃/min，超过后胶层出气泡；保温 90 min 不可压缩。", params: [["升温速率", "2.0 ℃/min", "≤2.5"], ["保温", "90 min", "固定"]],
      works: ["WO-024-01"], rules: ["P-ROUTE"], note: "保温时间是硬约束，插单也不能压这一段。" },

    "KB-084": { title: "回弹超差 F-05", kind: "失效模式", src: "历史 6 批次", ver: "v3", cites: 13, last: "20:30 · WO-025-01", status: "生效",
      desc: "F-05 表现为成形后 24 h 内回弹持续增大，主因保压不足；处置为补压 3 s 并复测。", params: [["失效形态", "F-05 回弹超差", "占 12%"], ["处置", "补压 3 s", "≤30 min"]],
      works: ["WO-025-01"], rules: ["P-ROUTE"], note: "插单件没走这条，因为用了 KB-025 的快速换型分支。" },
    "KB-089": { title: "铆钉镦头裂纹 F-02", kind: "失效模式", src: "失效库 ARC-07", ver: "v2", cites: 10, last: "11-28 · WO-018-01", status: "生效",
      desc: "压铆力不足或钉孔间隙 >0.1 mm 时出现，属不可返修缺陷，只能换钉重铆。", params: [["失效形态", "镦头裂纹", "F-02"], ["判定", "目视 + 敲击", "全检"]],
      works: ["WO-018-01"], rules: ["P-INSPECTION"], note: "判定方式与 KB-119 一致，避免两套说法。" },
    "KB-093": { title: "化铣局部过腐蚀 F-06", kind: "失效模式", src: "失效库 ARC-07", ver: "v1", cites: 7, last: "11-27 · WO-021-01", status: "生效",
      desc: "速率超上限或保护胶破损导致局部过腐蚀，超深 >0.1 mm 即报废。", params: [["失效形态", "局部过腐蚀", "F-06"], ["报废阈值", ">0.1 mm", "不可修"]],
      works: ["WO-021-01"], rules: ["P-LABEL"], note: "报废阈值与超声测厚规范的复测阈值一致。" },
    "KB-097": { title: "装配应力裂纹 F-08", kind: "失效模式", src: "历史 3 批次", ver: "v1", cites: 5, last: "11-25 · WO-003-02", status: "待复核",
      desc: "强制装配（间隙 >0.5 mm 强行拉合）后 48 h 内出现，需复核装夹方案与孔位偏差。", params: [["失效形态", "应力裂纹", "F-08"], ["间隙阈值", ">0.5 mm", "禁止强装"]],
      works: ["WO-003-02"], rules: ["P-ROUTE"], note: "与 KB-021 装夹方案的状态不一致，已标记待复核。" },
    "KB-101": { title: "胶接脱粘 F-07", kind: "失效模式", src: "ARC-04 试验报告", ver: "v1", cites: 3, last: "11-24 · WO-024-01", status: "生效",
      desc: "表面处理超期（>8 h 未胶接）或升温过快导致；超声检测脱粘面积 >5% 判废。", params: [["失效形态", "胶接脱粘", "F-07"], ["表面有效期", "8 h", "超期重处理"]],
      works: ["WO-024-01"], rules: ["P-INSPECTION"], note: "与 KB-079 升温窗口配套使用。" },

    "KB-103": { title: "2024-T3 与成形压机匹配表", kind: "材料-设备匹配", src: "ARC-01 审批附件", ver: "R2", cites: 5, last: "21:05 · WO-001-02", status: "生效",
      desc: "2024-T3 薄板只允许在 EQ-BODY-02…06 上成形，EQ-BODY-01 因压力闭环精度不足被剔除。", params: [["材料", "2024-T3", "铝铜合金"], ["允许设备", "EQ-BODY-02…06", "5 台"]],
      works: ["WO-001-02", "WO-014-01"], rules: ["P-EQUIPMENT"], note: "P-EQUIPMENT 本轮拦截的正是这台被剔除的机器。" },
    "KB-106": { title: "7075-T6 与热处理炉匹配表", kind: "材料-设备匹配", src: "ARC-01 审批附件", ver: "R2", cites: 4, last: "11-28 · WO-018-01", status: "生效",
      desc: "7075-T6 须在 3 号炉（±3 ℃）处理，2 号炉温差 ±8 ℃ 不满足 T6 状态要求。", params: [["材料", "7075-T6", "高强铝"], ["炉号", "FUR-03", "±3 ℃"]],
      works: ["WO-018-01"], rules: ["P-EQUIPMENT"], note: "本轮 7075-T6 只有 1 张工单，未发生炉位冲突。" },
    "KB-109": { title: "TC4 与真空炉匹配表", kind: "材料-设备匹配", src: "ARC-06 工艺评审", ver: "v2", cites: 3, last: "11-27 · WO-021-01", status: "生效",
      desc: "TC4 只允许真空炉 VAC-01/02，普通炉会引入氧污染导致 α 层超标。", params: [["材料", "TC4", "钛合金"], ["真空度", "≤1e-2 Pa", "必需"]],
      works: ["WO-021-01"], rules: ["P-EQUIPMENT"], note: "与 KB-052 路线绑定，选路线即选炉。" },
    "KB-112": { title: "铆接枪与钉径匹配表", kind: "材料-设备匹配", src: "工装台账", ver: "v4", cites: 2, last: "11-26 · WO-018-01", status: "生效",
      desc: "Φ4 钉配 HUCK-4 枪头、Φ5 配 HUCK-5；错配会造成镦头偏心，属工装级拦截。", params: [["钉径", "Φ4 / Φ5", "两种"], ["枪头", "HUCK-4 / 5", "一一对应"]],
      works: ["WO-018-01"], rules: ["P-EQUIPMENT"], note: "工装不在设备台账里，但按同一张规则校核。" },
    "KB-115": { title: "化铣槽与吊具匹配表", kind: "材料-设备匹配", src: "工装台账", ver: "v1", cites: 1, last: "11-22 · WO-021-01", status: "待复核",
      desc: "3 号槽配钛吊具，钢吊具在酸液中引入铁离子污染槽液。", params: [["槽号", "ETCH-03", "钛吊具"], ["污染项", "Fe³⁺", "≤50 ppm"]],
      works: ["WO-021-01"], rules: ["P-EQUIPMENT"], note: "台账里 ETCH-03 的吊具记录缺 1 条，待复核。" },

    "KB-117": { title: "蒙皮外形公差检验规范", kind: "检验规范", src: "WO-023-01", ver: "v2", cites: 10, last: "20:58 · WO-023-01", status: "生效",
      desc: "外形用三坐标全检，型面公差 ±0.4 mm、贴模间隙 ≤0.3 mm，超差即挂起。", params: [["型面公差", "±0.4 mm", "全检"], ["贴模间隙", "≤0.3 mm", "塞尺"]],
      works: ["WO-023-01", "WO-014-01"], rules: ["P-INSPECTION"], note: "三坐标程序与零件号绑定，换件必须换程序。" },
    "KB-119": { title: "铆接质量目视 + 敲击规范", kind: "检验规范", src: "WO-018-01", ver: "v3", cites: 8, last: "20:52 · WO-018-01", status: "生效",
      desc: "镦头 100% 目视 + 10% 敲击抽检；敲击音浊即判夹层，需拆钉复查。", params: [["目视", "100%", "全检"], ["敲击抽检", "10%", "音浊即拆"]],
      works: ["WO-018-01"], rules: ["P-INSPECTION"], note: "航空件不允许 AQL 抽样，10% 敲击是附加而不是替代。" },
    "KB-121": { title: "化铣槽深超声测厚规范", kind: "检验规范", src: "CAPP · PROC-05", ver: "v2", cites: 6, last: "11-29 · WO-021-01", status: "生效",
      desc: "每件测 5 点取最小值判定；单点超深 >0.05 mm 即整件复测。", params: [["测点", "5 点/件", "对角布点"], ["复测阈值", ">0.05 mm", "整件复测"]],
      works: ["WO-021-01"], rules: ["P-INSPECTION"], note: "测点位置画在工艺卡上，不靠操作者记。" },
    "KB-123": { title: "表面处理膜厚检验规范", kind: "检验规范", src: "ARC-04", ver: "v1", cites: 4, last: "11-25 · WO-024-01", status: "生效",
      desc: "阳极氧化膜厚 8–12 μm，测 3 点取均值；低于 8 μm 判返工。", params: [["膜厚", "10 μm", "8–12 μm"], ["测点", "3 点", "取均值"]],
      works: ["WO-024-01"], rules: ["P-INSPECTION"], note: "膜厚不足是返工不是报废，返工窗口 1 个班次。" },
    "KB-125": { title: "包装前终检清单", kind: "检验规范", src: "WO-024-01", ver: "v2", cites: 3, last: "20:12 · WO-024-01", status: "待评审",
      desc: "终检 9 项：标识、防护、随件文件、批次追溯码；缺一项不得入成品库。", params: [["检查项", "9 项", "逐项签字"], ["追溯码", "必需", "扫入 WMS"]],
      works: ["WO-024-01"], rules: ["P-ROUTE"], note: "由 WO-024 包装返工案例补出来的一条，仍待评审。" },

    "KB-126": { title: "WO-023 交期压缩 416 min 案例", kind: "工单案例", src: "WO-023-01", ver: "v1", cites: 3, last: "20:58 · WO-023-01", status: "生效",
      desc: "客户提前 416 分钟交期后，靠并行检验而非加班消化，检验段与装配段重叠 40 分钟。", params: [["压缩量", "416 min", "交期提前"], ["手段", "检验并行", "不加人"]],
      works: ["WO-023-01"], rules: ["S-CALENDAR"], note: "ORD-023 的状态因此标为「交期变更 · 待确认」，不是阻塞。" },
    "KB-127": { title: "WO-024 包装返工案例", kind: "工单案例", src: "WO-024-01", ver: "v1", cites: 3, last: "20:12 · WO-024-01", status: "生效",
      desc: "首件因缓冲层少 2 面被终检退回，返工 18 分钟；之后把 6 面缓冲写进路线模板。", params: [["返工时", "18 min", "1 件"], ["根因", "缓冲 4 面", "缺 2 面"]],
      works: ["WO-024-01"], rules: ["P-ROUTE"], note: "KB-030 的第 2 版就是这次返工改出来的。" },
    "KB-128": { title: "WO-018 换机上限案例", kind: "工单案例", src: "WO-018-01", ver: "v1", cites: 2, last: "11-28 · WO-018-01", status: "生效",
      desc: "换机第 2 次已用满上限，第 3 次会把总延误推到 53 分钟，所以候选解 C 被放弃。", params: [["换机次数", "2 次", "上限"], ["放弃方案", "候选解 C", "第 3 次"]],
      works: ["WO-018-01"], rules: ["S-CHANGEOVER"], note: "这条案例是 S-CHANGEOVER 里 53 分钟这个数的出处。" },
    "KB-116": { title: "WO-002 到线延误 17 min 案例", kind: "工单案例", src: "WO-002-01", ver: "v1", cites: 2, last: "20:41 · WO-002-01", status: "生效",
      desc: "物料晚到 17 分钟，靠备料段 17 分钟缓冲吸收，未影响交付；缓冲值即 KB-C1 的来源。", params: [["延误", "17 min", "已吸收"], ["缓冲", "17 min", "建议值"]],
      works: ["WO-002-01"], rules: ["S-KIT-MATCH"], note: "P8 待评审的 KB-C1 就是把这次的缓冲固化成条目。" },
    "KB-120": { title: "WO-025 P0 插单案例", kind: "工单案例", src: "WO-025-02", ver: "草稿", cites: 1, last: "21:02 · WO-025-02", status: "待评审",
      desc: "P0 插单排在 3 张未开工工单之前，靠快速换型 9 分钟挤进 LINE-B 窗口。", params: [["插单", "1 张", "P0"], ["换型", "9 min", "原 15 min"]],
      works: ["WO-025-02"], rules: ["S-PRIORITY"], note: "与 KB-025 是同一件事的两个视角：案例记结果，方案记动作。" }
  };
  for (var kk in KNOW_MORE) if (KNOW_MORE.hasOwnProperty(kk)) KNOW[kk] = KNOW_MORE[kk];

  function renderKb(id) {
    var box = $("#kb-body");
    if (!box || !KNOW[id]) return;
    var k = KNOW[id];
    var stTag = k.status === "生效" ? '<span class="tag tag-success">✓ 生效</span>'
      : k.status === "待评审" ? '<span class="tag tag-info">◐ 待评审</span>'
      : '<span class="tag tag-warning">▲ 待复核</span>';
    var params = k.params.map(function (p) {
      return '<tr><td>' + esc(p[0]) + '</td><td class="num">' + esc(p[1]) + '</td><td class="xs muted">' + esc(p[2]) + '</td></tr>';
    }).join("");
    var works = k.works.map(function (w) { return '<span class="chat-chip">' + esc(w) + '</span>'; }).join("");
    var rules = k.rules.map(function (r) { return '<span class="chat-chip">' + esc(r) + '</span>'; }).join("");

    box.innerHTML =
      '<div class="row-wrap">' + stTag +
        '<span class="tag tag-outline">' + esc(k.kind) + '</span>' +
        '<span class="chip">被引用 <b>' + k.cites + '</b> 次</span>' +
      '</div>' +
      '<p class="body" style="margin:0">' + esc(k.desc) + '</p>' +
      '<dl class="kv">' +
        '<dt>来源</dt><dd class="mono">' + esc(k.src) + '</dd>' +
        '<dt>版本</dt><dd>' + esc(k.ver) + '</dd>' +
        '<dt>最近引用</dt><dd class="mono">' + esc(k.last) + '</dd>' +
        '<dt>本体类</dt><dd class="mono">ProcessKnowledge</dd>' +
      '</dl>' +
      '<hr class="divider">' +
      '<span class="xs muted">参数窗口</span>' +
      '<table class="table table-compact table-tight"><thead><tr><th>参数</th><th>取值</th><th>允许区间</th></tr></thead><tbody>' + params + '</tbody></table>' +
      '<div class="stack-sm"><span class="xs muted">引用过它的工单</span><div class="row-wrap">' + works + '</div></div>' +
      '<div class="stack-sm"><span class="xs muted">关联规则</span><div class="row-wrap">' + rules + '</div></div>' +
      '<div class="alert alert-info"><span class="a-ic">i</span><div class="a-body">' + esc(k.note) + '</div></div>' +
      '<div class="row-wrap"><button class="evi" data-goto="p4">看引用它的草案</button><button class="evi" data-goto="p9" data-rule-jump="' + esc(k.rules[0]) + '">看关联规则</button></div>';

    var t = $("#kb-title");
    if (t) t.textContent = "知识卡 · " + id;
  }

  /* ------------------------------------------------------------ 3.5 本体：按类重绘 */
  /* 每个类带自己的属性、实例数、关联规则，以及一张以它为中心的子图。
     子图节点用相对画布的绝对坐标（680×400），链接走正交折线 —— 与原来那张
     「一单到底」同一个视觉语言，但换成以选中类为中心，切换类就能看出结构差异。 */
  var ONTO = {
    Order: { label: "订单", en: "Order", kind: "obj", type: "对象", total: 25,
      attrs: [["order_id", "ORD-001…025"], ["product", "PRD-01…06"], ["due_date", "12-04 … 12-11"], ["priority", "P0 1 / P1 9 / P2 15"], ["qty_total", "1 840 件"]],
      rules: ["S-PRIORITY", "S-CALENDAR"],
      alert: "ORD-025 为 P0 加急插单，触发 S-PRIORITY 1 次，把 LINE-B 的 3 张未开工工单整体后移。",
      nodes: [
        { id: "Order", x: 340, y: 200, w: 116, h: 44, kind: "obj", tone: "brand", label: "订单", en: "Order" },
        { id: "WorkOrder", x: 340, y: 58, kind: "obj", label: "工单", en: "WorkOrder" },
        { id: "Material", x: 116, y: 200, kind: "obj", label: "物料", en: "Material" },
        { id: "Bin", x: 116, y: 330, kind: "obj", label: "库位", en: "Bin" },
        { id: "Frozen", x: 566, y: 96, kind: "state", tone: "warning", label: "已冻结", en: "Frozen" },
        { id: "SchedRule", x: 566, y: 304, kind: "rule", label: "排程规则", en: "SchedRule" }
      ],
      edges: [["Order", "WorkOrder", "分解"], ["Material", "Order", "需求"], ["Bin", "Material", "存放"],
              ["Order", "Frozen", "状态"], ["SchedRule", "Order", "约束"]] },

    WorkOrder: { label: "工单", en: "WorkOrder", kind: "obj", type: "对象", total: 45,
      attrs: [["wo_id", "WO-001-01…025-02"], ["order_id", "ORD-001…025"], ["status", "已开工 4 / 待开工 41"], ["route", "四段 21 道工序"], ["bound_version", "R1 33 / R2 12"]],
      rules: ["P-ROUTE", "P-REVISION-MATCH", "S-FREEZE"],
      alert: "12 张未开工工单在本轮重排中被冻结；已开工的 4 道工序一张没动，所以不需要质量特批。",
      nodes: [
        { id: "WorkOrder", x: 340, y: 200, w: 120, h: 44, kind: "obj", tone: "brand", label: "工单", en: "WorkOrder" },
        { id: "Order", x: 340, y: 58, kind: "obj", label: "订单", en: "Order" },
        { id: "Operation", x: 340, y: 342, kind: "proc", label: "工序", en: "Operation" },
        { id: "Equipment", x: 108, y: 200, kind: "obj", label: "设备", en: "Equipment" },
        { id: "Frozen", x: 566, y: 96, kind: "state", tone: "warning", label: "已冻结", en: "Frozen" },
        { id: "CheckRule", x: 566, y: 304, kind: "rule", label: "校核规则", en: "CheckRule" }
      ],
      edges: [["Order", "WorkOrder", "派生"], ["WorkOrder", "Operation", "包含"], ["Equipment", "Operation", "施事"],
              ["WorkOrder", "Frozen", "状态"], ["CheckRule", "WorkOrder", "条件"]] },

    Operation: { label: "工序", en: "Operation", kind: "proc", type: "过程", total: 180,
      attrs: [["op_id", "OP-001…180"], ["wo_id", "WO-001-01…"], ["seq", "1 … 4（段级）"], ["std_time", "3 – 9 min/件"], ["station", "WS-A1 … C3"]],
      rules: ["P-ROUTE", "S-FREEZE"],
      alert: "四段路线：备料 4+1 / 装配 6+3 / 检验 3+1 / 包装 2+1，共 21 道 —— 本次仅调整参数，路线保持不变。",
      nodes: [
        { id: "Operation", x: 340, y: 200, w: 128, h: 52, kind: "proc", tone: "brand", label: "工序", en: "Operation" },
        { id: "Equipment", x: 340, y: 58, kind: "obj", label: "设备", en: "Equipment" },
        { id: "Workstation", x: 108, y: 200, kind: "obj", label: "工位", en: "Workstation" },
        { id: "WorkOrder", x: 340, y: 342, kind: "obj", label: "工单", en: "WorkOrder" },
        { id: "CheckRule", x: 566, y: 108, kind: "rule", label: "校核规则", en: "CheckRule" },
        { id: "Superseded", x: 566, y: 304, kind: "state", label: "已失效", en: "Superseded" }
      ],
      edges: [["Equipment", "Operation", "施事"], ["Operation", "Workstation", "执行于"], ["Operation", "WorkOrder", "属于"],
              ["CheckRule", "Operation", "条件"], ["Superseded", "Operation", "状态"]] },

    Equipment: { label: "设备", en: "Equipment", kind: "obj", type: "对象", total: 42,
      attrs: [["equipment_id", "EQ-BODY-01…06"], ["class_code", "BODY 等 7 类"], ["speed_pct", "90% – 115%"], ["batch_limit", "12 / 16 件"], ["calendar_id", "CAL-STD / CAL-LATE"]],
      rules: ["P-EQUIPMENT", "S-CALENDAR"],
      alert: "3 个实例（EQ-QA-04…06）属二工区，当前账号只读，不可编辑属性。",
      nodes: [
        { id: "Equipment", x: 340, y: 200, w: 122, h: 44, kind: "obj", tone: "brand", label: "设备", en: "Equipment" },
        { id: "Operation", x: 340, y: 58, kind: "proc", label: "工序", en: "Operation" },
        { id: "Workstation", x: 108, y: 200, kind: "obj", label: "工位", en: "Workstation" },
        { id: "CheckRule", x: 566, y: 108, kind: "rule", label: "校核规则", en: "CheckRule" },
        { id: "Downtime", x: 566, y: 306, kind: "state", tone: "danger", label: "故障停机", en: "Downtime" },
        { id: "Knowledge", x: 108, y: 66, kind: "obj", label: "工艺知识", en: "ProcessKnowledge" }
      ],
      edges: [["Equipment", "Operation", "施事"], ["Equipment", "Workstation", "安放于"], ["CheckRule", "Equipment", "条件"],
              ["Downtime", "Equipment", "状态"], ["Knowledge", "Equipment", "资质依据"]] },

    Material: { label: "物料", en: "Material", kind: "obj", type: "对象", total: 26,
      attrs: [["mat_id", "MAT-KIT-01…06"], ["spec", "2024-T3 / 7075-T6"], ["kit_state", "齐套 5 / 盘亏 1"], ["shortage", "−110 件（KIT-06）"], ["bin_ref", "A-03-02 …"]],
      rules: ["S-KIT-MATCH"],
      alert: "MAT-KIT-06 盘亏 −110 件，齐套时间推到第 127 分钟；早于该点的装配解全部被 S-KIT-MATCH 排掉。",
      nodes: [
        { id: "Material", x: 340, y: 200, w: 118, h: 44, kind: "obj", tone: "brand", label: "物料", en: "Material" },
        { id: "Bin", x: 112, y: 200, kind: "obj", label: "库位", en: "Bin" },
        { id: "Order", x: 340, y: 58, kind: "obj", label: "订单", en: "Order" },
        { id: "Operation", x: 340, y: 342, kind: "proc", label: "工序", en: "Operation" },
        { id: "SchedRule", x: 566, y: 108, kind: "rule", label: "排程规则", en: "SchedRule" }
      ],
      edges: [["Bin", "Material", "存放"], ["Material", "Order", "需求"], ["Material", "Operation", "消耗"],
              ["SchedRule", "Material", "条件"]] },

    Workstation: { label: "工位", en: "Workstation", kind: "obj", type: "对象", total: 18,
      attrs: [["ws_id", "WS-A1 … C3"], ["line", "LINE-A / B / C"], ["equip_count", "2 / 3 台"], ["station_type", "装配 / 检验 / 包装"], ["bin_ref", "线边库 1 个"]],
      rules: ["S-CALENDAR"],
      alert: "LINE-B 本周仅余 2 个可插窗口，插单排得进去靠的是窗口，不是加班。",
      nodes: [
        { id: "Workstation", x: 340, y: 200, w: 122, h: 44, kind: "obj", tone: "brand", label: "工位", en: "Workstation" },
        { id: "Equipment", x: 340, y: 58, kind: "obj", label: "设备", en: "Equipment" },
        { id: "Operation", x: 340, y: 342, kind: "proc", label: "工序", en: "Operation" },
        { id: "SchedRule", x: 108, y: 200, kind: "rule", label: "排程规则", en: "SchedRule" },
        { id: "Bin", x: 566, y: 306, kind: "obj", label: "库位", en: "Bin" }
      ],
      edges: [["Equipment", "Workstation", "配置"], ["Operation", "Workstation", "执行于"], ["SchedRule", "Workstation", "约束"],
              ["Bin", "Workstation", "配送"]] },

    Bin: { label: "库位", en: "Bin", kind: "obj", type: "对象", total: 92,
      attrs: [["bin_id", "A-03-02 … C-01-06"], ["zone", "一工区 / 二工区"], ["capacity", "12 托"], ["occupancy", "78%"], ["mat_ref", "MAT-KIT-01…06"]],
      rules: ["S-KIT-MATCH"],
      alert: "库位不参与重排，只作为齐套判定的输入；本轮盘亏发生在 C-01-04。",
      nodes: [
        { id: "Bin", x: 340, y: 200, w: 112, h: 44, kind: "obj", tone: "brand", label: "库位", en: "Bin" },
        { id: "Material", x: 112, y: 200, kind: "obj", label: "物料", en: "Material" },
        { id: "Workstation", x: 340, y: 342, kind: "obj", label: "工位", en: "Workstation" },
        { id: "Equipment", x: 566, y: 200, kind: "obj", label: "设备", en: "Equipment" },
        { id: "SchedRule", x: 340, y: 58, kind: "rule", label: "排程规则", en: "SchedRule" }
      ],
      edges: [["Bin", "Material", "存放"], ["Bin", "Workstation", "配送"], ["Equipment", "Bin", "承运"],
              ["SchedRule", "Bin", "齐套判定"]] },

    ProcessKnowledge: { label: "工艺知识", en: "ProcessKnowledge", kind: "obj", type: "对象", total: 128,
      attrs: [["knowledge_id", "KB-001…128"], ["category", "6 类"], ["cited", "412 次"], ["effective", "106 / 128"], ["source", "CAPP 64 / 实测 41"]],
      rules: ["P-ROUTE", "P-EQUIPMENT"],
      alert: "128 条里 106 条已批准生效，本轮被引用 91 条（412 次）；其余 22 条为草稿或待复核，不进草案候选。",
      nodes: [
        { id: "Knowledge", x: 340, y: 200, w: 138, h: 44, kind: "obj", tone: "brand", label: "工艺知识", en: "ProcessKnowledge" },
        { id: "Planning", x: 340, y: 58, kind: "proc", label: "工艺", en: "ProcessPlanning" },
        { id: "Operation", x: 340, y: 342, kind: "proc", label: "工序", en: "Operation" },
        { id: "CheckRule", x: 566, y: 108, kind: "rule", label: "校核规则", en: "CheckRule" },
        { id: "WorkOrder", x: 108, y: 108, kind: "obj", label: "工单", en: "WorkOrder" },
        { id: "Superseded", x: 566, y: 306, kind: "state", label: "已失效", en: "Superseded" }
      ],
      edges: [["Knowledge", "Planning", "被引用"], ["Knowledge", "Operation", "落地为参数"], ["Knowledge", "CheckRule", "支撑"],
              ["WorkOrder", "Knowledge", "来源"], ["Superseded", "Knowledge", "版本失效"]] },

    Scheduling: { label: "调度", en: "Scheduling", kind: "proc", type: "过程", total: 1,
      attrs: [["process_id", "PROC-SCHED-01"], ["trigger", "变更 · 停机 · 插单"], ["cycle", "本轮 3 轮"], ["candidate", "方案 A / B / C"], ["output", "工单 + 甘特"]],
      rules: ["S-CALENDAR", "S-KIT-MATCH", "S-CHANGEOVER", "S-PRIORITY", "S-FREEZE"],
      alert: "本轮跑了 3 轮：插单 1 次、停机改派 1 次、交期压缩 1 次；方案 A 胜出，2 次换机刚好用满上限。",
      nodes: [
        { id: "Scheduling", x: 340, y: 200, w: 132, h: 52, kind: "proc", tone: "brand", label: "调度", en: "Scheduling" },
        { id: "Order", x: 116, y: 88, kind: "obj", label: "订单", en: "Order" },
        { id: "WorkOrder", x: 116, y: 312, kind: "obj", label: "工单", en: "WorkOrder" },
        { id: "SchedRule", x: 340, y: 56, kind: "rule", label: "排程规则", en: "SchedRule" },
        { id: "Equipment", x: 566, y: 88, kind: "obj", label: "设备", en: "Equipment" },
        { id: "Frozen", x: 566, y: 312, kind: "state", tone: "warning", label: "已冻结", en: "Frozen" }
      ],
      edges: [["Order", "Scheduling", "输入"], ["Scheduling", "WorkOrder", "输出"], ["SchedRule", "Scheduling", "约束"],
              ["Equipment", "Scheduling", "资源"], ["Scheduling", "Frozen", "排除"]] },

    ProcessPlanning: { label: "工艺", en: "ProcessPlanning", kind: "proc", type: "过程", total: 6,
      attrs: [["process_id", "PROC-02 / R1 · R2"], ["draft", "D-014"], ["ops", "21 道"], ["knowledge_ref", "KB-014 / KB-021"], ["approve", "ARC-01"]],
      rules: ["P-REVISION", "P-ROUTE", "P-INSPECTION", "P-LABEL"],
      alert: "R2 收窄设备清单后，D-014 按 ARC-01 改绑，并把标签偏移从 0.08 in 改为 1.5 mm。",
      nodes: [
        { id: "Planning", x: 340, y: 200, w: 132, h: 52, kind: "proc", tone: "brand", label: "工艺", en: "ProcessPlanning" },
        { id: "Operation", x: 112, y: 88, kind: "proc", label: "工序", en: "Operation" },
        { id: "WorkOrder", x: 112, y: 312, kind: "obj", label: "工单", en: "WorkOrder" },
        { id: "Knowledge", x: 566, y: 88, kind: "obj", label: "工艺知识", en: "ProcessKnowledge" },
        { id: "CheckRule", x: 566, y: 312, kind: "rule", label: "校核规则", en: "CheckRule" },
        { id: "Superseded", x: 340, y: 56, kind: "state", label: "已失效", en: "Superseded" }
      ],
      edges: [["Planning", "Operation", "生成"], ["Planning", "WorkOrder", "服务"], ["Knowledge", "Planning", "引用"],
              ["CheckRule", "Planning", "条件"], ["Superseded", "Planning", "版本失效"]] },

    Downtime: { label: "故障停机", en: "Downtime", kind: "state", type: "状态", total: 1,
      attrs: [["state_id", "ST-DT-0001"], ["object", "EQ-BODY-01"], ["since", "21:05 · 第 65 分钟"], ["cause", "主轴过载（MES 报工）"], ["impact", "WO-003-02 改派"]],
      rules: ["P-EQUIPMENT", "S-FREEZE"],
      alert: "恢复时间不推定：排程侧只认 MES 报工，不用假设填补空窗 —— 所以 WO-003-02 直接改派，不等这台机。",
      nodes: [
        { id: "Downtime", x: 340, y: 200, w: 60, h: 60, kind: "state", tone: "danger", label: "故障停机", en: "Downtime" },
        { id: "Equipment", x: 108, y: 200, kind: "obj", label: "设备", en: "Equipment" },
        { id: "Operation", x: 340, y: 58, kind: "proc", label: "工序", en: "Operation" },
        { id: "WorkOrder", x: 340, y: 342, kind: "obj", label: "工单", en: "WorkOrder" },
        { id: "Scheduling", x: 566, y: 200, kind: "proc", label: "调度", en: "Scheduling" }
      ],
      edges: [["Downtime", "Equipment", "发生于"], ["Downtime", "Operation", "中断"], ["Downtime", "WorkOrder", "影响"],
              ["Downtime", "Scheduling", "触发改派"]] },

    Frozen: { label: "已冻结", en: "Frozen", kind: "state", type: "状态", total: 12,
      attrs: [["state_id", "ST-FZ-0012"], ["object", "12 张未开工工单"], ["since", "21:05"], ["released", "否"], ["owner", "调度智能体"]],
      rules: ["S-FREEZE"],
      alert: "冻结只管未开工工单；在制件不重排，所以本轮不需要质量特批。",
      nodes: [
        { id: "Frozen", x: 340, y: 200, w: 60, h: 60, kind: "state", tone: "warning", label: "已冻结", en: "Frozen" },
        { id: "Operation", x: 340, y: 58, kind: "proc", label: "工序", en: "Operation" },
        { id: "WorkOrder", x: 340, y: 342, kind: "obj", label: "工单", en: "WorkOrder" },
        { id: "SchedRule", x: 108, y: 200, kind: "rule", label: "排程规则", en: "SchedRule" },
        { id: "Scheduling", x: 566, y: 200, kind: "proc", label: "调度", en: "Scheduling" }
      ],
      edges: [["Frozen", "Operation", "冻结对象"], ["Frozen", "WorkOrder", "所属"], ["SchedRule", "Frozen", "依据"],
              ["Scheduling", "Frozen", "保持不动"]] },

    Superseded: { label: "已失效", en: "Superseded", kind: "state", type: "状态", total: 3,
      attrs: [["state_id", "ST-SP-0003"], ["object", "PROC-01-R1"], ["replaced_by", "PROC-01-R2"], ["since", "11-18"], ["recheck", "3 条知识"]],
      rules: ["P-REVISION"],
      alert: "R1 失效但已绑定的工单不自动迁移；要改绑得先过 P-REVISION-MATCH。",
      nodes: [
        { id: "Superseded", x: 340, y: 200, w: 60, h: 60, kind: "state", label: "已失效", en: "Superseded" },
        { id: "Operation", x: 340, y: 58, kind: "proc", label: "工序", en: "Operation" },
        { id: "Planning", x: 108, y: 200, kind: "proc", label: "工艺", en: "ProcessPlanning" },
        { id: "CheckRule", x: 566, y: 200, kind: "rule", label: "校核规则", en: "CheckRule" },
        { id: "Knowledge", x: 340, y: 342, kind: "obj", label: "工艺知识", en: "ProcessKnowledge" }
      ],
      edges: [["Superseded", "Operation", "旧版本"], ["Planning", "Superseded", "替换为"], ["CheckRule", "Superseded", "依据"],
              ["Knowledge", "Superseded", "版本来源"]] },

    CheckRule: { label: "校核规则", en: "CheckRule", kind: "rule", type: "规则", total: 7,
      attrs: [["rule_count", "7 条"], ["trigger_total", "206 次"], ["verdict", "204 通过 / 2 拦截"], ["owner", "工艺智能体"], ["version", "v1.1.17"]],
      rules: ["P-EQUIPMENT", "P-LABEL"],
      alert: "206 = 24+19+31+45+42+28+17。两次拦截都落在 D-014：设备资质与标签单位。",
      nodes: [
        { id: "CheckRule", x: 340, y: 200, w: 136, h: 44, kind: "rule", tone: "brand", label: "校核规则", en: "CheckRule" },
        { id: "Operation", x: 110, y: 88, kind: "proc", label: "工序", en: "Operation" },
        { id: "Equipment", x: 566, y: 88, kind: "obj", label: "设备", en: "Equipment" },
        { id: "Knowledge", x: 110, y: 312, kind: "obj", label: "工艺知识", en: "ProcessKnowledge" },
        { id: "Order", x: 566, y: 312, kind: "obj", label: "订单", en: "Order" }
      ],
      edges: [["CheckRule", "Operation", "校核"], ["CheckRule", "Equipment", "资质"], ["Knowledge", "CheckRule", "依据"],
              ["CheckRule", "Order", "规格"]] },

    SchedRule: { label: "排程规则", en: "SchedRule", kind: "rule", type: "规则", total: 5,
      attrs: [["rule_count", "5 条"], ["trigger_total", "126 次"], ["verdict", "124 通过 / 2 阻塞"], ["owner", "调度智能体"], ["version", "v1.1.17"]],
      rules: ["S-KIT-MATCH", "S-CHANGEOVER"],
      alert: "126 = 45+38+22+9+12。2 次阻塞都在候选解上：装配 96 < 齐套 127、第 3 次换机。",
      nodes: [
        { id: "SchedRule", x: 340, y: 200, w: 136, h: 44, kind: "rule", tone: "brand", label: "排程规则", en: "SchedRule" },
        { id: "Order", x: 110, y: 88, kind: "obj", label: "订单", en: "Order" },
        { id: "Equipment", x: 566, y: 88, kind: "obj", label: "设备", en: "Equipment" },
        { id: "Material", x: 110, y: 312, kind: "obj", label: "物料", en: "Material" },
        { id: "WorkOrder", x: 566, y: 312, kind: "obj", label: "工单", en: "WorkOrder" }
      ],
      edges: [["SchedRule", "Order", "优先级"], ["SchedRule", "Equipment", "窗口"], ["SchedRule", "Material", "齐套"],
              ["SchedRule", "WorkOrder", "换机上限"]] }
  };

  var TONE = {
    brand: ["var(--brand-50)", "var(--brand-400)"],
    danger: ["var(--danger-bg)", "var(--danger)"],
    warning: ["var(--warning-bg)", "var(--warning)"],
    plain: ["var(--surface-2)", "var(--border-strong)"]
  };

  function box(n) {
    var w = n.w || (n.kind === "proc" ? 128 : n.kind === "rule" ? 112 : n.kind === "state" ? 52 : 104);
    var h = n.h || (n.kind === "proc" ? 52 : n.kind === "rule" ? 38 : n.kind === "state" ? 52 : 40);
    return { cx: n.x, cy: n.y, w: w, h: h };
  }

  /* 连线从这个类的包围盒边缘出发，指向目标类边缘 —— 每个目标方向唯一，
     箭头不会在同一个出线点挤成一堆（正交折线在中心类上必然出现这个问题）。 */
  function edgePoint(b, o, round) {
    var dx = o.cx - b.cx, dy = o.cy - b.cy;
    if (!dx && !dy) return { x: b.cx, y: b.cy };
    var len = Math.sqrt(dx * dx + dy * dy);
    if (round) return { x: b.cx + dx / len * (b.w / 2), y: b.cy + dy / len * (b.w / 2) };
    var sx = dx ? (b.w / 2) / Math.abs(dx) : Infinity;
    var sy = dy ? (b.h / 2) / Math.abs(dy) : Infinity;
    var s = Math.min(sx, sy);
    return { x: b.cx + dx * s, y: b.cy + dy * s };
  }

  /* 标签放在连线中点：竖线贴右侧、横线压上方、斜线沿法线偏出去，
     三种朝向都用 text-anchor 摆正，字不会被线从中间穿过。 */
  function lineLabel(A, B) {
    var dx = B.x - A.x, dy = B.y - A.y, len = Math.sqrt(dx * dx + dy * dy) || 1;
    var mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2;
    if (Math.abs(dx) < 6) return { lx: mx + 8, ly: my + 3, la: "start" };
    if (Math.abs(dy) < 6) return { lx: mx, ly: my - 8, la: "middle" };
    var nx = dy / len, ny = -dx / len;
    return { lx: mx + nx * 9, ly: my + ny * 9 + 3, la: "middle" };
  }

  function nodeSvg(n, isCenter) {
    var b = box(n), t = TONE[n.tone || "plain"], fill = t[0], stroke = t[1];
    var sw = isCenter ? 1.6 : 1;
    var out = "";
    if (n.kind === "state") {
      var r = b.w / 2;
      out += '<circle cx="' + b.cx + '" cy="' + b.cy + '" r="' + r + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"/>';
      out += '<text class="onto-lbl' + (n.tone ? "" : " is-em") + '" x="' + b.cx + '" y="' + (b.cy - 2) + '" text-anchor="middle" style="font-size:9px"' + (n.tone === "danger" ? ' fill="var(--danger)"' : n.tone === "warning" ? ' fill="var(--warning)"' : "") + '>' + esc(n.label) + "</text>";
      out += '<text class="onto-tag" x="' + b.cx + '" y="' + (b.cy + 9) + '" text-anchor="middle" style="font-size:7px">' + esc(n.en) + "</text>";
      return out;
    }
    var rx = n.kind === "proc" ? 16 : 3;
    var dash = n.kind === "rule" ? ' stroke-dasharray="3 3"' : "";
    out += '<rect x="' + (b.cx - b.w / 2) + '" y="' + (b.cy - b.h / 2) + '" width="' + b.w + '" height="' + b.h +
      '" rx="' + rx + '" fill="' + fill + '" stroke="' + stroke + '" stroke-width="' + sw + '"' + dash + "/>";
    out += '<text class="onto-lbl is-em" x="' + b.cx + '" y="' + (b.cy - 2) + '" text-anchor="middle" style="font-size:' +
      (isCenter ? 10 : 9) + 'px">' + esc(n.label) + "</text>";
    out += '<text class="onto-tag" x="' + b.cx + '" y="' + (b.cy + 10) + '" text-anchor="middle" style="font-size:7px">' + esc(n.en) + "</text>";
    return out;
  }

  function renderOnto(cls) {
    var o = ONTO[cls], g = $("#onto-graph");
    if (!o || !g) return;
    var map = {}, i;
    for (i = 0; i < o.nodes.length; i++) map[o.nodes[i].id] = box(o.nodes[i]);

    var mid = "onto-ar-" + cls;
    var svg = '<svg viewBox="0 0 680 400" role="img" aria-label="业务本体子图：以' + esc(o.label) + '为中心">';
    svg += '<defs><marker id="' + mid + '" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="7" markerHeight="7" orient="auto">' +
      '<path d="M0,0 L8,4 L0,8 z" fill="var(--link-onto)"/></marker></defs>';

    /* 先画线，再画节点，避免线压在节点上 */
    svg += '<g stroke="var(--link-onto)" stroke-width="1" fill="none" marker-end="url(#' + mid + ')">';
    var labels = [];
    for (i = 0; i < o.edges.length; i++) {
      var e = o.edges[i], na = map[e[0]], nb = map[e[1]];
      if (!na || !nb) continue;
      var p1 = edgePoint(na, nb, o.nodes[0].kind === "state" && e[0] === o.nodes[0].id);
      var p2 = edgePoint(nb, na, o.nodes[0].kind === "state" && e[1] === o.nodes[0].id);
      /* 端点缩进 2px，箭头不扎进描边里 */
      var vx = p2.x - p1.x, vy = p2.y - p1.y, vl = Math.sqrt(vx * vx + vy * vy) || 1;
      p1 = { x: p1.x + vx / vl * 2, y: p1.y + vy / vl * 2 };
      p2 = { x: p2.x - vx / vl * 2, y: p2.y - vy / vl * 2 };
      svg += '<path d="M' + p1.x + "," + p1.y + " L" + p2.x + "," + p2.y + '"/>';
      var lb = lineLabel(p1, p2);
      labels.push('<text class="onto-tag" x="' + lb.lx + '" y="' + lb.ly + '" text-anchor="' + lb.la + '"' +
        ' style="font-size:8px;paint-order:stroke;stroke:var(--surface-inset);stroke-width:3.5px;stroke-linejoin:round">' + esc(e[2]) + "</text>");
    }
    svg += "</g>";
    svg += "<g>" + labels.join("") + "</g>";

    svg += "<g>";
    for (i = 0; i < o.nodes.length; i++) svg += nodeSvg(o.nodes[i], i === 0);
    svg += "</g>";

    /* 图例：四类元素 + 链接口径 */
    svg += '<g><rect x="112" y="386" width="10" height="8" rx="1" fill="var(--surface-2)" stroke="var(--border-strong)"/>' +
      '<text class="onto-tag" x="126" y="394" style="font-size:8px">对象</text>' +
      '<rect x="172" y="386" width="10" height="8" rx="4" fill="var(--brand-25)" stroke="var(--brand-500)"/>' +
      '<text class="onto-tag" x="186" y="394" style="font-size:8px">过程</text>' +
      '<circle cx="238" cy="390" r="4.5" fill="var(--danger-bg)" stroke="var(--danger)"/>' +
      '<text class="onto-tag" x="246" y="394" style="font-size:8px">状态</text>' +
      '<rect x="292" y="386" width="10" height="8" rx="1" fill="var(--surface-2)" stroke="var(--warning)" stroke-dasharray="2 2"/>' +
      '<text class="onto-tag" x="306" y="394" style="font-size:8px">规则</text>' +
      '<text class="onto-tag" x="360" y="394" style="font-size:8px">链接：施事 / 工具 / 条件 / 结果</text></g>';

    svg += "</svg>";
    g.innerHTML = svg;

    var t = $("#onto-title"); if (t) t.textContent = "本体图 · 以" + o.label + "为中心";
    var m = $("#onto-meta"); if (m) m.textContent = o.nodes.length + " 节点 / " + o.edges.length + " 链接";

    /* 链接明细：与上图同源，点一行就把中心切到对端 */
    var lt = $("#onto-links");
    if (lt) {
      var byId = {};
      for (i = 0; i < o.nodes.length; i++) byId[o.nodes[i].id] = o.nodes[i];
      lt.innerHTML = o.edges.map(function (e) {
        var a = byId[e[0]], b = byId[e[1]];
        if (!a || !b) return "";
        var to = e[0] === o.nodes[0].id ? b : a;
        /* 节点 id 为了画图缩写（Knowledge / Planning），类名以 en 为准 */
        var key = ONTO[to.en] ? to.en : to.id;
        return '<tr data-cls="' + key + '"><td>' + esc(a.label) + ' <span class="mono xs muted">' + esc(a.en) + "</span></td>" +
          '<td class="mono">' + esc(e[2]) + "</td>" +
          "<td>" + esc(b.label) + ' <span class="mono xs muted">' + esc(b.en) + "</span></td></tr>";
      }).join("");
    }
    var ltt = $("#onto-links-title"); if (ltt) ltt.textContent = "链接明细 · " + o.label;

    /* 脚注从链接标签自动生成，避免手写一句话和图上标签对不上 */
    var kinds = [];
    for (i = 0; i < o.edges.length; i++) if (kinds.indexOf(o.edges[i][2]) < 0) kinds.push(o.edges[i][2]);
    var gn = $("#onto-note");
    if (gn) gn.textContent = "当前以「" + o.label + "」为中心：" + o.nodes.length + " 个类、由 " + o.edges.length +
      " 条链接相连（" + kinds.join(" / ") + "）。切换左侧类树，本图与类详情一起重绘。";

    /* 左侧类详情 */
    var ct = $("#cls-title"); if (ct) ct.textContent = "类详情 · " + o.label;
    var ctag = $("#cls-tag"); if (ctag) ctag.textContent = o.en;
    var body = $("#cls-body");
    if (!body) return;
    var rules = o.rules.map(function (r) {
      return '<button class="evi" data-goto="p9" data-rule-jump="' + r + '">' + r + "</button>";
    }).join("");
    body.innerHTML =
      '<div class="row-wrap"><span class="tag tag-outline">' + o.type + "类</span>" +
        '<span class="chip">实例 <b>' + o.total + "</b></span>" +
        '<span class="chip">链接 <b>' + o.edges.length + "</b></span></div>" +
      '<dl class="kv">' + o.attrs.map(function (a) {
        var v = String(a[1]);
        var m2 = /[0-9]/.test(v) ? ' class="mono"' : "";
        return "<dt>" + esc(a[0]) + "</dt><dd" + m2 + ">" + esc(v) + "</dd>";
      }).join("") + "</dl>" +
      '<hr class="divider">' +
      '<div class="row-between"><span class="xs muted">实例数</span><span class="num strong">' + o.total + "</span></div>" +
      '<div class="stack-sm"><span class="xs muted">关联规则</span><div class="row-wrap">' + rules + "</div></div>" +
      (o.alert ? '<div class="alert alert-info" style="margin-top:4px"><span class="a-ic">i</span><div class="a-body">' + esc(o.alert) + "</div></div>" : "") +
      '<div class="row-wrap">' +
        '<button class="btn btn-primary btn-sm" data-toast="已打开 ' + o.total + " 个" + esc(o.label) + '实例列表" data-toast-type="info">查看实例</button>' +
        '<button class="btn btn-secondary btn-sm" data-goto="p9">规则库</button>' +
      "</div>";

    $$("#onto-tree [data-cls]").forEach(function (x) {
      x.classList.toggle("is-on", x.getAttribute("data-cls") === cls);
    });
  }

  /* ------------------------------------------------------------ 3.6 工艺知识：按分类过滤 */
  /* 6 类共 128 条、被引用 412 次、命中 313 次 —— 下面每类的 total / cites / hits 三项相加
     必须等于页面顶部的 128 / 412 / 313，改数时一起改。 */
  var CATS = {
    RouteTemplate: { label: "工艺路线模板", en: "RouteTemplate", total: 18, cites: 46, hits: 36, desc: "一段工序该按什么顺序走；改路线要评审，改参数不用。", rows: [
      ["KB-041", "蒙皮类四段标准路线", "CAPP · 标准路线库", 7, "21:05 · WO-014-01", "生效"],
      ["KB-003", "备料节拍与前置时间", "WO-002-01 实测", 18, "20:41 · WO-002-01", "生效"],
      ["KB-030", "包装防护与周转规范", "WO-024-01", 9, "20:12 · WO-024-01", "生效"],
      ["KB-046", "框梁类五段路线", "CAPP · 标准路线库", 4, "20:36 · WO-018-01", "生效"],
      ["KB-052", "钛合金件真空退火路线", "ARC-06 工艺评审", 3, "11-27 · WO-021-01", "生效"],
      ["KB-058", "小批插单快速路线", "WO-025-02 实测", 2, "21:02 · WO-025-02", "待评审"]
    ] },
    ProcessWindow: { label: "参数窗口", en: "ProcessWindow", total: 42, cites: 168, hits: 126, desc: "每个参数的可用区间；草案引用时只认窗口，不认「上次这么干过」。", rows: [
      ["KB-014", "超高压成形压力窗口", "PROC-02 · R2", 37, "21:05 · WO-014-01", "生效"],
      ["KB-021", "薄壁件装夹与支撑方案", "PROC-02-R2", 22, "21:04 · WO-014-01", "生效"],
      ["KB-062", "回弹补偿角窗口", "PROC-02 · R2", 24, "21:05 · WO-014-01", "生效"],
      ["KB-068", "铆接压铆力窗口", "WO-018-01 实测", 18, "20:52 · WO-018-01", "生效"],
      ["KB-073", "化铣槽深速率窗口", "CAPP · PROC-05", 15, "11-29 · WO-021-01", "生效"],
      ["KB-079", "固化升温速率窗口", "ARC-04 试验报告", 12, "11-26 · WO-024-01", "生效"]
    ] },
    FailureMode: { label: "失效模式", en: "FailureMode", total: 26, cites: 71, hits: 55, desc: "见过的坏法都在这：形态、成因、处置时限。工艺智能体先查这库，再决定要不要试模。", rows: [
      ["KB-019", "蒙皮起皱失效模式库", "历史 8 批次", 26, "20:30 · WO-025-01", "生效"],
      ["KB-084", "回弹超差 F-05", "历史 6 批次", 13, "20:30 · WO-025-01", "生效"],
      ["KB-089", "铆钉镦头裂纹 F-02", "失效库 ARC-07", 10, "11-28 · WO-018-01", "生效"],
      ["KB-093", "化铣局部过腐蚀 F-06", "失效库 ARC-07", 7, "11-27 · WO-021-01", "生效"],
      ["KB-097", "装配应力裂纹 F-08", "历史 3 批次", 5, "11-25 · WO-003-02", "待复核"],
      ["KB-101", "胶接脱粘 F-07", "ARC-04 试验报告", 3, "11-24 · WO-024-01", "生效"]
    ] },
    MatEquip: { label: "材料-设备匹配", en: "MatEquip", total: 15, cites: 58, hits: 44, desc: "什么材料只能上哪台机；这张表由审批附件直接生成，是 P-EQUIPMENT 的事实来源。", rows: [
      ["KB-007", "主体装配设备资质清单", "ARC-01 审批附件", 42, "21:05 · 拦截 P-EQUIPMENT", "待复核"],
      ["KB-103", "2024-T3 与成形压机匹配表", "ARC-01 审批附件", 5, "21:05 · WO-001-02", "生效"],
      ["KB-106", "7075-T6 与热处理炉匹配表", "ARC-01 审批附件", 4, "11-28 · WO-018-01", "生效"],
      ["KB-109", "TC4 与真空炉匹配表", "ARC-06 工艺评审", 3, "11-27 · WO-021-01", "生效"],
      ["KB-112", "铆接枪与钉径匹配表", "工装台账", 2, "11-26 · WO-018-01", "生效"],
      ["KB-115", "化铣槽与吊具匹配表", "工装台账", 1, "11-22 · WO-021-01", "待复核"]
    ] },
    InspectSpec: { label: "检验规范", en: "InspectSpec", total: 19, cites: 52, hits: 40, desc: "判定口径写死在规范里：全检还是抽检、超差怎么处置，不留在班组长手上。", rows: [
      ["KB-011", "首件全检判定准则", "WO-023-01", 15, "20:58 · WO-023-01", "生效"],
      ["KB-117", "蒙皮外形公差检验规范", "WO-023-01", 10, "20:58 · WO-023-01", "生效"],
      ["KB-119", "铆接质量目视 + 敲击规范", "WO-018-01", 8, "20:52 · WO-018-01", "生效"],
      ["KB-121", "化铣槽深超声测厚规范", "CAPP · PROC-05", 6, "11-29 · WO-021-01", "生效"],
      ["KB-123", "表面处理膜厚检验规范", "ARC-04", 4, "11-25 · WO-024-01", "生效"],
      ["KB-125", "包装前终检清单", "WO-024-01", 3, "20:12 · WO-024-01", "待评审"]
    ] },
    CaseRef: { label: "工单案例", en: "CaseRef", total: 8, cites: 17, hits: 12, desc: "跑过的单子本身就是知识：一次交期压缩、一次返工、一次换机，都能被下一次引用。", rows: [
      ["KB-025", "插单快速换型方案", "WO-025-02", 4, "21:02 · WO-025-02", "待评审"],
      ["KB-126", "WO-023 交期压缩 416 min 案例", "WO-023-01", 3, "20:58 · WO-023-01", "生效"],
      ["KB-127", "WO-024 包装返工案例", "WO-024-01", 3, "20:12 · WO-024-01", "生效"],
      ["KB-128", "WO-018 换机上限案例", "WO-018-01", 2, "11-28 · WO-018-01", "生效"],
      ["KB-116", "WO-002 到线延误 17 min 案例", "WO-002-01", 2, "20:41 · WO-002-01", "生效"],
      ["KB-120", "WO-025 P0 插单案例", "WO-025-02", 1, "21:02 · WO-025-02", "待评审"]
    ] }
  };

  function kbSt(st) {
    if (st === "生效") return '<span class="st st-done"><span class="sym">✓</span>生效</span>';
    if (st === "待评审") return '<span class="st st-confirm"><span class="sym">◐</span>待评审</span>';
    return '<span class="st st-todo"><span class="sym">▲</span>待复核</span>';
  }

  function renderCat(key) {
    var c = CATS[key], tb = $("#kb-rows");
    if (!c || !tb) return;
    tb.innerHTML = c.rows.map(function (r) {
      var risk = r[5] === "待复核" ? ' class="is-risk"' : "";
      return "<tr" + risk + ' data-kb="' + r[0] + '" data-drawer-open="#dw-kb">' +
        '<td class="td-strong mono">' + r[0] + "</td>" +
        "<td>" + esc(r[1]) + "</td>" +
        "<td>" + esc(c.label) + "</td>" +
        '<td class="mono">' + esc(r[2]) + "</td>" +
        '<td class="num-cell num">' + r[3] + "</td>" +
        '<td class="mono">' + esc(r[4]) + "</td>" +
        "<td>" + kbSt(r[5]) + "</td></tr>";
    }).join("");

    var sub = $("#kb-sub");
    if (sub) sub.textContent = c.label + " · 按最近引用排序 · 首屏 " + c.rows.length + " 条";
    var cnt = $("#kb-count");
    if (cnt) cnt.innerHTML = "共 " + c.total + " 条";
    var foot = $("#kb-foot");
    if (foot) foot.textContent = c.desc + " 本类被本体引用 " + c.cites + " 次，其中 " + c.hits + " 次进入草案（命中 " +
      Math.round(c.hits / c.cites * 100) + "%）。";

    $$("#cat-tree [data-cat]").forEach(function (x) {
      x.classList.toggle("is-on", x.getAttribute("data-cat") === key);
    });
  }

  /* ------------------------------------------------------------ 4. 事件绑定 */
  D.addEventListener("click", function (e) {
    var cell = e.target.closest("[data-eq]");
    if (cell) {
      var code = cell.getAttribute("data-eq");
      var src = cell.classList.contains("eq-cell") ? cell : $('.eq-cell[data-eq="' + code + '"]');
      var state = !src ? "idle"
        : src.classList.contains("is-fault") ? "fault"
        : src.classList.contains("is-run") ? "run" : "idle";
      renderEq(code, state);
      return;
    }
    var kb = e.target.closest("[data-kb]");
    if (kb) { renderKb(kb.getAttribute("data-kb")); return; }

    /* 类树：切换本体类 → 左侧类详情 + 右侧本体图一起重绘 */
    var cl = e.target.closest("[data-cls]");
    if (cl) { renderOnto(cl.getAttribute("data-cls")); return; }

    /* 工艺知识：切换分类 → 右侧条目表、计数、脚注一起换 */
    var ct = e.target.closest("[data-cat]");
    if (ct) { renderCat(ct.getAttribute("data-cat")); return; }

    var ro = e.target.closest("[data-rule-open]");
    if (ro) { renderRuleDrawer(ro.getAttribute("data-rule-open")); return; }

    var rl = e.target.closest("[data-rule]");
    if (rl) {
      var id = rl.getAttribute("data-rule");
      renderRuleInline(id);
      $$("[data-rule]").forEach(function (x) { x.classList.toggle("is-on", x === rl); });
      return;
    }

    var rj = e.target.closest("[data-rule-jump]");
    if (rj) { setTimeout(function () { renderRuleInline(rj.getAttribute("data-rule-jump")); }, 30); }

    /* 嵌入式对话（P1 右侧常驻面板）：聚焦输入框，替代弹出抽屉 */
    var df = e.target.closest("[data-dock-focus]");
    if (df) {
      var di = $("#dock-chat-input");
      if (di) { di.scrollIntoView({ block: "nearest", behavior: "smooth" }); di.focus(); }
    }

    /* 复盘采纳 → 工艺知识待评审联动 */
    var ad = e.target.closest("[data-adopt]");
    if (ad) {
      var cid = ad.getAttribute("data-adopt");
      var row = $('[data-cand="' + cid + '"]');
      if (row && row.getAttribute("data-state") !== "done") {
        row.setAttribute("data-state", "done");
        var slot = $("[data-cand-status]", row);
        if (slot) slot.innerHTML = '<span class="tag tag-success">✓ 已受理 · 排入 v1.1.18</span>';
        ad.setAttribute("disabled", "disabled");
        ad.textContent = "已采纳";
        refreshPending();
      }
    }
  });

  function refreshPending() {
    var n = $$('[data-cand]').filter(function (r) { return r.getAttribute("data-state") === "pending"; }).length;
    var slot = $("#kb-pending");
    if (slot) slot.textContent = n;
  }

  /* ------------------------------------------------------------ 5. 初始化 */
  function boot() {
    /* 默认设备卡：与矩阵中唯一的停机设备保持一致 */
    if ($("#eq-body")) renderEq("EQ-BODY-01", "fault");
    if ($("#rule-detail")) renderRuleInline("P-EQUIPMENT");
    if ($("#kb-body")) renderKb("KB-014");
    /* 本体中心：默认选中「设备」（与类树 is-on 一致） */
    if ($("#onto-graph")) renderOnto("Equipment");
    /* 工艺知识：默认选中「参数窗口」（与分类树 is-on 一致） */
    if ($("#kb-rows")) renderCat("ProcessWindow");
    refreshPending();
  }
  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", boot);
  else boot();
})();

/* ============================================================
   6. P1 模拟仿真：事件按时间线下发 → 人员/智能体核对 → 页面动态变化
   状态显示在顶栏按钮左侧的轮动条（不占版面，状态更新滚动刷新），
   支持 ×1/×2/×4 与暂停/继续（运行中暂停按钮高亮）。
   节奏（×1 慢速档，时间轴按每步实际小项数量动态生成）：
   下发停留 1.4s → 面板内小项逐个流转（每项 0.85s，能看到当前
   核对的具体内容）→ 通过展示 1s → 步间停顿 0.9s → 下一步；
   全程约 80s，×2/×4 可加快；暂停/继续从中断处接着核对。
   页面联动三层：
   ① 节点带 S01–S09 轮转高亮 + 自动切换环节面板；
   ② 面板内部小节点（订单行/工单/设备/事件 chip/指标卡）逐项流转；
   ③ 徽标 / 摘要条 / S07 / S09 数字联动刷新 + 动作日志与右侧
      智能体对话追加。
   ============================================================ */
(function () {
  var D = document;
  function $(s, r) { return (r || D).querySelector(s); }
  function $$(s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); }
  function esc(s) {
    return String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  }

  var p1 = $("#p1");
  if (!p1 || !$("#sim-run")) return;

  var btn = $("#sim-run");
  var btnT = $(".sim-btn-t", btn);
  var tk = $("#sim-ticker");
  var tkTxt = $("#sim-tk-txt");
  var pauseBtn = $("#sim-pause");
  var speedBtn = $("#sim-speed");
  var resetBtn = $("#sim-reset");

  /* ---- 中枢协作辐射图元素（P1 顶部，随仿真动态联动） ---- */
  var cmMap = $("#collab-map");
  var cmBrain = cmMap ? $(".cm-brain", cmMap) : null;
  var cmState = $("#cm-brain-state");
  var cmTask = $("#cm-brain-task");
  var cmCoop = $("#cm-coop");
  var cmEvid = $("#cm-evid");
  var clockEl = $(".topbar .clock", p1);
  var chatBd = $("#dock-chat .dock-chat-bd");
  var chatAnchor = $("#dock-chat .chat-wrap .alert.alert-info");
  var logTb = $("#sim-log-tb");

  var SPEEDS = [1, 2, 4];
  var speedIx = 0;
  var PER_ITEM = 850;    /* 每个小项核对停留(ms) */
  var DISPATCH = 1400;   /* 下发 → 开始核对 的停留 */
  var DONE_HOLD = 1000;  /* 通过结果的展示停留 */
  var GAP = 900;         /* 步间停顿 */
  var START_DELAY = 600;
  var TAIL_MS = 2600;
  var TK_IDLE = "待启动 · 点击「模拟仿真」运行 SIM-C";

  /* ---- 部门/智能体映射（tag → 卡片名 + 回传话术） ---- */
  var CM_DEPT = {
    S01: { name: "计划部 · 王敏", relay: "ORD-025 插队合法性核对完成：P0 优先级 0 生效，已插入受影响单队列顶部；证据 S-PRIORITY 已回传中枢。" },
    S02: { name: "工艺组 · 李工", relay: "WO-014-01 改绑 PROC-02-R2 核对有效：ARC-01 审批链完整，label_offset 1.5 mm 复核通过；证据 P-ROUTE 已回传中枢。" },
    S03: { name: "排产智能体", relay: "重排窗口复算完成：LINE-B 负载 91→94%，班次窗口可行、换机 2 次 ≤ 阈值；证据 S-CALENDAR 已回传中枢。" },
    S04: { name: "设备部 · 张强", relay: "EQ-BODY-01 → 02 改派核对完成：EQ-BODY-02 在允许清单内，112% 速度在阈值内；证据 P-EQUIPMENT 已回传中枢。" },
    S05: { name: "物流部 · 陈芳", relay: "补货路径仿真完成：MAT-KIT-06 到齐时间 127→87 分钟（提前 40 min），配送资源已锁定；证据 S-KIT-MATCH 已回传中枢。" },
    S06: { name: "车间执行 · 赵磊", relay: "12 张冻结单解冻窗口核对完成：新窗口人力与物料齐套、无需加班；证据 S-FREEZE 已回传中枢。" },
    S07: { name: "质量部 · 周洁", relay: "剩余 2 事件（EV-05 / EV-06）复核全部闭环，无需进入 R2 轮；证据 S-RECHECK 已回传中枢。" }
  };
  var CM_IDLE_SUB = { s1: "订单接入核对", s2: "工单拆分核对", s3: "生产排程核对", s4: "设备匹配核对", s5: "配送转运核对", s6: "执行监控核对", s7: "异常识别复核", s8: "供应商到料协同", s9: "库位齐套协同" };

  var SNAP = null;
  var SCHED = [];
  var fired = 0, elapsed = 0, runT0 = 0, lastBeat = 0;
  var running = false, done = false, paused = false, timer = 0;

  /* ---- 事件脚本：tab=联动环节，sel=面板内逐项流转的小节点选择器，
         badge=节点徽标改写，fx=面板联动，say=右侧对话追加，log=动作日志行 ---- */
  var STEPS = [
    { t: "21:09:00", tag: "启动", tab: null, sel: null, ev: "载入第 65 分钟全量快照", to: "调度智能体", act: "锁定 25 单 / 45 工单 / 42 台设备基准", ok: "基准确认 · 仿真时钟启动",
      log: { n: "SIM", a: "启动全流程仿真 SIM-C", o: "快照 65min", r: "—" },
      say: "演示仿真 SIM-C 已启动：9 项事件将按时间顺序展示部门和智能体的核对过程。进度见右上角。此操作不会向生产系统下发任务。",
      refs: ["SIM-C · 仿真批次", "快照 · 第 65 分钟", "慢速档 · ×1"] },
    { t: "21:09:18", tag: "S01", tab: "s1", sel: "tbody tr", ev: "EV-01 插单 ORD-025（P0）", to: "计划员 · 王敏", act: "核对插队合法性", ok: "插队合法 · 优先级 0 生效",
      log: { n: "S01", a: "核对插单优先级", o: "ORD-025", r: "S-PRIORITY" } },
    { t: "21:09:36", tag: "S02", tab: "s2", sel: ".list-item", ev: "EV-07 改绑 PROC-02-R2", to: "工艺工程师 · 李工", act: "核对工艺版本与 ARC-01 审批", ok: "审批有效 · label_offset 1.5 mm 复核通过",
      log: { n: "S02", a: "核对工艺版本改绑", o: "WO-014-01", r: "P-ROUTE" } },
    { t: "21:09:52", tag: "S03", tab: "s3", sel: ".list-item", ev: "重排窗口校验（LINE-B 91→94%）", to: "调度智能体", act: "校验班次窗口与换机次数", ok: "窗口可行 · 换机 2 次 ≤ 阈值",
      log: { n: "S03", a: "复算重排窗口负载", o: "LINE-B", r: "S-CALENDAR" } },
    { t: "21:10:10", tag: "S04", tab: "s4", sel: "tbody tr", ev: "EQ-BODY-01 → 02 改派", to: "设备主管 · 张强", act: "核对允许清单 / 班次 / 速度阈值", ok: "EQ-BODY-02 资格 ✓ · 112% 在阈值内",
      log: { n: "S04", a: "核对改派设备资格", o: "EQ-BODY-02", r: "P-EQUIPMENT" } },
    { t: "21:10:28", tag: "S05", tab: "s5", sel: ".list-item", ev: "MAT-KIT-06 补货路径仿真", to: "仓储主管 · 陈芳", act: "仿真配送路径与到齐时间", ok: "第 87 分钟到齐（提前 40 min）",
      badge: ["s5", "补料 −40 min ✓"],
      log: { n: "S05", a: "仿真补货到齐时间", o: "MAT-KIT-06", r: "S-KIT-MATCH" },
      say: "关键发现：仿真把 MAT-KIT-06 的到齐时间从第 127 分钟提前到第 87 分钟（提前 40 min），ORD-006 等料单可以回到可承诺范围。",
      refs: ["S-KIT-MATCH · 齐套校验", "MAT-KIT-06 · 127→87 min"] },
    { t: "21:10:46", tag: "S06", tab: "s6", sel: ".metric-cell", ev: "12 张冻结单解冻窗口", to: "车间班组长 · 赵磊", act: "核对解冻窗口、人力与物料", ok: "新窗口可承接 · 无需加班",
      log: { n: "S06", a: "核对冻结单解冻窗口", o: "12 张", r: "S-FREEZE" } },
    { t: "21:11:04", tag: "S07", tab: "s7", sel: ".row-wrap .chip", ev: "复检余量 EV-05 / EV-06", to: "质量工程师 · 周洁 + 调度智能体", act: "复核剩余 2 事件是否闭环", ok: "全部清零 · 无需进入 R2 轮",
      badge: ["s7", "0 事件 · 清零 ✓"], fx: "s7",
      log: { n: "S07", a: "复检剩余事件闭环", o: "EV-05…06", r: "S-RECHECK" } },
    { t: "21:11:22", tag: "S09", tab: "s9", sel: ".metric-cell", ev: "全流程预测刷新 + 报告归档", to: "调度智能体", act: "按仿真结论重算耗时 / 成本 / 达交", ok: "583 min · ¥284,300 · 达交 24/25",
      badge: ["s9", "预计 583 min"], fx: "s9",
      log: { n: "S09", a: "输出仿真报告 SIM-C", o: "PLAN-A", r: "—" },
      say: "仿真结论：处置回路 R2 免除，预测刷新为总耗时 583 min（−40）、总成本 ¥284,300（−2,100）、达交 24/25（ORD-006 回归可承诺）。",
      refs: ["S09 · 预测已刷新", "R2 · 免除", "达交 24/25"] }
  ];

  /* ---- 首跑快照：保存原始 DOM 口径，重播时还原 ---- */
  function snapshot() {
    if (SNAP) return;
    SNAP = {
      badges: {},
      foot: ($("#p1 .flow-foot") || {}).innerHTML || "",
      clock: clockEl ? clockEl.innerHTML : "",
      s7: ($('[data-panel="s7"] .card-bd') || {}).innerHTML || "",
      s9: ($('[data-panel="s9"] .card-bd') || {}).innerHTML || ""
    };
    ["s5", "s7", "s9"].forEach(function (k) {
      var n = $('.flow-node[data-tab="' + k + '"] .fn-m', p1);
      SNAP.badges[k] = n ? n.textContent : "";
    });
  }

  /* ---- 预收集每步面板内的小项（在原始口径下查询，供动态时间轴与逐项流转） ---- */
  function collectItems() {
    STEPS.forEach(function (s) {
      if (s.tab && s.sel) {
        var panel = $('[data-panel="' + s.tab + '"] .card-bd', p1);
        s._els = panel ? $$(s.sel, panel) : [];
      } else {
        s._els = [];
      }
    });
  }

  /* ---- 顶栏轮动条 ---- */
  function setTk(html, mode) {
    if (!tkTxt || !tk) return;
    tkTxt.innerHTML = html;
    tk.setAttribute("data-mode", mode || "idle");
    tkTxt.classList.remove("tk-roll");
    void tkTxt.offsetWidth;
    tkTxt.classList.add("tk-roll");
  }

  /* ---- 辐射图联动：大脑状态 / 连线 / 卡片 / 计数 ---- */
  var cmCounts = { coop: 0, evid: 0 };
  function cmSet(state, cls, task) {
    if (!cmBrain) return;
    cmState.textContent = state;
    cmTask.textContent = task;
    cmBrain.classList.remove("is-run", "is-back");
    if (cls) cmBrain.classList.add(cls);
  }
  function cmId(tag) { return tag.toLowerCase().replace(/^s0/, "s"); }  /* S01 → s1 */
  function cmLink(tag, cls) {
    if (!cmMap) return;
    var lk = $("#cm-lk-" + cmId(tag), cmMap);
    if (lk) { lk.classList.remove("is-dispatch", "is-returned"); if (cls) lk.classList.add(cls); }
  }
  function cmCard(tag, cls, sub, doing) {
    if (!cmMap) return;
    var card = $("#cm-" + cmId(tag), cmMap);
    if (!card) return;
    card.classList.remove("is-dispatch", "is-returned");
    if (cls) card.classList.add(cls);
    if (sub !== undefined) { var i = $(".cm-card-t i", card); if (i) i.textContent = sub; }
    if (doing !== undefined) { var d = $(".cm-doing", card); if (d) d.textContent = doing; }
  }
  /* 协同智能体卫星位点亮（S02 → 工艺智能体协同，S07 → 调度智能体协同） */
  function cmAssist(tag, on) {
    if (!cmMap) return;
    var id = tag === "S02" ? "cm-a2" : (tag === "S07" ? "cm-a1" : null);
    if (!id) return;
    var el = $("#" + id, cmMap);
    if (el) el.classList.toggle("is-assist", !!on);
  }
  function cmCount() {
    if (!cmMap) return;
    cmCoop.textContent = cmCounts.coop + " 个部门与智能体协作中";
    cmEvid.textContent = "已收证据 " + cmCounts.evid + " / 7";
  }
  function cmReset() {
    cmCounts.coop = 0; cmCounts.evid = 0;
    if (!cmMap) return;
    cmMap.classList.remove("is-running", "is-beat");
    $$(".cm-card", cmMap).forEach(function (c) {
      c.classList.remove("is-dispatch", "is-returned");
      var key = (c.id || "").replace("cm-", "");
      var i = $(".cm-card-t i", c);
      if (i && CM_IDLE_SUB[key]) i.textContent = CM_IDLE_SUB[key];
      var d = $(".cm-doing", c); if (d) d.textContent = "";
    });
    $$(".cm-link", cmMap).forEach(function (l) { l.classList.remove("is-dispatch", "is-returned"); });
    $$(".cm-sat", cmMap).forEach(function (s) { s.classList.remove("is-assist"); });
    cmSet("生产协调节点 · 待机", null, "等待仿真启动 · 点击「模拟仿真」");
    cmCount();
  }
  /* 多智能体回传消息：部门/智能体 → 中枢（对话面板，左侧紫条标识） */
  function addRelay(s, dp) {
    if (!chatAnchor) return;
    var div = D.createElement("div");
    div.className = "chat-msg who-a is-relay";
    div.setAttribute("data-sim-msg", "1");
    var refs = s.log && s.log.r && s.log.r !== "—"
      ? '<div class="chat-ref"><span class="chat-chip">' + esc(s.log.r) + ' · 证据已归档</span></div>' : "";
    div.innerHTML = '<div class="cm-t">' + s.t + ' · ' + esc(dp.name) + '（回传）</div>' + esc(dp.relay) + refs;
    chatAnchor.parentNode.insertBefore(div, chatAnchor);
    if (chatBd) chatBd.scrollTop = chatBd.scrollHeight;
  }

  /* ---- 页面动态：日志行 ---- */
  function addLog(s) {
    if (!logTb || !s.log) return;
    var tr = D.createElement("tr");
    tr.setAttribute("data-sim-row", "1");
    tr.innerHTML = '<td class="mono">' + s.t + '</td>' +
      '<td class="mono">' + esc(s.log.n) + '</td>' +
      '<td>' + esc(s.log.a) + '</td>' +
      '<td class="mono">' + esc(s.log.o) + '</td>' +
      '<td><span class="mono xs">' + esc(s.log.r) + '</span></td>' +
      '<td><span class="st st-done"><span class="sym">✓</span>通过</span></td>';
    logTb.insertBefore(tr, logTb.firstChild);
  }

  /* ---- 页面动态：右侧智能体对话 ---- */
  function addChat(s) {
    if (!chatAnchor || !s.say) return;
    var div = D.createElement("div");
    div.className = "chat-msg who-a";
    div.setAttribute("data-sim-msg", "1");
    var refs = s.refs ? '<div class="chat-ref">' + s.refs.map(function (r) {
      return '<span class="chat-chip">' + esc(r) + '</span>';
    }).join("") + '</div>' : "";
    div.innerHTML = '<div class="cm-t">' + s.t + ' · 调度智能体（仿真 SIM-C）</div>' + esc(s.say) + refs;
    chatAnchor.parentNode.insertBefore(div, chatAnchor);
    if (chatBd) chatBd.scrollTop = chatBd.scrollHeight;
  }

  /* ---- 面板联动：S07 复检清零 ---- */
  function fxS7() {
    var panel = $('[data-panel="s7"] .card-bd');
    if (!panel) return;
    $(".metric-cell", panel) && $$(".metric-cell", panel).forEach(function (c) {
      if (c.textContent.indexOf("需人工决策") > -1) {
        var v = $(".mc-v", c); if (v) v.innerHTML = "24<small>/25</small>";
        var m = $(".mc-m", c); if (m) m.textContent = "仅 ORD-023 需人工决策";
      }
    });
    var r2 = $(".loop-round.is-wait", panel);
    if (r2) {
      r2.classList.remove("is-wait"); r2.classList.add("is-done");
      var tg = $(".lr-tag", r2); if (tg) tg.textContent = "R2 · 已免除";
      var tt = $(".lr-t", r2); if (tt) tt.textContent = "复检清零 · 未触发";
      var dd = $(".lr-desc", r2);
      if (dd) dd.textContent = "仿真 SIM-C 确认剩余 2 事件（EV-05 / EV-06）全部闭环，R2 解除待命；如后续出现新异常，回路仍可随时启用（上限 3 轮）。";
    }
    var tips = $$("p.xs.muted", panel);
    if (tips.length) tips[tips.length - 1].textContent =
      "仿真 SIM-C 结论：方案 A 的样例核对已完成，剩余事件已处理。点击「确认或驳回」只更新当前演示页面。";
  }

  /* ---- 面板联动：S09 预测刷新 + 摘要条 ---- */
  function fxFoot() {
    var foot = $("#p1 .flow-foot");
    if (!foot) return;
    foot.innerHTML =
      '<span class="ff-k">S09 完工输出 · 仿真已确认</span>' +
      '<span class="ff-v">预计全流程总耗时 <b>583 min</b><small>R1 实耗 +38 · R2 已免除</small></span>' +
      '<span class="ff-sep"></span>' +
      '<span class="ff-v">预计总成本 <b>¥284,300</b><small>244 件 · 均摊 1,165 元/件</small></span>' +
      '<span class="ff-sep"></span>' +
      '<span class="ff-v">预计达成交期 <b>24/25</b></span>' +
      '<span class="spacer"></span>' +
      '<span class="xs muted">仿真 SIM-C · 9 项事件全部核对通过</span>';
  }

  function fxS9() {
    var panel = $('[data-panel="s9"] .card-bd');
    if (!panel) return;
    $$(".metric-cell", panel).forEach(function (c) {
      var l = $(".mc-l", c) ? $(".mc-l", c).textContent : "";
      if (l.indexOf("总耗时") > -1) {
        var v = $(".mc-v", c); if (v) v.innerHTML = "583<small> min</small>";
        var m = $(".mc-m", c); if (m) m.textContent = "开班 0 → 预计完工 · R1 +38 · R2 已免除";
      }
      if (l.indexOf("总成本") > -1) {
        var v2 = $(".mc-v", c); if (v2) v2.textContent = "¥284,300";
        var m2 = $(".mc-m", c); if (m2) m2.textContent = "244 件 · 均摊 1,165 元/件";
      }
      if (l.indexOf("达成交期") > -1) {
        var v3 = $(".mc-v", c); if (v3) v3.innerHTML = "24<small>/25</small>";
        var m3 = $(".mc-m", c); if (m3) m3.textContent = "仅 ORD-023 需人工决策";
      }
    });
    var grid = panel.querySelector('div[style*="grid-template-columns"]');
    if (grid && grid.children.length >= 2) {
      var timeCol = grid.children[0], costCol = grid.children[1];
      $$(".row-between", timeCol).forEach(function (r) {
        if (r.textContent.indexOf("物料等待") > -1 && $(".num", r)) $(".num", r).textContent = "17";
      });
      $$(".row-between", costCol).forEach(function (r) {
        if (r.textContent.indexOf("物流与仓储") > -1 && $(".num", r)) $(".num", r).textContent = "20,300";
      });
      [timeCol, costCol].forEach(function (col, ix) {
        $$(".row-between", col).forEach(function (r) {
          if (r.textContent.indexOf("合计") > -1 && $(".num", r)) {
            $(".num", r).textContent = ix === 0 ? "583" : "284,300";
          }
        });
      });
    }
    var chips = $(".row-wrap", panel);
    if (chips && !chips.querySelector("[data-sim-chip]")) {
      var c = D.createElement("span");
      c.className = "chip"; c.setAttribute("data-sim-chip", "1");
      c.textContent = "仿真 SIM-C 已确认";
      chips.appendChild(c);
    }
    var tips = $$("p.xs.muted", panel);
    if (tips.length) tips[tips.length - 1].textContent =
      "按演示仿真 SIM-C 的参数，MAT-KIT-06 预计提前 40 分钟到齐，剩余 2 项事件完成核对。方案 A 确认后更新本页样例预测。";
    fxFoot();
  }

  /* ---- 三层联动：节点带 / 面板内逐项流转 / 轮动条 ---- */
  function setClock(t, suffix) {
    if (clockEl) clockEl.innerHTML = '<span class="cd"></span>' + t + suffix;
  }
  function clearItems() {
    $$(".sim-item-active, .sim-item-done", p1).forEach(function (el) {
      el.classList.remove("sim-item-active", "sim-item-done");
    });
  }
  function stepStart(s) {
    clearItems();
    $$(".flow-node.sim-active", p1).forEach(function (n) { n.classList.remove("sim-active"); });
    if (s.tab) {
      var node = $('.flow-node[data-tab="' + s.tab + '"]', p1);
      if (node) { node.classList.add("sim-active"); node.click(); }
    }
    setClock(s.t, " · 仿真时钟");
    var n = (s._els || []).length;
    setTk('<b>' + esc(s.tag) + '</b> ' + esc(s.ev) + ' · 下发 → ' + esc(s.to) +
      (n ? ' · 待核对 ' + n + ' 项' : ''), "run");
    /* 辐射图：大脑分发状态 + 部门卡片激活 + 派发连线流动 */
    if (cmMap) {
      cmMap.classList.add("is-running");
      var dp = CM_DEPT[s.tag];
      cmAssist(s.tag, true);
      if (dp) {
        cmCard(s.tag, "is-dispatch", "核对中 · " + s.ev, s.ev);
        cmLink(s.tag, "is-dispatch");
        cmCounts.coop++; cmCount();
        cmSet("分发中 · " + dp.name, "is-run", "事项下发 → " + dp.name);
      } else if (s.tag === "启动") {
        cmSet("感知中", "is-run", "载入第 65 分钟快照");
      } else {
        cmSet("汇总中 · " + s.tag, "is-run", "中枢汇总回传 · 重算预测");
      }
    }
  }
  /* 面板内第 j 个小节点流转到当前位置 */
  function itemScan(s, j) {
    var els = s._els || [];
    if (!els.length) return;
    for (var k = 0; k < els.length; k++) {
      if (k < j) { els[k].classList.remove("sim-item-active"); els[k].classList.add("sim-item-done"); }
      else if (k === j) { els[k].classList.remove("sim-item-done"); els[k].classList.add("sim-item-active"); }
    }
    var el = els[j];
    var name = el ? (el.textContent || "").trim().replace(/\s+/g, " ").slice(0, 18) : "";
    setTk(esc(s.t) + ' · ' + esc(s.to) + ' 核对 ' + (j + 1) + '/' + els.length + ' · <b>' + esc(name) + '</b>', "check");
    if (CM_DEPT[s.tag]) cmCard(s.tag, "is-dispatch", "核对 " + (j + 1) + "/" + els.length + " · " + name, name);
    /* 不再自动滚动页面：仿真进度只改高亮与浮标，浏览位置完全交给用户 */
  }
  function stepDone(s) {
    $$(".flow-node.sim-active", p1).forEach(function (n) { n.classList.remove("sim-active"); });
    var els = s._els || [];
    els.forEach(function (el) { el.classList.remove("sim-item-active"); el.classList.add("sim-item-done"); });
    if (s.tab) {
      var node = $('.flow-node[data-tab="' + s.tab + '"]', p1);
      if (node) node.classList.add("sim-visited");
    }
    if (s.badge) {
      var bm = $('.flow-node[data-tab="' + s.badge[0] + '"] .fn-m', p1);
      if (bm) bm.textContent = s.badge[1];
    }
    addLog(s); addChat(s);
    if (s.fx === "s7") fxS7();
    if (s.fx === "s9") fxS9();
    syncFlipHeight();          /* S07/S09 面板与摘要条改写后，节点带面高度可能变化 */
    setTk('✓ ' + esc(s.ok) + ' · ' + esc(s.tag) + (els.length ? ' 全部 ' + els.length + ' 项核对通过' : ' 通过'), "ok");
    /* 辐射图：卡片回传 + 证据连线 + 计数 + 大脑回传确认态 */
    cmAssist(s.tag, false);
    var dp = CM_DEPT[s.tag];
    if (dp) {
      cmCard(s.tag, "is-returned", "已回传 ✓");
      cmLink(s.tag, "is-returned");
      cmCounts.evid++; cmCount();
      cmSet("回传确认 · " + dp.name, "is-back", "✓ " + dp.name + " 证据已归档");
      addRelay(s, dp);
    } else if (s.tag === "S09") {
      cmSet("处理完成 · " + s.tag, "is-back", "预测刷新完毕 · SIM-C 归档");
    }
  }

  /* ---- 动态时间轴：每步按实际小项数量展开（×1 慢速档） ---- */
  function buildSchedule() {
    var evs = [];
    var t = START_DELAY;
    STEPS.forEach(function (s) {
      evs.push({ ms: t, fn: function () { stepStart(s); } });
      var check0 = t + DISPATCH;
      var els = s._els || [];
      if (els.length) {
        for (var j = 0; j < els.length; j++) {
          evs.push({ ms: check0 + j * PER_ITEM, fn: (function (jj) { return function () { itemScan(s, jj); }; })(j) });
        }
        t = check0 + els.length * PER_ITEM + DONE_HOLD;
      } else {
        /* 无小项的步骤：核对中提示停留后通过 */
        evs.push({ ms: check0, fn: function () {
          setTk(esc(s.t) + ' · ' + esc(s.to) + ' ' + esc(s.act || "") + ' · 核对中…', "check");
        } });
        t = check0 + 2600 + DONE_HOLD;
      }
      evs.push({ ms: t, fn: function () { stepDone(s); } });
      t += GAP;
    });
    evs.push({ ms: t + TAIL_MS, fn: finish });
    evs.sort(function (a, c) { return a.ms - c.ms; });
    return evs;
  }
  function tick() {
    if (!running || paused) return;
    var now = Date.now();
    elapsed += (now - runT0) * SPEEDS[speedIx];
    runT0 = now;
    /* 全程监听心跳：监听线与协同智能体周期性闪烁，表示持续信息传输 */
    if (cmMap && elapsed - lastBeat > 4200) {
      lastBeat = elapsed;
      cmMap.classList.add("is-beat");
      setTimeout(function () { cmMap.classList.remove("is-beat"); }, 650);
    }
    var guard = 0;
    while (fired < SCHED.length && elapsed >= SCHED[fired].ms && guard < 50) {
      SCHED[fired].fn(); fired++; guard++;
    }
    if (fired >= SCHED.length && running) { running = false; if (timer) { clearInterval(timer); timer = 0; } }
  }
  function finish() {
    running = false; done = true;
    $$(".flow-node.sim-active", p1).forEach(function (n) { n.classList.remove("sim-active"); });
    btn.disabled = false;
    resetBtn.disabled = false;
    btnT.textContent = "重新仿真";
    pauseBtn.disabled = true; pauseBtn.classList.remove("tk-hl");
    pauseBtn.textContent = "暂停"; paused = false;
    setClock("21:11:40", " · 仿真完成");
    setTk('✓ 仿真完成 · <b>583 min / ¥284,300 / 达交 24/25</b> · 报告 SIM-C 已归档 · 可重播', "done");
    cmMap && cmMap.classList.remove("is-running");
    cmSet("处理完成", "is-back", "9 项事件通过 · 7 份证据归档");
    addChat({
      t: "21:11:40",
      say: "仿真 SIM-C 结束：9 项事件全部核对通过，各环节面板内的小节点已逐项流转核对，R2 轮免除，预测刷新为 583 min / ¥284,300 / 达交 24/25。报告已归档，可在 S07 面板点击「确认或驳回」落地方案 A。",
      refs: ["SIM-C · 报告已归档", "R2 · 免除", "S09 · 预测已刷新"]
    });
  }

  /* ---- 启动 / 还原 / 控制 ---- */
  function resetVisual() {
    $$(".flow-node", p1).forEach(function (n) { n.classList.remove("sim-active", "sim-visited"); });
    clearItems();
    Object.keys(SNAP.badges).forEach(function (k) {
      var n = $('.flow-node[data-tab="' + k + '"] .fn-m', p1);
      if (n) n.textContent = SNAP.badges[k];
    });
    var f7 = $('[data-panel="s7"] .card-bd'); if (f7 && SNAP.s7) f7.innerHTML = SNAP.s7;
    var f9 = $('[data-panel="s9"] .card-bd'); if (f9 && SNAP.s9) f9.innerHTML = SNAP.s9;
    var foot = $("#p1 .flow-foot"); if (foot && SNAP.foot) foot.innerHTML = SNAP.foot;
    if (clockEl && SNAP.clock) clockEl.innerHTML = SNAP.clock;
    $$("[data-sim-row]").forEach(function (r) { r.remove(); });
    $$("[data-sim-msg]").forEach(function (m) { m.remove(); });
    cmReset();
    syncFlipHeight();
    setTk(TK_IDLE, "idle");
  }
  function start() {
    snapshot();
    resetVisual();
    collectItems();          /* 原始口径下预收集小项，供动态时间轴 */
    SCHED = buildSchedule();
    fired = 0; elapsed = 0; lastBeat = 0; runT0 = Date.now();
    /* 不强制翻面：尊重用户当前视图（默认即协作面，翻到节点带则看节点带联动） */
    paused = false; running = true; done = false;
    btn.disabled = true;
    resetBtn.disabled = true;
    btnT.textContent = "仿真中…";
    pauseBtn.disabled = false; pauseBtn.classList.add("tk-hl"); pauseBtn.textContent = "暂停";
    var totalItems = STEPS.reduce(function (a, s) { return a + (s._els || []).length; }, 0);
    setTk('慢速档 ×1 · 9 项事件 / ' + totalItems + ' 个核对项 · 下发中…', "run");
    if (timer) clearInterval(timer);
    timer = setInterval(tick, 80);
  }
  btn.addEventListener("click", function () { if (!running) start(); });
  /* 复位：清除仿真全部改写，回到最原始状态（运行中不可点） */
  resetBtn.addEventListener("click", function () {
    if (running || !SNAP) return;
    if (timer) { clearInterval(timer); timer = 0; }
    resetVisual();
    done = false; paused = false;
    btn.disabled = false;
    btnT.textContent = "模拟仿真";
    pauseBtn.disabled = true; pauseBtn.classList.remove("tk-hl"); pauseBtn.textContent = "暂停";
    speedBtn.textContent = "×1"; speedIx = 0;
    resetBtn.disabled = true;
    if (clockEl && SNAP.clock) clockEl.innerHTML = SNAP.clock;
    setTk("已复位 · 全部数字回到仿真前的原始口径", "idle");
  });
  pauseBtn.addEventListener("click", function () {
    if (!running) return;
    paused = !paused;
    if (paused) {
      pauseBtn.textContent = "继续";
      setTk("已暂停 · 点「继续」恢复 · ×" + SPEEDS[speedIx], "check");
    } else {
      pauseBtn.textContent = "暂停";
      runT0 = Date.now();
      setTk("继续 · ×" + SPEEDS[speedIx] + " · 从暂停处接着核对", "run");
    }
  });
  speedBtn.addEventListener("click", function () {
    speedIx = (speedIx + 1) % SPEEDS.length;
    speedBtn.textContent = "×" + SPEEDS[speedIx];
    if (running && !paused) setTk("速度切换 · ×" + SPEEDS[speedIx] + " · 事件继续下发中", "run");
  });

  /* ---- 订单协同视图与 S01–S09 处理节点使用同一翻转容器。 ---- */
  var cmOpenBtn = $("#cm-open");
  var flipBox = $("#collab-flip");
  var flipInner = $("#flip-inner");

  function cmFaceActive() { return !flipBox || flipBox.classList.contains("is-cm"); }
  function syncFlipHeight() {
    if (!flipBox || !flipInner) return;
    var face = cmFaceActive() ? $(".flip-back", flipBox) : $(".flip-front", flipBox);
    if (!face) return;
    var h = face.offsetHeight;
    if (h > 0) flipInner.style.height = h + "px";  /* 页面未显示时测得 0，跳过避免容器塌陷 */
  }
  cmOpenBtn && cmOpenBtn.addEventListener("click", function () {
    if (!flipBox) return;
    flipBox.classList.toggle("is-cm");
    syncFlipHeight();
  });
  window.addEventListener("resize", syncFlipHeight);
  /* 侧边导航切页后重新同步：P1 显示前测不到高度 */
  $$(".nav-item").forEach(function (n) {
    n.addEventListener("click", function () {
      setTimeout(syncFlipHeight, 30);
      setTimeout(syncFlipHeight, 320);
    });
  });
  /* 初始高度同步：默认显示中枢协作面（HTML 已带 is-cm），布局趋稳后再校一次 */
  syncFlipHeight();
  setTimeout(syncFlipHeight, 350);
})();

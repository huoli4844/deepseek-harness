/* ==========================================================================
   汽车热气胀管 · 全生命周期成本引擎  cost-engine.js
   --------------------------------------------------------------------------
   设计原则
   1. 单一事实源：七个页面的每一个金额都从这里算出来，页面只负责排版。
   2. 参数即杠杆：CFG 里每个数字都可被「成本参数中心」改写，改完全站重算。
   3. 双端可用：浏览器挂 window.COST，node 里 require() 可直接跑校验脚本。
   4. 阶段可勾稽：9 个生命周期阶段的成本之和 == 11 个成本项的合计 == 单件成本。
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.COST = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {

  /* ------------------------------------------------------------------ 元信息 */
  var REGION = {
    name: "六安与合肥工厂",
    manager: "区域总经理",
    plantCount: 2,
    snapshot: "2026-12-02",
    snapshotTime: "第 3 周 · 周三 14:20",
    currency: "CNY"
  };

  /* ------------------------------------------------------------------ 区域 */
  /* 区域不是一个标签，是一组真实的价格与效率差：材料到厂价、电价、工时费率、
     利用率、废品率、运价、周转天数都不一样。这里的每一组都会被下面的
     REGIONAL 参数表覆盖，改一个区域的数只影响落在这个区域的厂。          */
  var REGIONS = {
    HA: {
      id: "HA", name: "六安工厂", short: "六安", prov: "安徽",
      plants: ["XC"],
      note: "六安工厂的材料、能源、人工和生产效率参数独立核算；当前为演示数据。"
    },
    EA: {
      id: "EA", name: "合肥工厂", short: "合肥", prov: "安徽",
      plants: ["HF"],
      note: "合肥工厂的材料、能源、人工和生产效率参数独立核算；当前为演示数据。"
    }
  };

  /* ---------------------------------------------------------------- 两家工厂 */
  var PLANTS = {
    XC: {
      id: "XC", short: "六安工厂", name: "六安工厂（大件热气胀基地）",
      region: "HA",
      city: "安徽 · 六安", distanceToHF: 90,
      annualCap: 220000, workdays: 250, shifts: "三班", staff: 186,
      lines: ["HMGF-1（1200t）", "HMGF-2（1600t）"],
      scope: "下料 · 弯管 · 热气胀 · 热处理 · 抛丸 · 激光切孔 · 检测 · 包装",
      strength: "两条热气胀线，承担副车架与电池包边框等大件成形；模具与工艺参数库在此",
      color: "#22c3a6"
    },
    HF: {
      id: "HF", short: "合肥工厂", name: "合肥工厂（中件成形与主机厂配套）",
      region: "EA",
      city: "安徽 · 合肥", distanceToHF: 0,
      annualCap: 180000, workdays: 250, shifts: "两班", staff: 142,
      lines: ["HMGF-3（1600t）", "热处理线 H-2", "机加线 M-3", "涂装线 C-1"],
      scope: "下料 · 弯管 · 热气胀 · 热处理 · 机加 · 切孔 · 涂装 · 检测 · 包装 · JIT 直供",
      strength: "2025 年新线，自动化率高、利用率高；距主机厂 18–26 km，可做小时级 JIT",
      color: "#7aa2f7"
    }
  };

  /* ------------------------------------------------------------ 客户与运距表 */
  var CUSTOMERS = {
    "CUS-BYD-ZZ": { id: "CUS-BYD-ZZ", name: "比亚迪 · 郑州基地", city: "郑州", dist: { XC: 450, HF: 520 }, mode: "整车 · 日配" },
    "CUS-YT-ZZ":  { id: "CUS-YT-ZZ",  name: "宇通客车 · 郑州",   city: "郑州", dist: { XC: 440, HF: 512 }, mode: "整车 · 周配" },
    "CUS-CHERY-HF": { id: "CUS-CHERY-HF", name: "奇瑞 · 合肥基地", city: "合肥", dist: { XC: 90, HF: 26 }, mode: "整车 · 日配" },
    "CUS-NIO-HF": { id: "CUS-NIO-HF", name: "蔚来 · 合肥工厂",   city: "合肥", dist: { XC: 85, HF: 18 }, mode: "JIT · 时配" },
    "CUS-BYD-XA": { id: "CUS-BYD-XA", name: "比亚迪 · 西安基地", city: "西安", dist: { XC: 850, HF: 900 }, mode: "整车 · 周配" }
  };

  /* -------------------------------------------------- 产品（汽车热气胀管件） */
  /* net = 成品净重 kg；yield 由全局材料利用率控制；capFactor = 相对节拍系数 */
  var PRODUCTS = {
    "PA-01": {
      id: "PA-01", name: "副车架管梁", code: "HMGF-FR-01", mat: "22MnB5",
      net: 3.85, capFactor: 1.00, pack: 6.5, toolScale: 1.00, homePlant: "XC", hmgfPlant: "XC", listPrice: 127.0,
      customerHint: ["CUS-BYD-ZZ", "CUS-BYD-XA"],
      spec: "Φ76×2.5 · 周长 1 180 mm · 淬火态 ≥1 500 MPa"
    },
    "PA-02": {
      id: "PA-02", name: "扭力梁横梁", code: "HMGF-TB-02", mat: "22MnB5",
      net: 3.28, capFactor: 0.88, pack: 5.6, toolScale: 0.90, homePlant: "HF", hmgfPlant: "HF", listPrice: 112.0,
      customerHint: ["CUS-CHERY-HF", "CUS-YT-ZZ"],
      spec: "Φ63×2.2 · 变径 3 段 · 疲劳 8×10⁵ 次"
    },
    "PA-03": {
      id: "PA-03", name: "A 柱加强管", code: "HMGF-AP-03", mat: "34MnB5",
      net: 2.15, capFactor: 0.72, pack: 4.4, toolScale: 0.75, homePlant: "HF", hmgfPlant: "HF", listPrice: 86.0,
      customerHint: ["CUS-NIO-HF", "CUS-CHERY-HF"],
      spec: "Φ48×1.8 · 弯曲半径 R120 · 侧碰吸能"
    },
    "PA-04": {
      id: "PA-04", name: "电池包边框横梁", code: "HMGF-BP-04", mat: "6061-T6",
      net: 2.62, capFactor: 0.94, pack: 7.2, toolScale: 0.95, homePlant: "XC", hmgfPlant: "XC", listPrice: 175.0,
      customerHint: ["CUS-BYD-ZZ", "CUS-NIO-HF"],
      spec: "铝挤压管 Φ60×2.6 · 气密 0.5 bar/60 s"
    }
  };

  /* ------------------------------------------------------------ 材料牌号价格 */
  var MATERIALS = {
    "22MnB5":  { name: "22MnB5 硼钢无缝管", price: 8.6,  scrap: 2.10, unit: "元/kg" },
    "34MnB5":  { name: "34MnB5 硼钢无缝管", price: 9.4,  scrap: 2.10, unit: "元/kg" },
    "6061-T6": { name: "6061-T6 铝挤压管",  price: 26.0, scrap: 11.50, unit: "元/kg" }
  };

  /* ------------------------------------------------------ 九个生命周期阶段 */
  var STAGES = [
    { id: "S1", name: "原材料采购", short: "采购", desc: "管材采购、入厂检验、资金预付" },
    { id: "S2", name: "下料与备料", short: "下料", desc: "锯切 / 激光切管、端头处理、去毛刺" },
    { id: "S3", name: "弯管预成形", short: "弯管", desc: "数控弯管、预成形、尺寸预检" },
    { id: "S4", name: "热气胀成形", short: "热气胀", desc: "奥氏体化加热 → 转移 → 内高压成形 + 模内淬火" },
    { id: "S5", name: "热处理与后处理", short: "热处理", desc: "回火、抛丸、校形、时效" },
    { id: "S6", name: "机加与切孔", short: "机加", desc: "激光切孔、端面机加、涂装前处理" },
    { id: "S7", name: "检测与质量", short: "质量", desc: "三坐标、力学、气密、废品与返修" },
    { id: "S8", name: "包装与仓储", short: "包装仓储", desc: "工位器具、包装、成品库资金占用" },
    { id: "S9", name: "物流与交付", short: "物流交付", desc: "厂内物流、厂际调拨、干线运输、售后准备金" }
  ];

  /* -------------------------------------------------------- 十一个成本项 */
  var ITEMS = [
    { key: "material",   name: "直接材料",   color: "#22c3a6" },
    { key: "consumable", name: "辅材与气体", color: "#3fb6a8" },
    { key: "energy",     name: "能源动力",   color: "#e0a458" },
    { key: "labor",      name: "直接人工",   color: "#7aa2f7" },
    { key: "equipment",  name: "设备折旧",   color: "#9d7cf4" },
    { key: "tooling",    name: "模具摊销",   color: "#c77dff" },
    { key: "quality",    name: "质量成本",   color: "#ef6f6c" },
    { key: "packaging",  name: "包装",       color: "#b8b8a0" },
    { key: "logistics",  name: "物流交付",   color: "#5ec8e5" },
    { key: "capital",    name: "资金占用",   color: "#8a9bb0" },
    { key: "overhead",   name: "制造管理费", color: "#6b7a8f" }
  ];

  /* 工序驱动：每个工步声明自己的阶段、工时、机时、电耗、辅材 */
  var STEPS = {
    "PA-01": [
      { st: "S2", labor: 0.020, eq: "rate_cut",  eqH: 0.006, kwh: 0.8 },
      { st: "S3", labor: 0.015, eq: "rate_bend", eqH: 0.008, kwh: 1.2 },
      { st: "S4", labor: 0.020, eq: "rate_hmgf", eqH: 0.013, kwh: 15.5, gas: 1.85 },
      { st: "S5", labor: 0.015, eq: "rate_shot", eqH: 0.008, kwh: 2.4,  gas: 0.60 },
      { st: "S6", labor: 0.030, eq: "rate_mach", eqH: 0.020, kwh: 1.6,  gas: 0.45 }
    ],
    "PA-02": [
      { st: "S2", labor: 0.018, eq: "rate_cut",  eqH: 0.005, kwh: 0.7 },
      { st: "S3", labor: 0.013, eq: "rate_bend", eqH: 0.007, kwh: 1.0 },
      { st: "S4", labor: 0.018, eq: "rate_hmgf", eqH: 0.012, kwh: 13.2, gas: 1.60 },
      { st: "S5", labor: 0.013, eq: "rate_shot", eqH: 0.007, kwh: 2.0,  gas: 0.50 },
      { st: "S6", labor: 0.026, eq: "rate_mach", eqH: 0.018, kwh: 1.4,  gas: 0.38 }
    ],
    "PA-03": [
      { st: "S2", labor: 0.014, eq: "rate_cut",  eqH: 0.004, kwh: 0.5 },
      { st: "S3", labor: 0.011, eq: "rate_bend", eqH: 0.006, kwh: 0.8 },
      { st: "S4", labor: 0.015, eq: "rate_hmgf", eqH: 0.010, kwh: 10.4, gas: 1.25 },
      { st: "S5", labor: 0.011, eq: "rate_shot", eqH: 0.006, kwh: 1.6,  gas: 0.40 },
      { st: "S6", labor: 0.021, eq: "rate_mach", eqH: 0.014, kwh: 1.1,  gas: 0.30 }
    ],
    "PA-04": [
      { st: "S2", labor: 0.020, eq: "rate_cut",  eqH: 0.006, kwh: 0.9 },
      { st: "S3", labor: 0.016, eq: "rate_bend", eqH: 0.008, kwh: 1.4 },
      { st: "S4", labor: 0.022, eq: "rate_hmgf", eqH: 0.014, kwh: 12.8, gas: 2.10 },
      { st: "S5", labor: 0.014, eq: "rate_shot", eqH: 0.007, kwh: 2.2,  gas: 0.55 },
      { st: "S6", labor: 0.032, eq: "rate_mach", eqH: 0.022, kwh: 2.0,  gas: 0.62 }
    ]
  };

  /* ==========================================================================
     可配置参数（成本参数中心逐条渲染）
     ========================================================================== */
  /* ==========================================================================
     可配置参数：分三层
       GLOBAL   与地域无关（模具寿命、费基、管理费率、指导价系数）
       REGIONAL 每个区域一套（材料到厂价、电价、工时费率、利用率、废品率、运价、周转）
       PLANT    每个工厂一套（设备机时成本、模具投资、包装器具）
     解析顺序：GLOBAL → REGIONAL[区域] → PLANT[工厂] → 用户覆盖
     ========================================================================== */
  var GLOBAL = {
    /* 能源 */
    line_loss: 0.035,            /* 线损与空载分摊（设备口径，与地域无关） */

    /* 人工 */
    labor_factor: 1.00,          /* 自动化 / 熟练度修正系数 */

    /* 模具与工装 */
    tooling_life: 80000,         /* 模具寿命 件 */
    fixture_cost: 120000,        /* 工装夹具（新件一次性） */
    tryout_cost: 80000,          /* 试模与工艺验证（新件一次性） */

    /* 质量 */
    inspect_fee: 1.20,           /* 单件检测费 元 */
    warranty_rate: 0.0035,       /* 售后质量准备金占售价比例 */

    /* 物流（车型与线路口径，区域只在单价与损耗上不同） */
    truck_load: 180,             /* 每车装载件数 */
    interplant_rate: 6.20,       /* 厂际调拨 元/公里 */
    interplant_km: 90,           /* 六安 ↔ 合肥演示调拨距离，正式使用时需核实线路。 */
    interplant_load: 320,        /* 调拨车装载件数 */

    /* 资金 */
    capital_rate: 0.0435,        /* 年化资金成本 */

    /* 管理与商务 */
    overhead_rate: 0.065,        /* 制造管理费率（含采购、计划、质量体系） */
    target_margin: 0.150,        /* 目标毛利率（低于此值触发预警） */
    quote_factor: 1.000          /* 指导价系数 */
  };

  /* ---------------------------------------------------------- 区域参数（差异） */
  var REGIONAL = {
    HA: {
      material_yield: 0.828,     /* 老线：端头损耗与补料高于新线 */
      mat_22MnB5_price: 8.45,    /* 六安工厂演示到厂价。 */
      mat_22MnB5_scrap: 2.15,
      mat_34MnB5_price: 9.28,
      mat_34MnB5_scrap: 2.15,
      mat_6061_T6_price: 25.60,  /* 铝加工集中在豫鲁，运距短 */
      mat_6061_T6_scrap: 11.80,
      elec_price: 0.652,         /* 六安工厂演示电价。 */
      labor_rate: 41.5,          /* 含社保公积金与班次津贴 */
      scrap_rate: 0.034,
      rework_rate: 0.015,
      truck_rate: 8.20,          /* 省内干线与跨省均价 */
      empty_return: 0.170,       /* 回程货源偏少 */
      handling_fee: 0.85,
      inventory_days: 24
    },
    EA: {
      material_yield: 0.862,     /* 新线自动上下料，利用率高 3.4 个点 */
      mat_22MnB5_price: 8.92,    /* 需从河北 / 江苏调运，上浮 5.6% */
      mat_22MnB5_scrap: 2.05,
      mat_34MnB5_price: 9.75,
      mat_34MnB5_scrap: 2.05,
      mat_6061_T6_price: 26.80,
      mat_6061_T6_scrap: 11.60,
      elec_price: 0.716,         /* 合肥工厂演示电价。 */
      labor_rate: 47.8,          /* 合肥用工成本高约 15% */
      scrap_rate: 0.026,         /* 新线稳定性好 */
      rework_rate: 0.011,
      truck_rate: 8.70,          /* 合肥路桥费高 */
      empty_return: 0.145,       /* 家电 / 汽零双向货源，回程好配 */
      handling_fee: 0.95,
      inventory_days: 21          /* JIT 客户要求快周转 */
    }
  };

  /* ------------------------------------------------------------ 工厂参数（差异） */
  var PLANT_SPECIFIC = {
    XC: {
      rate_cut: 180, rate_bend: 150, rate_hmgf: 380, rate_shot: 120, rate_mach: 220,
      tooling_cost: 860000,      /* 属地模具厂报价 */
      pack_factor: 1.000
    },
    HF: {
      rate_cut: 195, rate_bend: 168, rate_hmgf: 425, rate_shot: 132, rate_mach: 238,
      tooling_cost: 920000,      /* 合肥模具报价高 7% */
      pack_factor: 1.060         /* 工位器具与包装材料更贵 */
    }
  };

  /* 参数元数据：scope 决定这一行能不能按区域改 */
  var PARAMS = [
    /* 材料 —— 全部随区域变 */
    { g: "材料", k: "material_yield", l: "综合材料利用率", u: "%", type: "pct", scope: "region", step: 0.005, min: 0.60, max: 0.98,
      hint: "含下料端头、试模补料与废品补料。合肥新线高 3.4 个点，这是合肥最实在的优势。" },
    { g: "材料", k: "mat_22MnB5_price", l: "22MnB5 管材单价", u: "元/kg", scope: "region", step: 0.05, min: 5, max: 20,
      hint: "演示到厂价含运费；六安 8.45 元/kg，合肥 8.92 元/kg。正式使用时以采购合同为准。" },
    { g: "材料", k: "mat_22MnB5_scrap", l: "22MnB5 废料回收价", u: "元/kg", scope: "region", step: 0.05, min: 0, max: 6,
      hint: "冲切端头与废件按此价冲抵材料成本。合肥废钢市场价略低。" },
    { g: "材料", k: "mat_34MnB5_price", l: "34MnB5 管材单价", u: "元/kg", scope: "region", step: 0.05, min: 5, max: 22,
      hint: "高强硼钢，用于 A 柱加强管。" },
    { g: "材料", k: "mat_34MnB5_scrap", l: "34MnB5 废料回收价", u: "元/kg", scope: "region", step: 0.05, min: 0, max: 6, hint: "" },
    { g: "材料", k: "mat_6061_T6_price", l: "6061-T6 铝管单价", u: "元/kg", scope: "region", step: 0.5, min: 15, max: 45,
      hint: "铝挤压管，受铝锭价与加工费双重影响；合肥无就近铝加工，单价更高。" },
    { g: "材料", k: "mat_6061_T6_scrap", l: "6061 废料回收价", u: "元/kg", scope: "region", step: 0.5, min: 0, max: 20, hint: "" },

    /* 能源 */
    { g: "能源", k: "elec_price", l: "综合电价", u: "元/kWh", scope: "region", step: 0.01, min: 0.3, max: 1.5,
      hint: "两部制大工业电价含基本电费折算。六安 0.652，合肥 0.716，差 9.8%。" },
    { g: "能源", k: "line_loss", l: "线损与空载分摊", u: "%", type: "pct", scope: "global", step: 0.005, min: 0, max: 0.15,
      hint: "变压器损耗、空压与待机分摊。两厂变配电结构一致，按全域口径。" },

    /* 人工 —— 差距最大的一项 */
    { g: "人工", k: "labor_rate", l: "综合工时费率", u: "元/小时", scope: "region", step: 0.5, min: 25, max: 90,
      hint: "演示费率含社保、公积金与班次津贴；六安 41.5 元/h，合肥 47.8 元/h。" },
    { g: "人工", k: "labor_factor", l: "工时修正系数", u: "×", scope: "global", step: 0.01, min: 0.7, max: 1.4,
      hint: "自动化改造或新人比例变化时统一调整。" },

    /* 设备 —— 按工厂 */
    { g: "设备", k: "rate_hmgf", l: "热气胀线机时成本", u: "元/小时", scope: "plant", step: 10, min: 150, max: 900,
      hint: "含折旧、维保、液压油与模具冷却。合肥新线折旧高，比六安贵 12%。" },
    { g: "设备", k: "rate_cut", l: "下料设备机时成本", u: "元/小时", scope: "plant", step: 5, min: 60, max: 400, hint: "" },
    { g: "设备", k: "rate_bend", l: "弯管设备机时成本", u: "元/小时", scope: "plant", step: 5, min: 60, max: 400, hint: "" },
    { g: "设备", k: "rate_shot", l: "热处理抛丸机时成本", u: "元/小时", scope: "plant", step: 5, min: 60, max: 400, hint: "" },
    { g: "设备", k: "rate_mach", l: "机加与切孔机时成本", u: "元/小时", scope: "plant", step: 5, min: 60, max: 500, hint: "" },

    /* 模具 */
    { g: "模具", k: "tooling_cost", l: "热气胀模具投资", u: "万元/套", sc: 10000, scope: "plant", step: 10000, min: 300000, max: 2000000,
      hint: "合肥模具报价高 7%。按属地报价，不按集团均价。" },
    { g: "模具", k: "tooling_life", l: "模具寿命", u: "件", sc: 1, scope: "global", step: 5000, min: 20000, max: 300000,
      hint: "寿命越长摊销越低；每延 1 万件约降 1.1 元/件。" },
    { g: "模具", k: "fixture_cost", l: "工装夹具（新件）", u: "万元", sc: 10000, scope: "global", step: 5000, min: 0, max: 500000, hint: "仅新件订单计入一次性投入。" },
    { g: "模具", k: "tryout_cost", l: "试模与工艺验证（新件）", u: "万元", sc: 10000, scope: "global", step: 5000, min: 0, max: 400000, hint: "含 3 轮试模、材料与工时。" },

    /* 质量 */
    { g: "质量", k: "scrap_rate", l: "综合废品率", u: "%", type: "pct", scope: "region", step: 0.002, min: 0, max: 0.15,
      hint: "按材料 + 能源 + 人工 + 设备损失计。合肥 2.6%，六安 3.4%。" },
    { g: "质量", k: "rework_rate", l: "返修率", u: "%", type: "pct", scope: "region", step: 0.002, min: 0, max: 0.10, hint: "" },
    { g: "质量", k: "inspect_fee", l: "单件检测费", u: "元/件", scope: "global", step: 0.1, min: 0, max: 10, hint: "三坐标、力学、气密抽检分摊，检测中心统一结算。" },
    { g: "质量", k: "warranty_rate", l: "售后准备金率", u: "%", type: "pct", scope: "global", step: 0.0005, min: 0, max: 0.03, hint: "按售价计提，覆盖三包与索赔。" },

    /* 物流 —— 用户最关心的杠杆 */
    { g: "物流", k: "truck_rate", l: "整车运费单价", u: "元/公里", scope: "region", step: 0.1, min: 3, max: 20,
      hint: "★ 干线整车 9.6 m。合肥路桥费高，比六安贵 0.5 元/公里；这一项直接决定跨省供货车本。" },
    { g: "物流", k: "truck_load", l: "每车装载件数", u: "件/车", scope: "global", step: 10, min: 40, max: 400, hint: "受工位器具与堆叠层数限制，两厂同器具。" },
    { g: "物流", k: "empty_return", l: "空返与调度损耗", u: "%", type: "pct", scope: "region", step: 0.01, min: 0, max: 0.6,
      hint: "回程空载、临时改配、待卸等待。合肥双向货源好配，空返低 2.5 个点。" },
    { g: "物流", k: "handling_fee", l: "单件装卸与器具", u: "元/件", scope: "region", step: 0.1, min: 0, max: 8, hint: "叉车、周转架折旧与返空。" },
    { g: "物流", k: "interplant_rate", l: "厂际调拨单价", u: "元/公里", scope: "global", step: 0.1, min: 2, max: 15, hint: "六安半成品 ↔ 合肥的专线车，按集团年框价。" },
    { g: "物流", k: "interplant_km", l: "厂际调拨距离", u: "km", scope: "global", step: 10, min: 0, max: 1500, hint: "六安 ↔ 合肥演示距离 90 km；正式使用时请按实际运输线路填写。" },
    { g: "物流", k: "interplant_load", l: "调拨车装载件数", u: "件/车", scope: "global", step: 10, min: 60, max: 800, hint: "半成品可裸装，装载量高于成品。" },

    /* 资金 */
    { g: "资金", k: "inventory_days", l: "全链条库存天数", u: "天", scope: "region", step: 1, min: 3, max: 90,
      hint: "原材料 + 在制 + 成品账期加权。合肥客户要求 JIT，周转比六安快 3 天。" },
    { g: "资金", k: "capital_rate", l: "年化资金成本", u: "%", type: "pct", scope: "global", step: 0.0025, min: 0.01, max: 0.12, hint: "集团统借统还，LPR + 风险溢价。" },

    /* 管理与商务 */
    { g: "管理与商务", k: "overhead_rate", l: "制造管理费率", u: "%", type: "pct", scope: "global", step: 0.005, min: 0.02, max: 0.20, hint: "按直接成本小计计提，含计划、采购、质量体系。" },
    { g: "管理与商务", k: "target_margin", l: "目标毛利率", u: "%", type: "pct", scope: "global", step: 0.005, min: 0.05, max: 0.40, hint: "低于此值在驾驶舱与报价页标红。" },
    { g: "管理与商务", k: "quote_factor", l: "指导价系数", u: "×", scope: "global", step: 0.01, min: 0.85, max: 1.30, hint: "统一调整对外报价，用于年降或涨价谈判模拟。" }
  ];

  /* ==========================================================================
     计算
     ========================================================================== */
  function clone(o) {
    var t = {};
    for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) t[k] = o[k];
    return t;
  }

  /* 把一层数字并进目标对象 */
  function absorb(t, src) {
    if (!src) return t;
    for (var k in src) if (Object.prototype.hasOwnProperty.call(src, k)) {
      if (k.charAt(0) === "_") continue;                       /* __region / __plant 不是参数 */
      if (typeof src[k] === "number" && isFinite(src[k])) t[k] = src[k];
    }
    return t;
  }

  /**
   * 解析参数：GLOBAL → REGIONAL[区域] → PLANT[工厂] → 用户覆盖
   * over 支持三种写法：
   *   扁平数字键            → 全域覆盖（所有区域所有厂）
   *   { __region: { EA: {} } } → 只覆盖指定区域
   *   { __plant:  { HF: {} } } → 只覆盖指定工厂
   * 返回值带 __plant / __region / __over 元信息，cost() 据此判断是否需要重新解析。
   */
  function cfg(over, plantId) {
    var pid = plantId || "XC";
    var pl = PLANTS[pid] || PLANTS.XC;
    var rid = pl.region;
    var c = absorb(absorb(absorb(clone(GLOBAL), REGIONAL[rid]), PLANT_SPECIFIC[pid]), over);
    if (over && over.__region && over.__region[rid]) absorb(c, over.__region[rid]);
    if (over && over.__plant && over.__plant[pid]) absorb(c, over.__plant[pid]);
    c.__plant = pid;
    c.__region = rid;
    c.__over = over || null;
    return c;
  }

  /* 已解析的参数是否能直接用于该厂；不能就带着原覆盖层重新解析 */
  function ensure(config, plantId) {
    if (!config) return cfg(null, plantId);
    if (config.__plant === plantId) return config;
    return cfg(config.__over || null, plantId);
  }

  function slugMat(m) { return m.replace(/-/g, "_"); }
  function near0(x, eps) { return Math.abs(x) <= (eps == null ? 0.001 : eps); }

  /* 工序归属：模具在哪个厂，前段（备料 / 弯管 / 成形）就在哪个厂；
     目标厂只做后段时，半成品要调拨。 */
  function routeOf(plantId, pid, local) {
    var p = pid ? PRODUCTS[pid] : null;
    var moldPlant = (p && !local) ? p.hmgfPlant : plantId;
    if (moldPlant === plantId) {
      return { S1: plantId, S2: plantId, S3: plantId, S4: plantId, S5: plantId,
               S6: plantId, S7: plantId, S8: plantId, S9: plantId, split: false, moldPlant: moldPlant };
    }
    return { S1: moldPlant, S2: moldPlant, S3: moldPlant, S4: moldPlant,
             S5: plantId, S6: plantId, S7: plantId, S8: plantId, S9: plantId,
             split: true, moldPlant: moldPlant };
  }

  function zeroItems() {
    var o = {};
    for (var i = 0; i < ITEMS.length; i++) o[ITEMS[i].key] = 0;
    return o;
  }
  function zeroStages() {
    var o = {};
    for (var i = 0; i < STAGES.length; i++) o[STAGES[i].id] = { total: 0, items: zeroItems() };
    return o;
  }

  /**
   * 单件成本
   * @param {string} pid 产品号
   * @param {string} plantId 工厂 XC / HF
   * @param {object} cfg 参数表（可覆盖）
   * @param {string} customerId 客户（决定运距），缺省取该产品首选客户
   */
  function cost(pid, plantId, conf, customerId, opts) {
    var p = PRODUCTS[pid];
    var local = !!(opts && opts.local);
    var route = routeOf(plantId, pid, local);
    var cusId = customerId || p.customerHint[0];
    var cus = CUSTOMERS[cusId] || CUSTOMERS[p.customerHint[0]];
    var dist = cus.dist[plantId];

    /* 按「成本发生地」取参数：模具厂买料、用电、用工，目标厂做后段用自己的口径。
       这一步是区域化的关键——同一张单跨两个区域时，每段成本用的是各自区域的价。 */
    var cfgs = {};
    ["XC", "HF"].forEach(function (pl) { cfgs[pl] = ensure(conf, pl); });
    var cfgHome = cfgs[plantId];          /* 主导工厂口径，用于售价类参数 */
    var cfgMold = cfgs[route.moldPlant];  /* 前段发生地 */
    var cfg = cfgHome;

    var items = zeroItems();
    var stages = zeroStages();

    function add(stageId, key, amt) {
      if (!isFinite(amt) || amt < 0) amt = 0;
      items[key] += amt;
      stages[stageId].total += amt;
      stages[stageId].items[key] += amt;
    }

    /* ---- S1 直接材料（在模具厂所在区域采购） ---- */
    var matKey = "mat_" + slugMat(p.mat);
    var unitPrice = cfgMold[matKey + "_price"];
    var scrapPrice = cfgMold[matKey + "_scrap"];
    var draw = p.net / cfgMold.material_yield;          /* 单件领料 kg */
    var materialCost = draw * unitPrice - (draw - p.net) * scrapPrice;
    add("S1", "material", materialCost);
    var materialDetail = {
      net: p.net, draw: draw, unitPrice: unitPrice, scrapPrice: scrapPrice,
      gross: draw * unitPrice, scrapCredit: (draw - p.net) * scrapPrice,
      yieldPct: cfgMold.material_yield, matName: MATERIALS[p.mat].name,
      region: cfgMold.__region, plant: route.moldPlant
    };

    /* ---- S2–S6 工步（逐段按发生地取价） ---- */
    var steps = STEPS[pid];
    var laborHours = 0, equipCost = 0, kwhTotal = 0, gasTotal = 0;
    var stepDetail = [];
    for (var i = 0; i < steps.length; i++) {
      var s = steps[i];
      var plantOfStage = route[s.st];
      var cp = cfgs[plantOfStage];
      var labor = s.labor * cp.labor_factor * cp.labor_rate;
      var equip = s.eqH * cp[s.eq];
      var energy = s.kwh * cp.elec_price * (1 + cp.line_loss);
      var gas = (s.gas || 0) * (1 + cp.line_loss);
      add(s.st, "labor", labor);
      add(s.st, "equipment", equip);
      add(s.st, "energy", energy);
      if (gas) add(s.st, "consumable", gas);
      laborHours += s.labor * cp.labor_factor;
      equipCost += equip;
      kwhTotal += s.kwh;
      gasTotal += gas;
      stepDetail.push({ st: s.st, plant: plantOfStage, labor: labor, equip: equip, energy: energy, gas: gas });
    }

    /* ---- 模具摊销（模具在模具厂，按该厂报价与集团寿命） ---- */
    var tooling = cfgMold.tooling_cost * (p.toolScale || 1) / cfgMold.tooling_life;
    add("S4", "tooling", tooling);

    /* ---- S7 质量（按目标厂质量水平，损失按实际投入计） ---- */
    var laborCostTotal = items.labor;
    var energyTotal = items.energy;
    var baseForScrap = materialCost + energyTotal + laborCostTotal + equipCost;
    var scrapLoss = cfgHome.scrap_rate * baseForScrap;
    var reworkLoss = cfgHome.rework_rate * (laborCostTotal * 1.2 + equipCost * 0.15);
    var qualityDe = scrapLoss + reworkLoss + cfgHome.inspect_fee;
    add("S7", "quality", qualityDe);

    /* ---- S8 包装（目标厂器具口径）+ 资金占用 ---- */
    add("S8", "packaging", p.pack * cfgHome.pack_factor);

    /* ---- S9 物流（目标厂发货口径，含厂际调拨）+ 售后准备金 ---- */
    var freight = cfgHome.truck_rate * dist / cfgHome.truck_load * (1 + cfgHome.empty_return);
    var interplant = route.split
      ? cfgMold.interplant_rate * cfgMold.interplant_km / cfgMold.interplant_load * (1 + cfgMold.empty_return)
      : 0;
    var logistics = freight + interplant + cfgHome.handling_fee;
    add("S9", "logistics", logistics);
    var warranty = p.listPrice * cfgHome.quote_factor * cfgHome.warranty_rate;
    add("S9", "quality", warranty);

    /* ---- 资金占用（按目标厂周转天数） ---- */
    var baseCapital = 0;
    for (var k1 in items) if (k1 !== "capital" && k1 !== "overhead") baseCapital += items[k1];
    var capital = baseCapital * (cfgHome.inventory_days / 365) * cfgHome.capital_rate;
    add("S8", "capital", capital);

    /* ---- 制造管理费（按直接成本小计计提） ---- */
    var baseOver = 0;
    for (var k2 in items) if (k2 !== "overhead") baseOver += items[k2];
    var overhead = baseOver * cfgHome.overhead_rate;

    /* 管理费按各阶段直接成本占比分摊，尾差补到最大阶段，保证 Σ阶段 == 总额 */
    var directTotal = 0, sid;
    for (sid in stages) directTotal += stages[sid].total;
    var allocated = 0, maxSid = null, maxVal = -1;
    for (sid in stages) {
      if (stages[sid].total > maxVal) { maxVal = stages[sid].total; maxSid = sid; }
    }
    for (sid in stages) {
      if (sid === maxSid) continue;
      var share = directTotal > 0 ? stages[sid].total / directTotal : 0;
      var amt = overhead * share;
      stages[sid].total += amt;
      stages[sid].items.overhead += amt;
      allocated += amt;
    }
    stages[maxSid].total += (overhead - allocated);
    stages[maxSid].items.overhead += (overhead - allocated);
    items.overhead = overhead;

    var total = 0;
    for (var k3 in items) total += items[k3];

    return {
      productId: pid, plantId: plantId, customerId: cusId,
      items: items, stages: stages, total: total,
      detail: {
        material: materialDetail, steps: stepDetail,
        laborHours: laborHours, kwh: kwhTotal, gas: gasTotal,
        equip: equipCost, tooling: tooling, scrapLoss: scrapLoss,
        reworkLoss: reworkLoss, freight: freight, interplant: interplant,
        logistics: logistics, capital: capital, overhead: overhead,
        warranty: warranty, dist: dist, split: route.split,
        moldPlant: route.moldPlant, region: cfgHome.__region,
        moldRegion: cfgMold.__region, route: route
      }
    };
  }

  /**
   * 区域基准：假设该区域具备该产品的全套模具，全流程本地完成。
   * 用来剥离「跨厂调拨」的干扰，单独看区域本身贵不贵。
   */
  function regionBench(pid, regionId, conf, customerId) {
    var pl = REGIONS[regionId].plants[0];
    return cost(pid, pl, ensure(conf, pl), customerId, { local: true });
  }

  /* 两个区域在同一产品上的参数差（给参数页做对照） */
  function regionDiff(key) {
    var a = cfg(null, REGIONS.HA.plants[0]);
    var b = cfg(null, REGIONS.EA.plants[0]);
    return { ha: a[key], ea: b[key], delta: b[key] - a[key] };
  }

  /* ------------------------------------------------------------ 订单评估 */
  function orderEval(o, conf) {
    var pid = o.productId, plantId = o.plantId || suggestPlant(o, conf);
    var cfg = ensure(conf, plantId);
    var c = cost(pid, plantId, cfg, o.customerId);
    var price = (o.unitPrice != null ? o.unitPrice : PRODUCTS[pid].listPrice * cfg.quote_factor);
    var qty = o.qty;
    var revenue = qty * price;
    var costTotal = qty * c.total;
    var oneOff = o.newPart ? (cfg.tooling_cost + cfg.fixture_cost + cfg.tryout_cost) : 0;
    var gross = revenue - costTotal - oneOff;
    var margin = revenue > 0 ? gross / revenue : 0;
    var unitMargin = price - c.total;
    var breakeven = unitMargin > 0 ? Math.ceil(oneOff / unitMargin) : Infinity;

    var cap = PLANTS[plantId].annualCap / PLANTS[plantId].workdays * PRODUCTS[pid].capFactor;
    var prodDays = qty / cap;
    var transitDays = c.detail.dist / 600 + 0.5;
    var leadDays = 3 + prodDays + transitDays;
    var slack = (o.dueDays || 45) - leadDays;

    return {
      order: o, plantId: plantId, unit: c, price: price, qty: qty,
      revenue: revenue, costTotal: costTotal, oneOff: oneOff,
      gross: gross, margin: margin, unitMargin: unitMargin,
      breakeven: breakeven, capPerDay: cap, prodDays: prodDays,
      transitDays: transitDays, leadDays: leadDays, slack: slack,
      risk: slack < 3 ? "high" : slack < 7 ? "mid" : "low"
    };
  }

  /* 工厂建议：综合单件成本、交期余量、产能富余 */
  function suggestPlant(o, conf) {
    var best = null;
    ["XC", "HF"].forEach(function (pl) {
      var c = cost(o.productId, pl, cfg, o.customerId);
      var cap = PLANTS[pl].annualCap / PLANTS[pl].workdays * PRODUCTS[o.productId].capFactor;
      var prodDays = o.qty / cap;
      var transit = c.detail.dist / 600 + 0.5;
      var lead = 3 + prodDays + transit;
      var slack = (o.dueDays || 45) - lead;
      var score = c.total - (slack > 6 ? 4 : slack * 0.6);
      if (!best || score < best.score) {
        best = { plantId: pl, score: score, unit: c.total, lead: lead, slack: slack };
      }
    });
    return best.plantId;
  }

  /* --------------------------------------------------------- 工厂负荷与对比 */
  function plantCompare(conf) {
    var cfg = conf;
    var out = {};
    ["XC", "HF"].forEach(function (pl) {
      var rows = [];
      var sum = 0, n = 0;
      for (var pid in PRODUCTS) {
        var c = cost(pid, pl, cfg, PRODUCTS[pid].customerHint[0]);
        rows.push({ productId: pid, unit: c.total, mix: c.items });
        sum += c.total; n++;
      }
      var capDaily = PLANTS[pl].annualCap / PLANTS[pl].workdays;
      var active = 0, revenue = 0, gross = 0, qty = 0, costSum = 0;
      ORDERS.forEach(function (o) {
        if (o.status === "done") return;
        var e = orderEval(o, cfg);
        if (e.plantId !== pl) return;
        active++; revenue += e.revenue; gross += e.gross; qty += o.qty;
        costSum += e.costTotal;
      });
      out[pl] = {
        /* 在手订单加权单位成本（与区域口径一致），没有订单时退回产品均值 */
        plant: PLANTS[pl], avgUnit: qty > 0 ? costSum / qty : sum / n, rows: rows,
        capDaily: capDaily, activeOrders: active, qty: qty,
        revenue: revenue, gross: gross,
        margin: revenue > 0 ? gross / revenue : 0,
        util: Math.min(0.98, qty / (capDaily * 30))
      };
    });
    return out;
  }

  /* ------------------------------------------------------------------ 订单 */
  /* status: quoted 报价中 / running 在制 / done 已交付 */
  /* actualFactor: 已交付订单的实际偏差因子（相对标准成本，逐项） */
  var ORDERS = [
    { id: "SO-2601", customerId: "CUS-BYD-ZZ", productId: "PA-01", qty: 4800, plantId: "XC", dueDays: 24, status: "running", newPart: false, note: "郑州比亚迪 · 秦 L 副车架 · 日配" },
    { id: "SO-2602", customerId: "CUS-YT-ZZ", productId: "PA-02", qty: 2600, plantId: "HF", dueDays: 26, status: "running", newPart: false, note: "宇通 · 轻客扭力梁 · 客户要求双基地供货，暂放合肥" },
    { id: "SO-2603", customerId: "CUS-CHERY-HF", productId: "PA-02", qty: 4200, plantId: "HF", dueDays: 28, status: "running", newPart: false, note: "奇瑞 · 瑞虎横梁 · 合肥本地 JIT" },
    { id: "SO-2604", customerId: "CUS-NIO-HF", productId: "PA-03", qty: 3400, plantId: "HF", dueDays: 13, status: "running", newPart: false, note: "蔚来 · A 柱加强件 · 时配 · 交期已压到 13 天" },
    { id: "SO-2605", customerId: "CUS-BYD-XA", productId: "PA-01", qty: 5600, plantId: "XC", dueDays: 32, status: "running", newPart: false, note: "西安比亚迪 · 跨省干线 · 核对报价运费" },
    { id: "SO-2606", customerId: "CUS-BYD-ZZ", productId: "PA-04", qty: 3200, plantId: "XC", dueDays: 30, status: "running", newPart: false, note: "电池包边框 · 铝件 · 气密 100%" },
    { id: "SO-2607", customerId: "CUS-CHERY-HF", productId: "PA-01", qty: 5200, plantId: "HF", dueDays: 26, status: "running", newPart: false, note: "奇瑞 · 半成品调拨至合肥做后段" },
    { id: "SO-2608", customerId: "CUS-NIO-HF", productId: "PA-02", qty: 2400, plantId: "HF", dueDays: 21, status: "running", newPart: false, note: "蔚来 · 小批量多频次" },

    { id: "SO-2519", customerId: "CUS-BYD-ZZ", productId: "PA-01", qty: 5100, plantId: "XC", dueDays: 26, status: "done", actualFactor: { material: 0.041, energy: 0.062, labor: 0.015, logistics: -0.021, quality: 0.088 } },
    { id: "SO-2520", customerId: "CUS-YT-ZZ", productId: "PA-02", qty: 2400, plantId: "XC", dueDays: 24, status: "done", actualFactor: { material: 0.018, energy: 0.034, labor: 0.021, logistics: 0.045, quality: -0.012 } },
    { id: "SO-2521", customerId: "CUS-CHERY-HF", productId: "PA-02", qty: 4100, plantId: "HF", dueDays: 27, status: "done", actualFactor: { material: 0.009, energy: 0.021, labor: -0.014, logistics: 0.078, quality: 0.032 } },
    { id: "SO-2522", customerId: "CUS-NIO-HF", productId: "PA-03", qty: 3200, plantId: "HF", dueDays: 18, status: "done", actualFactor: { material: 0.033, energy: 0.011, labor: 0.026, logistics: 0.017, quality: 0.055 } },
    { id: "SO-2523", customerId: "CUS-BYD-XA", productId: "PA-01", qty: 5400, plantId: "XC", dueDays: 30, status: "done", actualFactor: { material: 0.027, energy: 0.048, labor: 0.008, logistics: -0.035, quality: 0.014 } },
    { id: "SO-2524", customerId: "CUS-BYD-ZZ", productId: "PA-04", qty: 3000, plantId: "XC", dueDays: 28, status: "done", actualFactor: { material: 0.056, energy: 0.029, labor: 0.012, logistics: 0.023, quality: 0.071 } }
  ];

  /* 已交付订单的实际成本：标准成本逐项乘偏差因子 */
  function multFor(key, f) {
    if (!f) return 1;
    switch (key) {
      case "material": return 1 + (f.material || 0);
      case "energy": return 1 + (f.energy || 0);
      case "labor": return 1 + (f.labor || 0);
      case "logistics": return 1 + (f.logistics || 0);
      case "quality": return 1 + (f.quality || 0);
      case "consumable": return 1 + (f.energy || 0) * 0.5;
      case "equipment": return 1 + (f.energy || 0) * 0.3;
      case "packaging": return 1 + (f.logistics || 0) * 0.4;
      default: return 1;
    }
  }
  function actualCost(o, conf) {
    var c = cost(o.productId, o.plantId, conf, o.customerId);
    if (!o.actualFactor) return c.total;
    var t = 0;
    for (var k in c.items) t += c.items[k] * multFor(k, o.actualFactor);
    return t;
  }

  /* ------------------------------------------------------------ 区域汇总 */
  function summary(conf) {
    var cfg = conf;
    var running = [], quoted = [], done = [];
    ORDERS.forEach(function (o) {
      (o.status === "done" ? done : o.status === "quoted" ? quoted : running).push(o);
    });
    var revenue = 0, costT = 0, gross = 0, qty = 0, logistics = 0;
    var byPlant = { XC: { revenue: 0, cost: 0, qty: 0, n: 0 }, HF: { revenue: 0, cost: 0, qty: 0, n: 0 } };
    running.forEach(function (o) {
      var e = orderEval(o, cfg);
      revenue += e.revenue; costT += e.costTotal; gross += e.gross; qty += o.qty;
      logistics += e.unit.items.logistics * o.qty;
      byPlant[e.plantId].revenue += e.revenue;
      byPlant[e.plantId].cost += e.costTotal;
      byPlant[e.plantId].qty += o.qty;
      byPlant[e.plantId].n++;
    });
    var avgUnit = qty > 0 ? costT / qty : 0;

    /* 偏差：逐项标准 vs 实际（同一套偏差因子，保证与 actualCost 一致） */
    var stdSum = 0, actSum = 0;
    var itemStd = {}, itemAct = {};
    ITEMS.forEach(function (it) { itemStd[it.key] = 0; itemAct[it.key] = 0; });
    done.forEach(function (o) {
      var c = cost(o.productId, o.plantId, cfg, o.customerId);
      stdSum += c.total * o.qty;
      actSum += actualCost(o, cfg) * o.qty;
      for (var k in c.items) {
        var s = c.items[k] * o.qty;
        itemStd[k] += s;
        itemAct[k] += s * multFor(k, o.actualFactor);
      }
    });

    return {
      running: running.length, quoted: quoted.length, done: done.length,
      revenue: revenue, cost: costT, gross: gross,
      margin: revenue > 0 ? gross / revenue : 0,
      qty: qty, avgUnit: avgUnit,
      logistics: logistics,
      logisticsShare: costT > 0 ? logistics / costT : 0,
      byPlant: byPlant,
      stdSum: stdSum, actSum: actSum,
      variance: stdSum > 0 ? (actSum - stdSum) / stdSum : 0,
      itemStd: itemStd, itemAct: itemAct
    };
  }

  /* ================================================ 排期模拟（周格子产能模型）
     在手订单按交期从近到远「尽快排」，占满各厂各周的标准产能格子；新订单插进剩余空隙。
     - 产能口径：标准当量件。1 件 pid 占 1/capFactor 个当量（大件更吃产能）。
       周产能 = 年产能 / 工作日 × 5（XC 4400 / 周，HF 3600 / 周）。
     - 成形永远发生在模具厂（hmgfPlant）：同厂生产 = 全工序当量都在该厂；
       跨厂生产 = 前段 FORM_SHARE 在模具厂、后段在目标厂（对应成本里的调拨路线）。
     - 三种处置策略：A 单厂完成 / B 半成品调拨拆后段 / C 姊妹厂开新模并行分单。 */
  var WEEK_HORIZON = 8;   /* 排产视野 8 周，界面显示前 6 周 */
  var FORM_SHARE = 0.6;   /* 前段工时占比：下料 / 弯管 / 热气胀 / 抛丸 */
  var NEWTOOL_LEAD = 3;   /* 新开模周期：3 周后姊妹厂才能投产 */

  function weekCap(pl) { return PLANTS[pl].annualCap / PLANTS[pl].workdays * 5; }
  function equivOf(pid) { return 1 / PRODUCTS[pid].capFactor; }

  function zeroWeeks() {
    var w = {};
    ["XC", "HF"].forEach(function (pl) {
      w[pl] = [];
      for (var i = 0; i < WEEK_HORIZON; i++) w[pl].push(0);
    });
    return w;
  }
  function cloneWeeks(w) { return { XC: w.XC.slice(), HF: w.HF.slice() }; }

  /* 把 need 个当量尽早塞进某厂的周格子（直接改写 w），返回按绝对周对齐的放入量与完成周 */
  function applyAlloc(w, pl, need, startWeek) {
    var cap = weekCap(pl), st = Math.max(0, (startWeek || 1) - 1);
    var per = [], i;
    for (i = 0; i < WEEK_HORIZON; i++) per.push(0);
    var left = need;
    for (i = st; i < WEEK_HORIZON; i++) {
      var free = Math.max(0, cap - w[pl][i]);
      var put = Math.min(free, left);
      w[pl][i] += put; per[i] = put; left -= put;
      if (left <= 0.5) return { per: per, finishWeek: i + 1, spill: 0 };
    }
    return { per: per, finishWeek: WEEK_HORIZON + 1, spill: left };
  }

  /* 在手订单的基准占用（排期从近到远贪心） */
  function plantLoad() {
    var weeks = zeroWeeks();
    var cap = { XC: weekCap("XC"), HF: weekCap("HF") };
    var rows = [];
    var run = ORDERS.filter(function (o) { return o.status === "running"; })
      .sort(function (a, b) { return a.dueDays - b.dueDays; });
    run.forEach(function (o) {
      var eq = o.qty * equivOf(o.productId);
      var mold = PRODUCTS[o.productId].hmgfPlant, tgt = o.plantId;
      var eqM = tgt === mold ? eq : eq * FORM_SHARE;
      var eqT = tgt === mold ? 0 : eq - eqM;
      var a1 = applyAlloc(weeks, mold, eqM);
      var a2 = eqT > 0.5 ? applyAlloc(weeks, tgt, eqT) : null;
      rows.push({
        id: o.id, mold: mold, tgt: tgt, eq: eq,
        finishWeek: Math.max(a1.finishWeek, a2 ? a2.finishWeek : 0),
        dueWeek: Math.max(1, Math.ceil((o.dueDays || 45) / 5))
      });
    });
    var pct = {};
    ["XC", "HF"].forEach(function (pl) {
      pct[pl] = weeks[pl].map(function (v) { return v / cap[pl]; });
    });
    return { horizon: WEEK_HORIZON, cap: cap, weeks: weeks, pct: pct, rows: rows };
  }

  /* 新订单排期评估：生成候选处置策略并给出推荐 */
  function scheduleEval(o, conf) {
    var pid = o.productId, qty = o.qty, due = o.dueDays || 45;
    var dueWeek = Math.max(1, Math.ceil(due / 5));
    var base = plantLoad();
    var mold = PRODUCTS[pid].hmgfPlant;
    var sister = mold === "XC" ? "HF" : "XC";
    var prefer = o.plantId || suggestPlant(o, conf);
    var eq = qty * equivOf(pid);
    var cfgT = ensure(conf, prefer);
    var price = o.unitPrice != null ? o.unitPrice : PRODUCTS[pid].listPrice * cfgT.quote_factor;
    var eqPiece = equivOf(pid);

    function mergePer(dst, src) {
      for (var i = 0; i < src.length; i++) dst[i] = (dst[i] || 0) + src[i];
    }
    function runLegs(legs, starts) {
      var w = cloneWeeks(base.weeks);
      var per = { XC: [], HF: [] }, finish = 0, spill = 0;
      legs.forEach(function (lg, i) {
        if (lg.eq <= 0.5) return;
        var a = applyAlloc(w, lg.pl, lg.eq, starts ? starts[i] : 1);
        mergePer(per[lg.pl], a.per);
        finish = Math.max(finish, a.finishWeek);
        spill += a.spill || 0;
      });
      return { w: w, per: per, finishWeek: finish, spill: spill };
    }
    function freeBy(w, pl, fromWeek, toWeek) {
      var cap = weekCap(pl), s = 0;
      var a = Math.max(0, (fromWeek || 1) - 1);
      for (var i = a; i < Math.min(toWeek, WEEK_HORIZON); i++) s += Math.max(0, cap - w[pl][i]);
      return s;
    }
    function unitAt(pl) { return cost(pid, pl, ensure(conf, pl), o.customerId).total; }
    function legAt(pl) {
      var c = cost(pid, pl, ensure(conf, pl), o.customerId);
      return { unit: c.total, dist: c.detail.dist };
    }
    function tightWeeks(per) {
      var n = 0;
      for (var i = 0; i < 6; i++) {
        var add = (per.XC[i] || 0) + (per.HF[i] || 0);
        var busy = Math.max(base.pct.XC[i] || 0, base.pct.HF[i] || 0);
        if (add > 0.5 && busy >= 0.9) n++;
      }
      return n;
    }
    function mk(s) {
      s.dueWeek = dueWeek;
      s.late = Math.max(0, s.finishWeek - dueWeek);
      s.feasible = s.finishWeek <= dueWeek && !s.spill;
      s.tightWeeks = tightWeeks(s.per);
      s.revenue = qty * price;
      s.gross = s.revenue - s.costTotal - (s.oneOff || 0);
      s.margin = s.revenue > 0 ? s.gross / s.revenue : 0;
      return s;
    }

    var strats = [];
    if (o.newPart) {
      /* 新件：模具落在所选厂，无拆单话题，只排一个方案 */
      var rA = runLegs([{ pl: prefer, eq: eq }]);
      var lgA = legAt(prefer);
      var oneA = cfgT.tooling_cost * (PRODUCTS[pid].toolScale || 1) + cfgT.fixture_cost + cfgT.tryout_cost;
      strats.push(mk({
        id: "A", name: "单厂完成 · " + PLANTS[prefer].short,
        desc: "新件开模在" + PLANTS[prefer].short + "，全工序当量 " + Math.round(eq) + " 个，从第 1 周起插空。",
        per: rA.per, finishWeek: rA.finishWeek, spill: rA.spill,
        oneOff: oneA, costTotal: qty * lgA.unit, unit: lgA.unit,
        unitDirect: lgA.unit, distDirect: lgA.dist, unitVia: 0, distVia: 0
      }));
    } else {
      /* A · 单厂完成（优先选目标厂；若目标厂 ≠ 模具厂，成形仍在模具厂） */
      var legsA = prefer === mold
        ? [{ pl: mold, eq: eq }]
        : [{ pl: mold, eq: eq * FORM_SHARE }, { pl: prefer, eq: eq * (1 - FORM_SHARE) }];
      var rA2 = runLegs(legsA);
      var lgP = legAt(prefer);
      strats.push(mk({
        id: "A", name: "单厂完成 · " + PLANTS[prefer].short,
        desc: prefer === mold
          ? "全量 " + qty.toLocaleString() + " 件在" + PLANTS[mold].short + "做完直接发，从第 1 周起插进在手订单的空档。"
          : "成形在" + PLANTS[mold].short + "，后段调拨到" + PLANTS[prefer].short + "做完交付。",
        per: rA2.per, finishWeek: rA2.finishWeek, spill: rA2.spill,
        oneOff: 0, costTotal: qty * lgP.unit, unit: lgP.unit,
        unitDirect: lgP.unit, distDirect: lgP.dist, unitVia: 0, distVia: 0
      }));

      /* B · 拆后段（半成品调拨）：成形仍全在模具厂，一部分后段转姊妹厂交付，不新开模 */
      var wB = cloneWeeks(base.weeks);
      var freeSisDown = freeBy(wB, sister, 1, dueWeek);
      var downEquiv = (1 - FORM_SHARE) * eqPiece;
      var q2B = Math.min(qty, Math.floor(freeSisDown / downEquiv));
      var q1B = qty - q2B;
      var rB = runLegs([{ pl: mold, eq: eq }, { pl: sister, eq: q2B * downEquiv }]);
      var lgM = legAt(mold), lgS = legAt(sister);
      var uM = lgM.unit, uS = lgS.unit;
      strats.push(mk({
        id: "B", name: "拆后段 · 半成品调拨",
        desc: q2B > 0
          ? "成形全部在" + PLANTS[mold].short + "；后段拆 " + q2B.toLocaleString() + " 件到" + PLANTS[sister].short +
            "（贴着它的空产能算），其余 " + q1B.toLocaleString() + " 件本厂直接发。不新开模、零一次性投入。" +
            (q2B >= qty ? "姊妹厂空产能充足，本方案全部经" + PLANTS[sister].short + "中转交付——是否划算看末端运距。" : "")
          : "姊妹厂在交期内没有后段空产能，该方案退化为全量本厂直发。",
        per: rB.per, finishWeek: rB.finishWeek, spill: rB.spill,
        oneOff: 0,
        costTotal: q1B * uM + q2B * uS,
        unit: qty > 0 ? (q1B * uM + q2B * uS) / qty : 0,
        qDirect: q1B, qVia: q2B,
        unitDirect: uM, distDirect: lgM.dist, unitVia: uS, distVia: lgS.dist
      }));

      /* C · 姊妹厂开新模并行分单：真正两厂同时做，但要加一次性模具投入，且 3 周后才能投产 */
      var wC = cloneWeeks(base.weeks);
      var freeSisFull = freeBy(wC, sister, NEWTOOL_LEAD + 1, dueWeek);
      var q2C = Math.min(qty, Math.floor(freeSisFull / eqPiece));
      var q1C = qty - q2C;
      var cfgS = ensure(conf, sister);
      var oneC = cfgS.tooling_cost * (PRODUCTS[pid].toolScale || 1) + cfgS.fixture_cost + cfgS.tryout_cost;
      var rC = runLegs(
        [{ pl: mold, eq: q1C * eqPiece }, { pl: sister, eq: q2C * eqPiece }],
        [1, NEWTOOL_LEAD + 1]
      );
      strats.push(mk({
        id: "C", name: "开新模 · 双厂并行",
        desc: q2C > 0
          ? "在" + PLANTS[sister].short + "新开一套模具，第 " + (NEWTOOL_LEAD + 1) + " 周起并行生产 " + q2C.toLocaleString() +
            " 件；模具厂做 " + q1C.toLocaleString() + " 件。代价：一次性投入 " + (oneC / 10000).toFixed(0) + " 万。"
          : "姊妹厂在交期内连开新模也排不下，方案不可行。",
        per: rC.per, finishWeek: rC.finishWeek, spill: rC.spill,
        oneOff: oneC,
        costTotal: q1C * uM + q2C * uS,
        unit: qty > 0 ? (q1C * uM + q2C * uS) / qty : 0,
        qDirect: q1C, qVia: q2C,
        unitDirect: uM, distDirect: lgM.dist, unitVia: uS, distVia: lgS.dist
      }));
    }

    /* 推荐：能按期完成的里挑毛利额最高的；都放不下就挑逾期周数最少、毛利最高的 */
    var feas = strats.filter(function (s) { return s.feasible; });
    var pool = feas.length ? feas : strats.slice();
    pool.sort(function (a, b) { return (a.late - b.late) || (b.gross - a.gross); });
    return {
      pid: pid, qty: qty, due: due, dueWeek: dueWeek,
      prefer: prefer, mold: mold, sister: sister, eq: eq, price: price,
      base: base, horizon: WEEK_HORIZON, formShare: FORM_SHARE,
      strategies: strats, rec: pool[0],
      anyFeasible: feas.length > 0
    };
  }

  /* ------------------------------------------------------ 情景预设（一键） */
  var SCENARIOS = [
    { id: "base", name: "基准情景", desc: "当前生效的参数组合", over: {} },
    { id: "steel", name: "钢价上涨 10%", desc: "硼钢现货价上行，材料端直接承压", over: { mat_22MnB5_price: 9.46, mat_34MnB5_price: 10.34 } },
    { id: "freight", name: "运费上涨 40%", desc: "跨省干线紧张，整车单价从 8.4 涨到 11.8", over: { truck_rate: 11.76 } },
    { id: "labor", name: "合肥工时上调 12%", desc: "合肥属地最低工资与社保基数上调（只影响合肥）", over: { __region: { EA: { labor_rate: 53.5 } } } },
    { id: "energy", name: "电价上涨 15%", desc: "两部制电价调整 + 尖峰时段扩容", over: { elec_price: 0.782 } },
    { id: "quality", name: "废品率降至 2%", desc: "工艺优化见效，质量成本下降", over: { scrap_rate: 0.02 } },
    { id: "capacity", name: "模具寿命延至 12 万件", desc: "模具再制造后寿命提升", over: { tooling_life: 120000 } }
  ];

  return {
    REGION: REGION, PLANTS: PLANTS, CUSTOMERS: CUSTOMERS, PRODUCTS: PRODUCTS,
    MATERIALS: MATERIALS, STAGES: STAGES, ITEMS: ITEMS, STEPS: STEPS,
    GLOBAL: GLOBAL, REGIONAL: REGIONAL, PLANT_SPECIFIC: PLANT_SPECIFIC, REGIONS: REGIONS,
    PARAMS: PARAMS, ORDERS: ORDERS, SCENARIOS: SCENARIOS,
    cfg: cfg, ensure: ensure, cost: cost, orderEval: orderEval, suggestPlant: suggestPlant,
    regionBench: regionBench, regionDiff: regionDiff, near0: near0,
    plantCompare: plantCompare, summary: summary, actualCost: actualCost,
    routeOf: routeOf,
    weekCap: weekCap, equivOf: equivOf, plantLoad: plantLoad, scheduleEval: scheduleEval,
    WEEK_HORIZON: WEEK_HORIZON, FORM_SHARE: FORM_SHARE, NEWTOOL_LEAD: NEWTOOL_LEAD
  };
});

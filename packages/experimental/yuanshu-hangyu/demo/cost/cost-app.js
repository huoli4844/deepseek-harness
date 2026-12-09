/* ==========================================================================
   成本视角原型 · 渲染与交互  cost-app.js
   --------------------------------------------------------------------------
   约定
   1. 所有金额都问 window.COST 要，页面不自己算 —— 保证七页数字一致。
   2. 参数改动走 CFG 单例，改完调用 renderAll()，全站重算。
   3. 动态内容里不用 data-icon（hifi.js 的图标注入只在启动时跑一次），改用文本符号。
   ========================================================================== */
(function () {
  "use strict";

  var C = window.COST;
  var D = document;
  var $ = function (s, r) { return (r || D).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || D).querySelectorAll(s)); };

  /* ------------------------------------------------------------------ 状态 */
  /* 参数分三层，页面不直接改解析结果，只改「覆盖层」OVER：
       OVER.xxx                     → 全域覆盖（所有区域所有厂）
       OVER.__region[HA|EA].xxx     → 只覆盖该区域
       OVER.__plant[XC|HF].xxx      → 只覆盖该工厂
     改完调 rebuild()，全站按新参数重算。 */
  var OVER = {};
  var CUR_REGION = "HA";          /* 参数页当前查看的区域 */
  var BASE = C.cfg();             /* 基准（无覆盖） */
  var CFG = C.cfg(OVER);          /* 当前解析结果（默认六安口径） */
  var SCEN = "base";
  var STAGE_SEL = "S4";
  var SCHED_SEL = null;   /* R1 排期方案：null=跟随推荐，否则为选中的策略 id */

  function plantOfRegion(rid) { return C.REGIONS[rid].plants[0]; }
  function cfgRegion(rid) { return C.cfg(OVER, plantOfRegion(rid)); }
  function rebuild() { CFG = C.cfg(OVER); }
  function overCount() {
    var n = 0, k;
    for (k in OVER) if (Object.prototype.hasOwnProperty.call(OVER, k)) {
      if (k === "__region" || k === "__plant") {
        for (var a in OVER[k]) for (var b in OVER[k][a]) n++;
      } else n++;
    }
    return n;
  }

  var F = {
    cus: "CUS-BYD-ZZ", prod: "PA-01", qty: 4800, due: 30,
    plant: "auto", price: 0, newPart: 0
  };

  /* ---------------------------------------------------------------- 工具 */
  function num(x, d) {
    if (!isFinite(x)) return "—";
    d = d == null ? 1 : d;
    var s = Math.abs(x).toFixed(d);
    var p = s.split(".");
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (x < 0 ? "-" : "") + p.join(".");
  }
  function wan(x) { return num(x / 10000, 1); }
  function pc(x, d) { return num(x * 100, d == null ? 1 : d) + "%"; }
  function esc(s) { return String(s).replace(/[&<>"]/g, function (c) { return ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]; }); }
  function set(el, html) { if (el) el.innerHTML = html; }
  function q(id) { return D.getElementById(id); }

  /* 成本项颜色与名称 */
  var ITEM_MAP = {};
  C.ITEMS.forEach(function (i) { ITEM_MAP[i.key] = i; });

  /* 阶段为什么贵 / 能压什么 */
  var STAGE_NOTE = {
    S1: "管材按到厂价计，废料按回收价冲抵。这一项占单件 30% 以上，议价空间主要看年度框架量和钢厂的现货升贴水。",
    S2: "锯切/激光切管的机时与人工。端头余量每缩短 2 mm，材料利用率提 0.8 个点。",
    S3: "数控弯管，节拍由弯曲段数决定。回弹补偿做得好，后面校形就省。",
    S4: "最贵的一段：加热 + 内高压 + 模内淬火。电耗与模具摊销都在这里，节拍每提 5 秒，单件设备成本降约 0.4 元。",
    S5: "回火与抛丸。抛丸强度不够会影响涂装附着力，过度则伤表面。",
    S6: "激光切孔与端面机加。孔位精度直接决定总装能不能一次装上。",
    S7: "检测费是固定的，废品与返修才是大头。废品率每降 0.5 个点，单件省 0.35 元左右。",
    S8: "包装是看得见的钱，资金占用是看不见的钱。周转天数从 26 天压到 20 天，单件省不到 0.1 元，但区域一年能松出上百万现金。",
    S9: "含干线运费、装卸与售后准备金。合肥方案还要加六安→合肥的半成品调拨，这一段常常被漏算。"
  };

  /* ======================================================================
     公用的成本结构条
     ====================================================================== */
  function mixBar(items, total) {
    var html = "";
    C.ITEMS.forEach(function (it) {
      var v = items[it.key] || 0;
      if (v <= 0) return;
      html += '<i style="width:' + (v / total * 100).toFixed(3) + "%;background:" + it.color + '" title="' +
        it.name + " " + num(v) + " 元 · " + pc(v / total) + '"></i>';
    });
    return html;
  }
  function mixLegend(items, total, cols) {
    var html = "";
    C.ITEMS.forEach(function (it) {
      var v = items[it.key] || 0;
      html += '<div class="row"><span class="dot" style="background:' + it.color + '"></span>' +
        '<span class="nm">' + it.name + "</span>" +
        '<span class="vl">' + num(v) + "</span>" +
        '<span class="pc">' + (v / total * 100).toFixed(0) + "%</span></div>";
    });
    return html;
  }
  function barList(pairs, total) {
    var max = 0;
    pairs.forEach(function (p) { if (p.v > max) max = p.v; });
    return pairs.map(function (p) {
      return '<div class="b"><span class="n">' + p.n + "</span>" +
        '<span class="t"><i style="width:' + (max > 0 ? p.v / max * 100 : 0).toFixed(1) + "%;background:" + (p.c || "var(--brand-500)") + '"></i></span>' +
        '<span class="v">' + num(p.v) + "</span></div>";
    }).join("");
  }

  /* ======================================================================
     R0 · 区域成本驾驶舱
     ====================================================================== */
  function renderR0() {
    var s = C.summary(CFG);
    var pcmp = C.plantCompare(CFG);
    var tgt = CFG.target_margin;
    var rows = C.ORDERS.filter(function (o) { return o.status !== "done"; })
      .map(function (o) { return C.orderEval(o, CFG); })
      .sort(function (a, b) { return a.margin - b.margin; });
    var loss = rows.filter(function (r) { return r.margin < 0; });
    var risky = rows.filter(function (r) { return r.risk !== "low"; });
    var below = rows.filter(function (r) { return r.margin < tgt && r.margin >= 0; });

    var title = "在手订单 " + num(s.qty / 10000, 2) + " 万件，综合毛利率 " + pc(s.margin);
    title += s.margin >= tgt ? "，比目标高 " + pc(s.margin - tgt) : "，离目标差 " + num((tgt - s.margin) * 100, 1) + " 个点";
    if (q("r0-title")) q("r0-title").textContent = title;

    if (q("r0-sub")) q("r0-sub").textContent =
      "热气胀管业务：六安工厂在手 " + num(pcmp.XC.qty / 10000, 2) + " 万件，人工费率 " + num(cfgRegion("HA").labor_rate) +
      " 元/小时；合肥工厂在手 " + num(pcmp.HF.qty / 10000, 2) + " 万件，人工费率 " + num(cfgRegion("EA").labor_rate) +
      " 元/小时。两厂订单加权单件成本分别为 " + num(pcmp.XC.avgUnit) + " 元、" + num(pcmp.HF.avgUnit) + " 元。以上为演示数据。";

    set(q("r0-tags"), [
      s.margin < tgt ? '<span class="tag tag-warning">▲ 毛利率低于目标 ' + num((tgt - s.margin) * 100, 1) + " 个点</span>" : '<span class="tag tag-success">✓ 毛利率达目标</span>',
      loss.length ? '<span class="tag tag-danger">■ ' + loss.length + " 单单件亏损</span>" : "",
      risky.length ? '<span class="tag tag-info">◐ ' + risky.length + " 单交期吃紧</span>" : ""
    ].join(""));

    var kpi = [
      ["在制订单", num(s.running, 0), "单", "另有 " + s.done + " 单已交付待复盘"],
      ["本期产值", wan(s.revenue), "万元", "不含税 · 按指导价"],
      ["综合毛利率", pc(s.margin), "", "目标 " + pc(tgt, 0) + " · 差额 " + num((s.margin - tgt) * 100, 1) + " 个点"],
      ["平均单件成本", num(s.avgUnit), "元", "加权 · 含物流与资金占用"],
      ["物流成本占比", pc(s.logisticsShare), "", "含厂际调拨 · 见两厂页"],
      ["单件亏损订单", num(loss.length, 0), "单", loss.length ? loss.map(function (r) { return r.order.id; }).join(" / ") : "无"]
    ];
    set(q("r0-kpi"), kpi.map(function (k, i) {
      var cls = "kpi" + (i === 2 && s.margin < tgt ? " is-warn" : "") + (i === 5 && loss.length ? " is-warn" : "");
      return '<div class="' + cls + '"><div class="kpi-l">' + k[0] + '</div>' +
        '<div class="kpi-v">' + k[1] + (k[2] ? "<small>" + k[2] + "</small>" : "") + "</div>" +
        '<div class="kpi-m">' + k[3] + "</div></div>";
    }).join(""));

    /* 两厂 */
    set(q("r0-plants"), ["XC", "HF"].map(function (pl) {
      var x = pcmp[pl], P = x.plant;
      return '<div class="cx-plant" style="--tag-color:' + P.color + '">' +
        '<div class="hd"><span class="nm">' + P.short + '</span><span class="ct">' + P.city + " · " + P.shifts + "</span>" +
        '<span class="spacer" style="flex:1"></span><span class="cx-mini">' + P.annualCap / 10000 + " 万件/年</span></div>" +
        '<div class="metrics">' +
        "<div class='m'><div class='k'>本期产值</div><div class='v'>" + wan(x.revenue) + "<small>万</small></div></div>" +
        "<div class='m'><div class='k'>本期毛利</div><div class='v'>" + wan(x.gross) + "<small>万</small></div></div>" +
        "<div class='m'><div class='k'>毛利率</div><div class='v'>" + pc(x.margin) + "</div></div>" +
        "<div class='m'><div class='k' title='按在手订单数量加权；产品结构会影响两厂平均单件成本'>单件成本<i class='cx-regtag'>" +
        C.REGIONS[P.region].short + "</i></div><div class='v'>" + num(x.avgUnit) + "<small>元</small></div></div>" +
        "<div class='m'><div class='k'>在制订单</div><div class='v'>" + x.activeOrders + "<small>单</small></div></div>" +
        "<div class='m'><div class='k'>产能占用</div><div class='v'>" + pc(x.util, 0) + "</div></div>" +
        "</div>" +
        '<div class="cx-util"><i style="width:' + (x.util * 100).toFixed(1) + "%;background:" + P.color + '"></i></div>' +
        '<div class="scope">' + P.scope + "</div></div>";
    }).join(""));

    /* 成本结构（按件数加权） */
    var wItems = {}, wTot = 0;
    C.ITEMS.forEach(function (it) { wItems[it.key] = 0; });
    rows.forEach(function (r) {
      C.ITEMS.forEach(function (it) { wItems[it.key] += r.unit.items[it.key] * r.qty; });
      wTot += r.unit.total * r.qty;
    });
    set(q("r0-mix"), mixBar(wItems, wTot));
    var pu = {};
    C.ITEMS.forEach(function (it) { pu[it.key] = wItems[it.key] / s.qty; });
    set(q("r0-legend"), mixLegend(pu, wTot / s.qty));
    set(q("r0-mix-note"), "单件成本加权均值 " + num(wTot / s.qty) + " 元 · 材料占 " + pc(wItems.material / wTot, 0));

    /* 订单表 */
    set(q("r0-orders"), rows.map(function (r) {
      var o = r.order, cus = C.CUSTOMERS[o.customerId], p = C.PRODUCTS[o.productId];
      var tag = r.margin < 0 ? '<span class="tag tag-danger">亏损</span>'
        : r.margin < tgt ? '<span class="tag tag-warning">低于目标</span>'
          : '<span class="tag tag-success">达标</span>';
      if (r.risk === "high") tag += ' <span class="tag tag-danger">交期紧</span>';
      else if (r.risk === "mid") tag += ' <span class="tag tag-info">偏紧</span>';
      return '<tr' + (r.margin < 0 ? ' class="is-risk"' : r.margin < tgt ? ' class="is-warn"' : "") + ">" +
        '<td class="td-strong mono">' + o.id + "</td>" +
        "<td>" + p.name + ' <span class="xs muted">' + cus.name.split(" · ")[0] + "</span></td>" +
        "<td>" + C.PLANTS[r.plantId].short + "</td>" +
        '<td class="num-cell">' + num(o.qty, 0) + "</td>" +
        '<td class="num-cell">' + num(r.unit.total) + "</td>" +
        '<td class="num-cell">' + num(r.price) + "</td>" +
        '<td class="num-cell">' + pc(r.margin) + "</td>" +
        '<td class="num-cell">' + num(r.slack, 1) + "</td>" +
        "<td>" + tag + "</td></tr>";
    }).join(""));

    /* 成本提示 */
    var ins = [];
    if (loss.length) {
      var l = loss[0];
      ins.push({
        ic: "alert-triangle", t: "有 " + loss.length + " 张订单单件毛利为负",
        b: l.order.id + "（" + C.CUSTOMERS[l.order.customerId].name + "）单件成本 " + num(l.unit.total) +
          " 元、报价 " + num(l.price) + " 元，每件亏 " + num(l.unit.total - l.price) +
          " 元。运距 " + l.unit.detail.dist + " km，物流占了 " + pc(l.unit.items.logistics / l.unit.total, 0) +
          "，请核对报价中的干线运费。",
        a: "查看报价方案", g: "r6"
      });
    }
    /* 放错厂的单 */
    var swaps = [];
    rows.forEach(function (r) {
      var o = r.order, alt = r.plantId === "XC" ? "HF" : "XC";
      var a = C.orderEval({ customerId: o.customerId, productId: o.productId, qty: o.qty, dueDays: o.dueDays, plantId: alt, newPart: o.newPart }, CFG);
      if (a.unit.total - r.unit.total < -1 && a.slack > 3) {
        swaps.push({ o: o, from: r.plantId, to: alt, diff: a.unit.total - r.unit.total, save: (a.unit.total - r.unit.total) * o.qty });
      }
    });
    if (swaps.length) {
      var sw = swaps[0];
      var saveAll = swaps.reduce(function (a, x) { return a - x.save; }, 0);
      ins.push({
        ic: "refresh", t: swaps.length + " 张订单可比较另一工厂方案，预计节省 " + wan(saveAll) + " 万",
        b: sw.o.id + " 现在放在" + C.PLANTS[sw.from].short + "，单件 " + num(sw.o.qty > 0 ? C.orderEval(sw.o, CFG).unit.total : 0) +
          " 元；另一方案为" + C.PLANTS[sw.to].short + "，每件省 " + num(-sw.diff) + " 元。" +
          "另外 " + C.PLANTS.HF.short + "产能已到 " + pc(pcmp.HF.util, 0) + "、" + C.PLANTS.XC.short + "只有 " + pc(pcmp.XC.util, 0) + "，请结合产能确认调整。",
        a: "看换厂对照", g: "r3"
      });
    }
    ins.push({
      ic: "zap", t: "物流成本占比 " + pc(s.logisticsShare, 0),
      b: "整车单价现在六安 " + num(cfgRegion("HA").truck_rate) + "、合肥 " + num(cfgRegion("EA").truck_rate) + " 元/公里，厂际调拨 " + CFG.interplant_km + " km 每件再加 " +
        num(C.cost("PA-01", "HF", CFG).detail.interplant) + " 元。按 11.8 元/公里测算，综合毛利率下降 " +
        num((s.margin - C.summary(C.cfg({ truck_rate: 11.76 })).margin) * 100, 1) + " 个点。",
      a: "改运费试算", g: "r4"
    });
    set(q("r0-insights"), ins.map(function (x) {
      return '<div class="card card-hover"><div class="card-hd">' +
        '<span class="stat-icon" data-icon="' + x.ic + '"></span>' +
        '<span class="card-title">' + x.t + "</span></div>" +
        '<div class="card-bd"><p class="xs muted" style="line-height:1.7;margin:0 0 10px">' + x.b + "</p>" +
        '<button class="btn btn-ghost btn-sm" data-goto="' + x.g + '">' + x.a +
        '<span data-icon="chevron-right" class="ico-sm"></span></button></div></div>';
    }).join(""));
    // 洞察卡用 data-icon，需要补注入
    injectIcons(q("r0-insights"));
  }

  /* 极简图标注入：复用 hifi.js 已渲染过的同名图标的 path 内容 */
  var iconCache = {};
  function snapIcons() {
    $$("[data-icon] svg").forEach(function (svg) {
      var host = svg.parentElement;
      var name = host.getAttribute("data-icon");
      if (name && !iconCache[name]) iconCache[name] = svg.outerHTML;
    });
  }
  function injectIcons(root) {
    if (!root) return;
    $$("[data-icon]:not(:has(svg))", root).forEach(function (el) {
      var name = el.getAttribute("data-icon");
      if (!iconCache[name]) return;
      el.insertAdjacentHTML("afterbegin", iconCache[name]);
    });
  }

  /* ======================================================================
     R1 · 订单成本预演
     ====================================================================== */
  function buildSelect(el, list, value, fmt) {
    if (!el) return;
    el.innerHTML = list.map(function (o) {
      return '<option value="' + o.v + '"' + (String(o.v) === String(value) ? " selected" : "") + ">" + o.t + "</option>";
    }).join("");
  }

  function initR1() {
    if (!q("f-cus")) return;
    buildSelect(q("f-cus"), Object.keys(C.CUSTOMERS).map(function (k) {
      return { v: k, t: C.CUSTOMERS[k].name };
    }), F.cus);
    buildSelect(q("f-prod"), Object.keys(C.PRODUCTS).map(function (k) {
      return { v: k, t: C.PRODUCTS[k].id + " " + C.PRODUCTS[k].name };
    }), F.prod);
    buildSelect(q("f-plant"), [
      { v: "auto", t: "自动建议（按成本+交期）" },
      { v: "XC", t: "六安工厂 · 热气胀基地" },
      { v: "HF", t: "合肥工厂 · 后段与配套" }
    ], F.plant);

    var sync = function () {
      F.cus = q("f-cus").value;
      F.prod = q("f-prod").value;
      F.qty = Math.max(100, parseInt(q("f-qty").value, 10) || 100);
      F.due = Math.max(5, parseInt(q("f-due").value, 10) || 5);
      F.plant = q("f-plant").value;
      F.newPart = q("f-newpart").value === "1" ? 1 : 0;
      var pv = parseFloat(q("f-price").value);
      F.price = isFinite(pv) && pv > 0 ? pv : 0;
      renderR1();
    };
    ["f-cus", "f-prod", "f-qty", "f-due", "f-plant", "f-newpart", "f-price"].forEach(function (id) {
      var el = q(id);
      el.addEventListener("change", function () {
        if (id === "f-prod") {
          var p = C.PRODUCTS[q("f-prod").value];
          q("f-price").value = (p.listPrice * CFG.quote_factor).toFixed(1);
        }
        sync();
      });
      el.addEventListener("input", function () { if (id === "f-qty" || id === "f-due" || id === "f-price") sync(); });
    });
  }

  function curOrder() {
    var o = {
      id: "SO-NEW", customerId: F.cus, productId: F.prod, qty: F.qty,
      dueDays: F.due, newPart: !!F.newPart, status: "quoted"
    };
    o.plantId = F.plant === "auto" ? C.suggestPlant(o, CFG) : F.plant;
    if (F.price > 0) o.unitPrice = F.price;
    return o;
  }

  function renderR1() {
    if (!q("r1-impact")) return;
    if (!F.price) {
      F.price = C.PRODUCTS[F.prod].listPrice * CFG.quote_factor;
      if (q("f-price")) q("f-price").value = F.price.toFixed(1);
    }
    var o = curOrder();
    var e = C.orderEval(o, CFG);
    var sch = C.scheduleEval(o, CFG);
    var eff = schedEff(sch);
    var p = C.PRODUCTS[F.prod], cus = C.CUSTOMERS[F.cus];
    var tgt = CFG.target_margin;

    if (q("f-price-hint")) q("f-price-hint").textContent =
      "指导价 " + num(p.listPrice * CFG.quote_factor) + " 元；低于 " + num(e.unit.total / (1 - tgt)) +
      " 元就达不到 " + pc(tgt, 0) + " 毛利";

    set(q("r1-stamp"), C.REGION.snapshot + " · 参数 " + (SCEN === "base" ? "基准" : "情景：" + scenName()));

    /* 判定 */
    var v, cls;
    if (e.margin < 0) { v = "亏本：" + "单件成本比报价高 " + num(e.unit.total - e.price) + " 元"; cls = "bad"; }
    else if (e.margin < tgt) { v = "毛利偏低：比目标少 " + num((tgt - e.margin) * 100, 1) + " 个点，建议提价或换厂"; cls = "warn"; }
    else { v = "可以接：毛利率 " + pc(e.margin) + "，高于目标 " + num((e.margin - tgt) * 100, 1) + " 个点"; cls = "ok"; }
    if (e.risk === "high") { v += "；但交期只剩 " + num(e.slack, 1) + " 天，需先确认物料"; cls = cls === "ok" ? "warn" : cls; }
    /* 排期结论（考虑在手订单占用，与理想空厂口径不同） */
    if (eff.id !== sch.rec.id) {
      v += "；已采用方案 " + eff.id + "（非系统推荐）";
    }
    if (eff.late > 0) {
      v += "；排期放不下：插进在手空隙最快也要第 " + eff.finishWeek + " 周才能做完，需要拆单或与客户谈交期";
      cls = cls === "ok" ? "warn" : cls;
    } else if (eff.finishWeek === sch.dueWeek) {
      v += "；排期贴线：第 " + eff.finishWeek + " 周完工，无富余";
    } else {
      v += "；排期第 " + eff.finishWeek + " 周完工，余 " + (sch.dueWeek - eff.finishWeek) + " 周";
    }
    set(q("r1-verdict"),
      '<div class="cx-verdict ' + cls + '"><span class="ic">' + (cls === "ok" ? "✓" : cls === "warn" ? "▲" : "■") + "</span>" +
      '<span class="tx"><b>' + (e.plantId === "XC" ? "六安工厂" : "合肥工厂") + "</b> · " + v +
      (F.plant === "auto" ? "（工厂为自动建议）" : "（工厂为手工指定）") + "</span></div>");

    /* 四个数 */
    set(q("r1-impact"), [
      ["单件成本", num(e.unit.total), "元", "含物流 " + num(e.unit.items.logistics)],
      ["单件毛利", num(e.unitMargin), "元", "报价 − 单件成本"],
      ["毛利率", pc(e.margin), "", "目标 " + pc(tgt, 0)],
      ["订单毛利额", wan(e.gross), "万元", num(e.qty, 0) + " 件" + (e.oneOff ? " · 已扣一次性" : "")]
    ].map(function (k) {
      return '<div class="c"><div class="k">' + k[0] + '</div><div class="v">' + k[1] +
        (k[2] ? "<small>" + k[2] + "</small>" : "") + "</div>" +
        '<div class="cx-mini">' + k[3] + "</div></div>";
    }).join(""));

    set(q("r1-mix"), mixBar(e.unit.items, e.unit.total));
    set(q("r1-legend"), mixLegend(e.unit.items, e.unit.total));
    set(q("r1-mix-note"), p.name + " · " + num(e.unit.total) + " 元/件 · " + (e.unit.detail.split ? "含厂际调拨" : "六安全线"));

    /* 交付可行性（空厂口径 + 排期口径分开说，避免打架） */
    var capDay = e.capPerDay;
    var schedTag = eff.late > 0 || eff.spill ? "来不及" : (eff.finishWeek === sch.dueWeek ? "贴线" : "有余量");
    set(q("r1-feas"), [
      ["备料", 3.0, "管材到厂 + 入厂检验"],
      ["生产（理想空厂）", e.prodDays, num(capDay, 0) + " 件/天 · 共 " + num(e.qty, 0) + " 件"],
      ["在途", e.transitDays, cus.name.split(" · ")[0] + " · " + e.unit.detail.dist + " km"],
      ["排期完工（含在手占用）", eff.finishWeek * 5,
        "采用「" + eff.name + "」" + (eff.id !== sch.rec.id ? "（手动指定，系统推荐 " + sch.rec.id + "）" : "") +
        "· 空厂口径最快 " + num(e.leadDays, 1) + " 天 · 承诺 " + F.due + " 天"]
    ].map(function (x, i) {
      var last = i === 3;
      return '<div' + (last ? ' style="border-top:1px solid var(--divider);padding-top:9px"' : "") + ">" +
        '<div class="row-between" style="font-size:var(--fs-xs)">' +
        '<span style="color:var(--text-2)">' + x[0] + "</span>" +
        '<span class="num" style="color:var(--text-1)">' + num(x[1], 1) + " 天</span></div>" +
        '<div class="cx-mini" style="margin-top:2px">' + x[2] + "</div></div>";
    }).join(""));
    set(q("r1-feas-tag"), schedTag === "来不及" ? '<span class="tag tag-danger">来不及</span>'
      : schedTag === "贴线" ? '<span class="tag tag-warning">贴线</span>' : '<span class="tag tag-success">有余量</span>');

    /* 一次性 */
    if (e.oneOff > 0) {
      set(q("r1-oneoff"), [
        ["模具（热气胀）", CFG.tooling_cost * (p.toolScale || 1)],
        ["工装夹具", CFG.fixture_cost],
        ["试模与验证", CFG.tryout_cost],
        ["合计", e.oneOff]
      ].map(function (x, i) {
        return '<div class="row-between" style="font-size:var(--fs-xs)' + (i === 3 ? ";border-top:1px solid var(--divider);padding-top:8px" : "") + '">' +
          '<span style="color:var(--text-2)">' + x[0] + "</span>" +
          '<span class="num" style="color:var(--text-1)">' + wan(x[1]) + " 万</span></div>";
      }).join("") +
        '<div class="cx-verdict ok" style="padding:8px 10px;margin-top:2px"><span class="ic">↺</span>' +
        '<span class="tx">回本需要 <b>' + num(e.breakeven, 0) + " 件</b>，本单 " + num(e.qty, 0) + " 件" +
        (e.qty >= e.breakeven ? "，可以摊完" : "，还差 " + num(e.breakeven - e.qty, 0) + " 件") + "</span></div>");
      set(q("r1-oneoff-tag"), "共 " + wan(e.oneOff) + " 万");
    } else {
      set(q("r1-oneoff"), '<div class="cx-verdict ok" style="padding:8px 10px"><span class="ic">✓</span>' +
        '<span class="tx">沿用现有模具，无一次性投入</span></div>' +
        '<div class="cx-note">模具摊销已按 ' + num(CFG.tooling_life, 0) + " 件寿命计入单件成本（" +
        num(e.unit.items.tooling) + " 元/件）。若客户要求专模专用，改「新件」重算。</div>");
      set(q("r1-oneoff-tag"), "无一次性");
    }

    /* 三条理由 */
    var alt = e.plantId === "XC" ? "HF" : "XC";
    var altCost = C.cost(F.prod, alt, CFG, F.cus);
    var me = e.unit;
    var reasons = [
      "单件成本 <b>" + num(me.total) + "</b> 元，比" + C.PLANTS[alt].short + "方案" +
        (altCost.total > me.total ? "便宜 <b>" + num(altCost.total - me.total) + "</b> 元" : "贵 <b>" + num(me.total - altCost.total) + "</b> 元") +
        "；差额主要来自" + (altCost.detail.split ? "厂际调拨与人工费率" : "运距") + "。",
      me.detail.split
        ? "走合肥要先把半成品从六安调拨 <b>" + CFG.interplant_km + " km</b>，单件调拨 " + num(me.detail.interplant) +
          " 元；换来的是末端运距只有 <b>" + me.detail.dist + " km</b>，适合小批量高频次。"
        : "六安全线做完，末端运距 <b>" + me.detail.dist + " km</b>，干线运费 " + num(me.detail.freight) +
          " 元/件（" + num(C.cfg(OVER, F.plant === "auto" ? "XC" : F.plant).truck_rate) + " 元/公里 ÷ " + CFG.truck_load + " 件 × 空返 " + pc(CFG.empty_return, 0) + "）。",
      "交期 " + num(e.leadDays, 1) + " 天（备料 3 + 生产 " + num(e.prodDays, 1) + " + 在途 " + num(e.transitDays, 1) +
        "），承诺 " + F.due + " 天；考虑在手订单占用后，推荐「" + sch.rec.name + "」第 " + sch.rec.finishWeek +
        " 周完工（交期第 " + sch.dueWeek + " 周）" +
        (eff.feasible ? (sch.dueWeek - eff.finishWeek > 0 ? "，还余 " + (sch.dueWeek - eff.finishWeek) + " 周。" : "，正好贴线。")
          : "——该方案放不进交期，需与客户谈延期或分批交付。")
    ];
    set(q("r1-reasons"), reasons.map(function (t, i) {
      return '<div style="display:flex;gap:10px;align-items:flex-start">' +
        '<span class="chip" style="flex:0 0 auto">' + (i + 1) + "</span>" +
        '<span class="xs" style="line-height:1.75;color:var(--text-2)">' + t + "</span></div>";
    }).join(""));

    if (q("r1-sched-strats")) renderR1Sched(sch);
  }

  /* 当前生效的排期方案：用户点选优先，否则跟随推荐 */
  function schedEff(sch) {
    var sel = sch.strategies.filter(function (s) { return s.id === SCHED_SEL; })[0];
    return sel || sch.rec;
  }

  /* ---- 排期模拟卡：基准占用 + 三策略卡片 + 明细面板 ---- */
  function schLoadCls(pct) {
    return pct >= 0.92 ? "is-full" : pct >= 0.7 ? "is-warn" : "";
  }
  function schWeekSegs(pctList, addList, cap, dueWeek) {
    var h = "";
    for (var i = 0; i < 6; i++) {
      var b = Math.max(0, Math.min(1, pctList[i] || 0));
      var a = Math.max(0, Math.min(1 - b, (addList && addList[i] ? addList[i] / cap : 0)));
      var late = dueWeek && (i + 1) > dueWeek && a > 0;
      h += '<span class="sch-mseg' + (late ? " is-late" : "") + '" title="第' + (i + 1) + " 周 · 在手 " +
        Math.round(b * 100) + "%" + (a > 0 ? " · 本单 +" + Math.round(a * 100) + "%" : "") + '">' +
        '<i class="b" style="width:' + (b * 100).toFixed(1) + '%"></i>' +
        '<i class="a" style="left:' + (b * 100).toFixed(1) + "%;width:" + (a * 100).toFixed(1) + '%"></i></span>';
    }
    return h;
  }
  function renderR1Sched(sch) {
    var base = sch.base;

    /* 基准占用两行 */
    set(q("r1-sched-base"), ["XC", "HF"].map(function (pl) {
      var P = C.PLANTS[pl];
      var avg = base.pct[pl].slice(0, 6).reduce(function (a, b) { return a + b; }, 0) / 6;
      return '<div class="sch-brow">' +
        '<span class="sch-bnm" style="color:' + P.color + '">' + P.short + "</span>" +
        '<span class="sch-weeks">' + base.pct[pl].slice(0, 6).map(function (p, i) {
          return '<span class="sch-wseg ' + schLoadCls(p) + '" title="第' + (i + 1) + " 周 · 已占 " +
            Math.round(base.weeks[pl][i]) + " / " + Math.round(base.cap[pl]) + ' 当量件">' +
            '<i class="fill" style="width:' + (p * 100).toFixed(1) + '%"></i>' +
            '<span class="wl">W' + (i + 1) + " " + Math.round(p * 100) + "%</span></span>";
        }).join("") + "</span>" +
        '<span class="sch-bpct">均 ' + Math.round(avg * 100) + "%</span></div>";
    }).join("") +
      '<div class="sch-legend"><span><i style="background:rgba(47,224,192,.6)"></i>&lt;70% 有余量</span>' +
      '<span><i style="background:rgba(224,164,88,.7)"></i>70–92% 偏满</span>' +
      '<span><i style="background:rgba(224,108,92,.7)"></i>≥92% 基本满载</span>' +
      "<span>当量件 = 大件按 capFactor 折算的标准产能占用</span></div>");

    /* 三张策略卡（可点选，选中即成为当前排期口径） */
    var recId = sch.rec.id;
    var eff = schedEff(sch);
    set(q("r1-sched-strats"), sch.strategies.map(function (s) {
      var tag, tagCls;
      if (s.id === recId) { tag = sch.anyFeasible ? "★ 推荐" : "★ 兜底推荐"; tagCls = "tag-success"; }
      else if (s.feasible) { tag = "可行备选"; tagCls = "tag-info"; }
      else { tag = s.late > 0 ? "逾期 " + s.late + " 周" : "不可行"; tagCls = "tag-danger"; }
      if (s.id === eff.id && eff.id !== recId) tag = "已采用（手动指定）", tagCls = "tag-warning";
      var vd;
      if (s.feasible && s.late === 0) {
        vd = "第 <b>" + s.finishWeek + "</b> 周完工 · 交期第 " + s.dueWeek + " 周 · 余 " + (s.dueWeek - s.finishWeek) + " 周" +
          (s.tightWeeks > 0 ? " · 插进 " + s.tightWeeks + " 个满载周" : "");
      } else {
        vd = "最快第 <b>" + s.finishWeek + "</b> 周完工 · 交期第 " + s.dueWeek + " 周 · <b>逾期 " + s.late + " 周</b>" +
          (s.spill ? " · 8 周视野内排不完" : "");
      }
      return '<div class="sch-card' + (s.id === eff.id ? " is-on" : "") +
        (s.id === recId ? " is-rec" : (s.feasible ? "" : " is-bad")) + '" data-sid="' + s.id + '" role="button">' +
        '<div class="sch-chd"><span class="sch-cname">' + s.id + " · " + s.name + "</span>" +
        '<span class="tag ' + tagCls + '">' + tag + "</span></div>" +
        '<div class="sch-desc">' + s.desc + "</div>" +
        '<div class="sch-mrows">' +
        ["XC", "HF"].filter(function (pl) { return s.per[pl] && s.per[pl].some(function (v) { return v > 0.5; }); })
          .map(function (pl) {
            return '<div class="sch-mline"><span class="sch-mlabel">' + C.PLANTS[pl].short.slice(0, 4) + "</span>" +
              '<span class="sch-mweeks">' + schWeekSegs(base.pct[pl], s.per[pl], base.cap[pl], sch.dueWeek) + "</span></div>";
          }).join("") +
        "</div>" +
        '<div class="sch-nums">' +
        '<div class="sch-num"><div class="k">单件混合成本</div><div class="v">' + num(s.unit) + " <small>元</small></div></div>" +
        '<div class="sch-num"><div class="k">订单毛利额</div><div class="v' + (s.gross < 0 ? " is-bad" : "") + '">' +
          wan(s.gross) + ' <small>万 · ' + pc(s.margin, 0) + "</small></div></div>" +
        '<div class="sch-num"><div class="k">一次性投入</div><div class="v">' + (s.oneOff > 0 ? wan(s.oneOff) : 0) + " <small>万</small></div></div>" +
        '<div class="sch-num"><div class="k">其中拆给姊妹厂</div><div class="v">' + num(s.qVia || 0, 0) + " <small>件</small></div></div>" +
        "</div>" +
        '<div class="sch-vd' + (s.late > 0 ? " is-late" : "") + '">' + vd + "</div>" +
        '<div class="sch-pick">' + (s.id === eff.id ? "当前口径 · 点击查看明细" : "点此采用该方案") + "</div>" +
        "</div>";
    }).join(""));

    /* 点选策略：切换当前口径并整页重算 */
    $$("#r1-sched-strats .sch-card").forEach(function (card) {
      card.addEventListener("click", function () {
        SCHED_SEL = card.getAttribute("data-sid");
        renderR1();
      });
    });

    set(q("r1-sched-tag"),
      "在手 " + base.rows.length + " 单已排 · 当前采用 " + eff.id +
      (eff.id !== sch.rec.id ? "（系统推荐 " + sch.rec.id + "）" : "") +
      " · 第 " + eff.finishWeek + " 周完工" + (eff.late > 0 ? " · 需谈交期" : ""));

    renderSchedDetail(sch, eff);

    set(q("r1-sched-note"),
      "<b>调度规则</b>　① 每个产品的模具只在一家厂，成形（下料/弯管/热气胀/抛丸，约六成工时）永远发生在模具厂，" +
      "这是拆单拆不掉的瓶颈；② 在手订单按交期从近到远尽快排，新单只能插进空隙，产能口径为标准当量件（大件更吃产能）；" +
      "③ 方案 B 拆的是「后段 + 末端交付」，不新增模具费，但改变运距；方案 C 才是真正的双厂并行，代价是一次性模具投入，" +
      "且新模 " + C.NEWTOOL_LEAD + " 周后才能投产；④ 点选任一方案即按它重算上面的判定与可行性；⑤ 全部放不进交期时给兜底推荐，剩下的动作是与客户谈延期或分批。");
  }

  /* ---- 选中方案的排产明细 ---- */
  function renderSchedDetail(sch, eff) {
    var el = q("r1-sched-detail");
    if (!el) return;
    var nW = Math.max(6, Math.min(C.WEEK_HORIZON, eff.finishWeek));
    var capF = C.PRODUCTS[sch.pid].capFactor;

    function row(label, vals, cls) {
      return "<tr" + (cls ? ' class="' + cls + '"' : "") + "><td>" + label + "</td>" +
        vals.map(function (v) { return "<td>" + v + "</td>"; }).join("") + "</tr>";
    }
    var rows = "";
    ["XC", "HF"].forEach(function (pl) {
      var P = C.PLANTS[pl];
      rows += row(P.short + " 在手", Array.apply(null, Array(nW)).map(function (_, i) {
        return Math.round(basePct(sch, pl, i) * 100) + "%";
      }));
      rows += row(P.short + " 本单", Array.apply(null, Array(nW)).map(function (_, i) {
        var v = eff.per[pl][i] || 0;
        return v > 0.5 ? '<b>+' + Math.round(v) + "</b>" : "—";
      }), "is-add");
      rows += row(P.short + " 合计", Array.apply(null, Array(nW)).map(function (_, i) {
        var t = basePct(sch, pl, i) + (eff.per[pl][i] || 0) / sch.base.cap[pl];
        return t > 0.5 ? Math.round(t * 100) + "%" : "—";
      }));
    });

    var legs;
    if (eff.qVia > 0 && eff.qDirect > 0) {
      legs = [
        ["本厂直发", eff.qDirect, eff.unitDirect, eff.distDirect, C.PLANTS[sch.mold].short],
        ["姊妹厂交付", eff.qVia, eff.unitVia, eff.distVia, C.PLANTS[sch.sister].short]
      ];
    } else if (eff.qVia > 0) {
      legs = [["全部经姊妹厂交付", eff.qVia, eff.unitVia, eff.distVia, C.PLANTS[sch.sister].short]];
    } else {
      legs = [["整单直发", sch.qty, eff.unitDirect, eff.distDirect, C.PLANTS[sch.prefer].short]];
    }

    set(el,
      '<div class="sch-dt-title">方案 ' + eff.id + " · " + eff.name + " · 逐周排产明细（前 " + nW + " 周）" +
        (eff.id !== sch.rec.id ? '<span class="tag tag-warning">手动指定 · 系统推荐 ' + sch.rec.id + "</span>" : "") + "</div>" +
        '<table class="sch-dt"><tr><th></th>' +
        Array.apply(null, Array(nW)).map(function (_, i) { return "<th>W" + (i + 1) + "</th>"; }).join("") +
        (eff.finishWeek > nW ? "<th>…</th>" : "") + "</tr>" + rows + "</table>" +
        '<div class="sch-dblocks"><div>' +
        '<div class="sch-dt-h">交付拆分与运距</div>' +
        legs.map(function (lg) {
          return '<div class="row-between" style="font-size:var(--fs-xs)"><span style="color:var(--text-2)">' +
            lg[0] + " · " + lg[4] + "</span><span class=\"num\">" + num(lg[1], 0) + " 件 × " + num(lg[2]) +
            " 元 <span class='xs muted'>· " + num(lg[3], 0) + " km</span></span></div>";
        }).join("") +
        '<div class="cx-mini" style="margin-top:4px">混合单件 ' + num(eff.unit) + " 元 · 本单 " + num(sch.qty, 0) +
        " 件 ≈ " + Math.round(sch.eq) + " 当量（capFactor " + capF.toFixed(2) + "，大件占产能更多）</div></div>" +
        "<div>" +
        '<div class="sch-dt-h">成本勾稽</div>' +
        '<div class="row-between" style="font-size:var(--fs-xs)"><span style="color:var(--text-2)">收入 ' +
        num(sch.price) + " 元 × " + num(sch.qty, 0) + ' 件</span><span class="num">' + wan(eff.revenue) + " 万</span></div>" +
        '<div class="row-between" style="font-size:var(--fs-xs)"><span style="color:var(--text-2)">制造成本</span><span class="num">−' +
        wan(eff.costTotal) + " 万</span></div>" +
        (eff.oneOff > 0 ? '<div class="row-between" style="font-size:var(--fs-xs)"><span style="color:var(--text-2)">一次性投入（开模）</span><span class="num">−' +
        wan(eff.oneOff) + " 万</span></div>" : "") +
        '<div class="row-between" style="font-size:var(--fs-xs);border-top:1px solid var(--divider);padding-top:6px;margin-top:4px">' +
        '<span style="color:var(--text-2)">订单毛利额</span><span class="num" style="color:' +
        (eff.gross >= 0 ? "var(--success)" : "var(--danger)") + '">' + wan(eff.gross) + " 万 · " + pc(eff.margin, 0) + "</span></div>" +
        '<div class="cx-mini" style="margin-top:4px">对比系统推荐 ' + sch.rec.id + "：毛利 " +
        (eff.gross - sch.rec.gross >= 0 ? "+" : "") + wan(eff.gross - sch.rec.gross) + " 万 · 完工 " +
        (eff.finishWeek - sch.rec.finishWeek >= 0 ? "晚 " : "早 ") + Math.abs(eff.finishWeek - sch.rec.finishWeek) + " 周</div>" +
        "</div></div>");
  }
  function basePct(sch, pl, i) { return sch.base.pct[pl][i] || 0; }

  /* ======================================================================
     R2 · 全生命周期
     ====================================================================== */
  function initR2() {
    if (!q("r2-prod")) return;
    buildSelect(q("r2-prod"), Object.keys(C.PRODUCTS).map(function (k) {
      return { v: k, t: C.PRODUCTS[k].id + " " + C.PRODUCTS[k].name };
    }), "PA-01");
    buildSelect(q("r2-plant"), [
      { v: "XC", t: "六安工厂" }, { v: "HF", t: "合肥工厂" }
    ], "XC");
    buildSelect(q("r2-cus"), Object.keys(C.CUSTOMERS).map(function (k) {
      return { v: k, t: C.CUSTOMERS[k].name };
    }), "CUS-BYD-ZZ");
    ["r2-prod", "r2-plant", "r2-cus"].forEach(function (id) {
      q(id).addEventListener("change", renderR2);
    });
  }

  function renderR2() {
    if (!q("r2-flow")) return;
    var pid = q("r2-prod").value, pl = q("r2-plant").value, cus = q("r2-cus").value;
    var c = C.cost(pid, pl, CFG, cus);
    var p = C.PRODUCTS[pid];
    var maxV = 0;
    C.STAGES.forEach(function (s) { if (c.stages[s.id].total > maxV) maxV = c.stages[s.id].total; });

    set(q("r2-flow"), C.STAGES.map(function (s) {
      var v = c.stages[s.id].total;
      return '<button class="cx-step' + (s.id === STAGE_SEL ? " is-on" : "") + (s.id === "S1" || s.id === "S9" ? " is-src" : "") + '" data-stage="' + s.id + '">' +
        '<span class="si">' + s.id + "</span>" +
        '<span class="sn">' + s.name + "</span>" +
        '<span class="sv">' + num(v) + "</span>" +
        '<span class="sbar"><i style="width:' + (v / maxV * 100).toFixed(1) + '%"></i></span></button>';
    }).join(""));
    set(q("r2-flow-note"), p.id + " " + p.name + " · " + C.PLANTS[pl].short + " · 单件 " + num(c.total) + " 元");

    set(q("r2-cum"), C.STAGES.map(function (s) {
      var v = c.stages[s.id].total;
      return '<span style="flex:' + (v / c.total * 100).toFixed(2) + " 1 0;background:" + (s.id === STAGE_SEL ? "var(--brand-500)" : "var(--brand-500)") +
        ";opacity:" + (s.id === STAGE_SEL ? 1 : 0.5) + '" title="' + s.id + " " + s.name + " " + num(v) + ' 元 · ' + pc(v / c.total) + '"></span>';
    }).join(""));
    set(q("r2-cum-note"), "九段合计 " + num(c.total) + " 元 · 材料与热气胀两段占 " +
      pc((c.stages.S1.total + c.stages.S4.total) / c.total, 0));

    /* 明细 */
    var st = null;
    C.STAGES.forEach(function (s) { if (s.id === STAGE_SEL) st = s; });
    var sv = c.stages[st.id];
    set(q("r2-detail-title"), st.id + " · " + st.name);
    set(q("r2-detail-meta"), num(sv.total) + " 元 · 占 " + pc(sv.total / c.total));
    var pairs = [];
    C.ITEMS.forEach(function (it) {
      if (sv.items[it.key] > 0.005) pairs.push({ n: it.name, v: sv.items[it.key], c: it.color });
    });
    set(q("r2-detail"),
      '<p class="xs" style="color:var(--text-2);line-height:1.75;margin:0 0 12px">' + st.desc + "</p>" +
      '<div class="cx-bars">' + barList(pairs) + "</div>" +
      '<div class="cx-note" style="margin-top:12px">' + (STAGE_NOTE[st.id] || "") + "</div>");

    /* 表 */
    var acc = 0;
    set(q("r2-table"), C.STAGES.map(function (s) {
      var v = c.stages[s.id].total;
      acc += v;
      return "<tr" + (s.id === STAGE_SEL ? ' class="is-warn"' : "") + ">" +
        '<td class="td-strong">' + s.id + " " + s.name + "</td>" +
        '<td class="num-cell">' + num(v) + "</td>" +
        '<td class="num-cell">' + pc(v / c.total) + "</td>" +
        '<td class="num-cell">' + num(acc) + "</td></tr>";
    }).join(""));
    set(q("r2-total"), num(c.total));

    /* 勾稽 */
    var itemSum = 0, stageSum = 0;
    C.ITEMS.forEach(function (it) { itemSum += c.items[it.key]; });
    C.STAGES.forEach(function (s) { stageSum += c.stages[s.id].total; });
    var d = c.detail;
    var matExpect = d.material.draw * d.material.unitPrice - (d.material.draw - d.material.net) * d.material.scrapPrice;
    set(q("r2-check"), [
      ["九阶段之和", num(stageSum) + " 元", Math.abs(stageSum - c.total) < 0.01],
      ["十一项成本之和", num(itemSum) + " 元", Math.abs(itemSum - c.total) < 0.01],
      ["材料复算（领料 − 废料抵扣）", num(matExpect) + " 元", Math.abs(matExpect - c.items.material) < 0.01],
      ["单件领料 " + num(d.material.draw, 3) + " kg（" + C.REGIONS[d.material.region].short + "利用率 " + pc(d.material.yieldPct, 1) + "）",
        d.material.matName, true]
    ].map(function (x) {
      return '<div class="row-between" style="font-size:var(--fs-xs)">' +
        '<span style="color:var(--text-2)">' + x[0] + "</span>" +
        '<span class="num" style="color:var(--text-1)">' + (x[2] ? "✓ " : "✗ ") + x[1] + "</span></div>";
    }).join(""));

    $$("[data-stage]").forEach(function (b) {
      b.addEventListener("click", function () {
        STAGE_SEL = b.getAttribute("data-stage");
        renderR2();
      });
    });
  }

  /* ======================================================================
     R3 · 两厂产能调度
     ====================================================================== */
  function renderR3() {
    if (!q("r3-plants")) return;
    var pcmp = C.plantCompare(CFG);

    set(q("r3-plants"), ["XC", "HF"].map(function (pl) {
      var x = pcmp[pl], P = x.plant;
      return '<div class="cx-plant" style="--tag-color:' + P.color + '">' +
        '<div class="hd"><span class="nm">' + P.short + '</span><span class="ct">' + P.city + " · " + P.shifts + " · " + P.staff + " 人</span></div>" +
        '<div class="metrics">' +
        "<div class='m'><div class='k'>日产能</div><div class='v'>" + num(x.capDaily, 0) + "<small>件</small></div></div>" +
        "<div class='m'><div class='k'>在手</div><div class='v'>" + num(x.qty, 0) + "<small>件</small></div></div>" +
        "<div class='m'><div class='k'>占用</div><div class='v'>" + pc(x.util, 0) + "</div></div>" +
        "</div>" +
        '<div class="cx-util"><i style="width:' + (x.util * 100).toFixed(1) + "%;background:" + P.color + '"></i></div>' +
        '<div class="scope"><b style="color:var(--text-2)">主打</b>　' + P.strength + "<br>" +
        '<b style="color:var(--text-2)">产线</b>　' + P.lines.join(" / ") + "</div></div>";
    }).join(""));

    /* 换厂对照 */
    var rows = C.ORDERS.filter(function (o) { return o.status !== "done"; });
    set(q("r3-table"), rows.map(function (o) {
      var e = C.orderEval(o, CFG);
      var alt = e.plantId === "XC" ? "HF" : "XC";
      var a = C.orderEval({ customerId: o.customerId, productId: o.productId, qty: o.qty, dueDays: o.dueDays, plantId: alt, newPart: o.newPart }, CFG);
      var diff = a.unit.total - e.unit.total;
      var slackDiff = a.slack - e.slack;
      var advice;
      if (diff < -1) {
        advice = a.slack > 3 ? '<span class="tag tag-success">建议换厂</span>'
          : '<span class="tag tag-warning">更便宜但挤产能</span>';
      } else if (diff > 1) {
        advice = '<span class="tag tag-outline">保持现厂</span>';
      } else {
        advice = '<span class="tag tag-outline">基本持平</span>';
      }
      return '<tr' + (diff < -1 && a.slack > 3 ? ' class="is-warn"' : "") + ">" +
        '<td class="td-strong mono">' + o.id + "</td>" +
        "<td>" + C.PRODUCTS[o.productId].name + ' <span class="xs muted">' + C.CUSTOMERS[o.customerId].name.split(" · ")[0] + "</span></td>" +
        "<td>" + C.PLANTS[e.plantId].short + "</td>" +
        '<td class="num-cell">' + num(e.unit.total) + "</td>" +
        '<td class="num-cell">' + num(a.unit.total) + "</td>" +
        '<td class="num-cell">' + (diff > 0 ? "+" : "") + num(diff) + "</td>" +
        '<td class="num-cell">' + (slackDiff > 0 ? "+" : "") + num(slackDiff, 1) + "</td>" +
        "<td>" + advice + "</td></tr>";
    }).join(""));
    set(q("r3-note"), "共 " + rows.length + " 张在制单，其中 " +
      rows.filter(function (o) {
        var e = C.orderEval(o, CFG);
        return o.plantId !== C.PRODUCTS[o.productId].homePlant;
      }).length + " 张跨厂生产");

    /* 甘特 */
    var lanes = { XC: [], HF: [] };
    rows.forEach(function (o) {
      var e = C.orderEval(o, CFG);
      lanes[e.plantId].push({ o: o, days: e.prodDays, due: o.dueDays });
    });
    var cols = ["#22c3a6", "#7aa2f7", "#e0a458", "#9d7cf4", "#5ec8e5"];
    var html = "";
    html += '<div class="axis"><span></span><span class="t"><i>第 1 周</i><i>第 2 周</i><i>第 3 周</i><i>第 4 周</i></span></div>';
    ["XC", "HF"].forEach(function (pl) {
      var list = lanes[pl].sort(function (a, b) { return a.due - b.due; });
      var acc = 0;
      var bars = list.map(function (x, i) {
        var start = acc; acc += x.days;
        var left = Math.max(0, start / 28 * 100), w = Math.min(100 - left, x.days / 28 * 100);
        return '<span class="bar" style="left:' + left.toFixed(2) + "%;width:" + Math.max(1.5, w).toFixed(2) +
          "%;background:" + cols[i % cols.length] + '" title="' + x.o.id + " · " + num(x.days, 1) + ' 天">' + x.o.id + "</span>";
      }).join("");
      html += '<div class="lane"><span class="nm">' + C.PLANTS[pl].short + "</span>" +
        '<span class="track">' + bars +
        '<i class="wk" style="left:25%"></i><i class="wk" style="left:50%"></i><i class="wk" style="left:75%"></i></span></div>';
    });
    set(q("r3-gantt"), html);
    var totalDays = Math.max.apply(null, ["XC", "HF"].map(function (pl) {
      return lanes[pl].reduce(function (a, x) { return a + x.days; }, 0);
    }));
    set(q("r3-gantt-note"), "最长排程 " + num(totalDays, 1) + " 天，四周窗口" + (totalDays > 28 ? "已排满，再接单要外协或加班" : "还有余量"));

    /* 调拨账 */
    var hfOrders = rows.filter(function (o) { return C.orderEval(o, CFG).plantId === "HF"; });
    var hfQty = hfOrders.reduce(function (a, o) { return a + o.qty; }, 0);
    var perUnit = C.cost("PA-01", "HF", CFG).detail.interplant;
    var tot = 0;
    hfOrders.forEach(function (o) { tot += C.cost(o.productId, "HF", CFG, o.customerId).detail.interplant * o.qty; });
    var s = C.summary(CFG);
    set(q("r3-transfer"),
      '<div class="cx-impact" style="grid-template-columns:1fr 1fr">' +
      '<div class="c"><div class="k">调拨件数</div><div class="v">' + num(hfQty, 0) + "<small>件</small></div></div>" +
      '<div class="c"><div class="k">单件调拨</div><div class="v">' + num(perUnit) + "<small>元</small></div></div>" +
      '<div class="c"><div class="k">本期调拨额</div><div class="v">' + wan(tot) + "<small>万</small></div></div>" +
      '<div class="c"><div class="k">占区域物流</div><div class="v">' + pc(tot / (s.logistics || 1), 0) + "</div></div></div>" +
      '<div class="cx-note">' + CFG.interplant_km + " km × " + num(CFG.interplant_rate) + " 元/公里 ÷ " + CFG.interplant_load +
      " 件 × 空返 " + pc(CFG.empty_return, 0) + " = " + num(perUnit) + " 元/件。把调拨单价改到 8 元，合肥所有单的毛利会一起掉。</div>" +
      '<button class="btn btn-secondary btn-sm" data-goto="r4"><span data-icon="sliders" class="ico-sm"></span>改调拨参数</button>');

    /* 瓶颈 */
    set(q("r3-bottleneck"), [
      ["热气胀线（六安）", pcmp.XC.util, "两班 22 h/天，节拍 72 秒/件"],
      ["机加与切孔（合肥）", pcmp.HF.util, "三台加工中心，换型 15 min"],
      ["涂装（合肥）", Math.min(0.95, pcmp.HF.util * 0.86), "与机加共用班次"]
    ].map(function (x) {
      return '<div><div class="row-between" style="font-size:var(--fs-xs);margin-bottom:4px">' +
        '<span style="color:var(--text-2)">' + x[0] + "</span>" +
        '<span class="num" style="color:var(--text-1)">' + pc(x[1], 0) + "</span></div>" +
        '<div class="cx-util" style="margin-top:0"><i style="width:' + (x[1] * 100).toFixed(1) +
        "%;background:" + (x[1] > 0.85 ? "var(--danger)" : x[1] > 0.7 ? "var(--warning)" : "var(--success)") + '"></i></div>' +
        '<div class="cx-mini" style="margin-top:4px">' + x[2] + "</div></div>";
    }).join("") + '<div class="cx-note">产能口径按 30 天滚动，含在制与待投产；超过 85% 视为瓶颈。</div>');

    injectIcons(q("r3-transfer"));
  }

  /* ======================================================================
     R4 · 成本参数中心
     ====================================================================== */
  function scenName() {
    var n = "基准情景";
    C.SCENARIOS.forEach(function (s) { if (s.id === SCEN) n = s.name; });
    return n;
  }

  /* ---------------------------------------------- 区域切换 + 区域差异对照 */
  function renderRegTabs() {
    set(q("p-regtabs"), Object.keys(C.REGIONS).map(function (rid) {
      var R = C.REGIONS[rid], pl = plantOfRegion(rid), cf = cfgRegion(rid);
      return '<button class="cx-regtab' + (rid === CUR_REGION ? " is-on" : "") + '" data-reg="' + rid + '">' +
        '<span class="n">' + R.name + "</span>" +
        '<span class="p">' + R.prov + " · " + C.PLANTS[pl].short + "</span>" +
        '<span class="m"><i>工时 ' + num(cf.labor_rate) + "</i><i>电 " + num(cf.elec_price, 3) +
        "</i><i>利用率 " + pc(cf.material_yield) + "</i></span></button>";
    }).join(""));

    $$("#p-regtabs .cx-regtab").forEach(function (b) {
      b.addEventListener("click", function () {
        CUR_REGION = b.getAttribute("data-reg");
        renderRegTabs(); renderRegCmp(); renderParams();
      });
    });
  }

  function renderRegCmp() {
    var rid = CUR_REGION, oid = rid === "HA" ? "EA" : "HA";
    var R = C.REGIONS[rid], O = C.REGIONS[oid];
    var cf = cfgRegion(rid), of = cfgRegion(oid);
    var pid = "PA-01", p = C.PRODUCTS[pid];
    var a = C.regionBench(pid, rid, CFG, p.customerHint[0]);
    var b = C.regionBench(pid, oid, CFG, p.customerHint[0]);
    var mSelf = a.total - a.items.logistics, mOther = b.total - b.items.logistics;
    var diff = mSelf - mOther;
    var parts = [
      ["材料", a.items.material - b.items.material],
      ["人工", a.items.labor - b.items.labor],
      ["能源", a.items.energy - b.items.energy],
      ["质量", a.items.quality - b.items.quality],
      ["设备", a.items.equipment - b.items.equipment]
    ].sort(function (x, y) { return Math.abs(y[1]) - Math.abs(x[1]); });
    var big = parts[0];

    set(q("p-regcmp"), [
      ["本区出厂成本", num(mSelf) + " 元", pidNameLocal(pid) + " · 不含干线", ""],
      [O.short + "出厂成本", num(mOther) + " 元", "同一产品同一运距", ""],
      ["区域差", (diff > 0 ? "+" : "") + num(diff) + " 元", diff > 0 ? "本区更贵" : "本区更省",
        diff > 0 ? "danger" : "success"],
      ["最大差异项", big[0], (big[1] > 0 ? "+" : "") + num(big[1]) + " 元", ""]
    ].map(function (k) {
      return '<div class="c"><div class="k">' + k[0] + '</div><div class="v' +
        (k[3] ? " is-" + k[3] : "") + '">' + k[1] + '</div><div class="cx-mini">' + k[2] + "</div></div>";
    }).join("") +
      '<div class="cx-regnote">' + R.note + "</div>" +
      '<div class="cx-mini" style="margin-top:6px">口径：假设该区域具备 ' + pidNameLocal(pid) +
      " 的全套模具、全流程本地完成，剥离跨厂调拨，只看区域本身的价与效率。</div>");

    injectIcons(q("p-regcmp"));
  }

  function pidNameLocal(pid) { return C.PRODUCTS[pid].name; }

  function renderScen() {
    set(q("p-scen"), C.SCENARIOS.map(function (s) {
      return '<button class="s' + (s.id === SCEN ? " is-on" : "") + '" data-scen="' + s.id + '">' + s.name + "</button>";
    }).join(""));
    var cur = null;
    C.SCENARIOS.forEach(function (s) { if (s.id === SCEN) cur = s; });
    set(q("p-scen-desc"), cur ? cur.desc : "");
    set(q("p-state"), SCEN === "custom" ? "自定义 " + overCount() + " 项" : scenName());
    if (q("p-state")) q("p-state").className = "tag " + (SCEN === "base" ? "tag-outline" : SCEN === "custom" ? "tag-warning" : "tag-info");

    $$("[data-scen]").forEach(function (b) {
      b.addEventListener("click", function () {
        SCEN = b.getAttribute("data-scen");
        var s = null;
        C.SCENARIOS.forEach(function (x) { if (x.id === SCEN) s = x; });
        OVER = s && s.over ? JSON.parse(JSON.stringify(s.over)) : {};
        rebuild();
        renderAll(true);
      });
    });
  }

  /* 影响指标：以「区域整体」为单位，不看单厂 */
  function renderImpact() {
    var now = C.summary(CFG), base = C.summary(BASE);
    var dMargin = (now.margin - base.margin) * 100;
    var dGross = now.gross - base.gross;
    set(q("p-impact"), [
      ["区域毛利率", pc(now.margin), "基准 " + pc(base.margin)],
      ["区域毛利额", wan(now.gross), "万元 · " + now.running + " 张在制"],
      ["毛利率变化", (dMargin > 0 ? "+" : "") + num(dMargin, 2), "个点"],
      ["毛利额变化", (dGross > 0 ? "+" : "") + wan(dGross), "万元"]
    ].map(function (k, i) {
      var bad = (i === 2 && dMargin < -0.01) || (i === 3 && dGross < -1000);
      var good = (i === 2 && dMargin > 0.01) || (i === 3 && dGross > 1000);
      var tag = bad ? '<span class="tag tag-danger">不利</span>' : good ? '<span class="tag tag-success">有利</span>' : "";
      return '<div class="c"><div class="k">' + k[0] + " " + tag + '</div><div class="v">' + k[1] + "</div>" +
        '<div class="cx-mini">' + k[2] + "</div></div>";
    }).join(""));

    /* 两厂分别受多大影响 —— 区域参数改了，只该动落在该区域的厂 */
    var pn = C.plantCompare(CFG), pb = C.plantCompare(BASE);
    set(q("p-impact-plant"), ["XC", "HF"].map(function (pl) {
      var d = (pn[pl].margin - pb[pl].margin) * 100;
      return '<div class="row-between" style="font-size:var(--fs-xs);padding:4px 0">' +
        '<span>' + C.PLANTS[pl].short + ' <span class="cx-mini">' + C.REGIONS[C.PLANTS[pl].region].short + "</span></span>" +
        '<span class="num">' + pc(pn[pl].margin) + " " +
        (Math.abs(d) < 0.005 ? '<span class="cx-mini">持平</span>' :
          '<span style="color:' + (d > 0 ? "var(--success)" : "var(--danger)") + '">' + (d > 0 ? "+" : "") + num(d, 2) + " pt</span>") +
        "</span></div>";
    }).join(""));
  }

  /* ------------------------------------------------------------ 参数表 */
  function scaleOf(p) { return p.sc || 1; }
  function fmtVal(p, v) {
    var x = v / scaleOf(p);
    if (p.type === "pct") return (v * 100).toFixed(2);
    if (Math.abs(x - Math.round(x)) < 1e-9) return String(Math.round(x));
    return x.toFixed(2);
  }
  function parseVal(p, s) {
    var x = parseFloat(s);
    if (!isFinite(x)) return null;
    if (p.type === "pct") return x / 100;
    return x * scaleOf(p);
  }
  function unitLabel(p) { return p.u; }

  var SCOPE_LABEL = { global: "全域", region: "区域", plant: "工厂" };

  function setParam(p, val) {
    if (p.scope === "global") {
      OVER[p.k] = val;
    } else if (p.scope === "region") {
      if (!OVER.__region) OVER.__region = {};
      if (!OVER.__region[CUR_REGION]) OVER.__region[CUR_REGION] = {};
      OVER.__region[CUR_REGION][p.k] = val;
    } else {
      if (!OVER.__plant) OVER.__plant = {};
      var pl = plantOfRegion(CUR_REGION);
      if (!OVER.__plant[pl]) OVER.__plant[pl] = {};
      OVER.__plant[pl][p.k] = val;
    }
    rebuild();
  }

  function renderParams() {
    var cf = cfgRegion(CUR_REGION);
    var oid = CUR_REGION === "HA" ? "EA" : "HA";
    var of = cfgRegion(oid);
    var bf = C.cfg(null, plantOfRegion(CUR_REGION));      /* 该区域的默认值 */
    var html = "", g = "";
    C.PARAMS.forEach(function (p) {
      if (p.g !== g) {
        if (g) html += "</div>";
        g = p.g;
        var cnt = C.PARAMS.filter(function (x) { return x.g === g; }).length;
        html += '<div class="grp"><div class="grp-hd">' + g + ' <span class="cnt">' + cnt + " 项</span></div>";
      }
      var v = cf[p.k], dv = bf[p.k];
      var dirty = Math.abs(v - dv) > 1e-9;
      var delta = v - dv;
      var sc = scaleOf(p);
      var dtxt = "";
      if (dirty) {
        if (p.type === "pct") dtxt = (delta > 0 ? "+" : "") + (delta * 100).toFixed(2) + " pt";
        else if (sc === 10000) dtxt = (delta > 0 ? "+" : "") + (delta / 10000).toFixed(1) + " 万";
        else dtxt = (delta > 0 ? "+" : "") + (Math.abs(delta) >= 10 ? delta.toFixed(0) : delta.toFixed(2));
      }
      /* 另一区域同参数的值：只在真的不同时显示 */
      var otherTxt = "";
      if (p.scope !== "global") {
        var ov = p.scope === "region" ? of[p.k] : C.cfg(OVER, C.REGIONS[oid].plants[0])[p.k];
        if (Math.abs(ov - v) > 1e-9) {
          otherTxt = '<span class="cx-other">' + C.REGIONS[oid].short + " " + fmtVal(p, ov) + "</span>";
        }
      }
      html += '<div class="cx-prow is-' + p.scope + '">' +
        '<span class="lbl">' + p.l + '<i class="sc sc-' + p.scope.charAt(0) + '">' + SCOPE_LABEL[p.scope] + "</i></span>" +
        '<span class="ctl"><input class="cx-num' + (dirty ? " is-dirty" : "") + '" type="number" step="' +
        (p.type === "pct" ? (p.step * 100).toFixed(2) : (p.step / sc)) +
        '" min="' + (p.type === "pct" ? (p.min * 100).toFixed(2) : (p.min / sc)) +
        '" max="' + (p.type === "pct" ? (p.max * 100).toFixed(2) : (p.max / sc)) +
        '" data-k="' + p.k + '" value="' + fmtVal(p, v) + '"></span>' +
        '<span class="unit">' + unitLabel(p) + otherTxt + "</span>" +
        '<span class="dlt" style="color:' + (delta > 0 ? "var(--danger)" : delta < 0 ? "var(--success)" : "var(--text-4)") + '">' + dtxt + "</span>" +
        '<span class="hint">' + (p.hint || "") + "</span></div>";
    });
    if (g) html += "</div>";
    set(q("p-params"), html);

    if (q("p-scope-note")) {
      set(q("p-scope-note"), "当前区域：<b>" + C.REGIONS[CUR_REGION].name + " · " +
        C.PLANTS[plantOfRegion(CUR_REGION)].short + "</b>　改动只作用于这个区域（全域项除外）。" +
        (overCount() ? "　已覆盖 " + overCount() + " 项。" : ""));
    }

    $$("#p-params .cx-num").forEach(function (inp) {
      inp.addEventListener("input", function () {
        var k = inp.getAttribute("data-k");
        var meta = null;
        C.PARAMS.forEach(function (p) { if (p.k === k) meta = p; });
        var val = parseVal(meta, inp.value);
        if (val == null) return;
        setParam(meta, Math.min(meta.max, Math.max(meta.min, val)));
        SCEN = "custom";
        if (q("p-state")) { q("p-state").textContent = "自定义 " + overCount() + " 项"; q("p-state").className = "tag tag-warning"; }
        renderImpact();
        renderRegTabs(); renderRegCmp();
        renderAllExceptParams();
        var nf = cfgRegion(CUR_REGION), nb = C.cfg(null, plantOfRegion(CUR_REGION));
        inp.classList.toggle("is-dirty", Math.abs(nf[k] - nb[k]) > 1e-9);
      });
      inp.addEventListener("blur", function () {
        var k = inp.getAttribute("data-k");
        var meta = null;
        C.PARAMS.forEach(function (p) { if (p.k === k) meta = p; });
        inp.value = fmtVal(meta, cfgRegion(CUR_REGION)[k]);
      });
    });
  }


  /* ======================================================================
     常驻右侧 · 成本智能问答（Dock）
     ----------------------------------------------------------------------
     不是独立页面：面板挂在 app 右侧，任何页面都能唤起。问答、风险预警、
     实施建议三个视图共用同一份实时算出来的结论，改参数后一起变。
     ====================================================================== */
  var QA_LOG = [];
  var QA_READY = false;
  var DOCK_TAB = "chat";
  var RISK_CACHE = null, ACT_CACHE = null;

  function dockEl() { return q("qd-dock"); }
  function dockVer() { return overCount() ? "覆盖 " + overCount() + " 项" : "基准参数"; }

  function dockTab(name) {
    DOCK_TAB = name;
    var d = dockEl(); if (d) d.setAttribute("data-tab", name);
    $$(".qd-tab").forEach(function (b) { b.classList.toggle("is-on", b.getAttribute("data-qtab") === name); });
    $$(".qd-ico[data-qtab]").forEach(function (b) { b.classList.toggle("is-on", b.getAttribute("data-qtab") === name); });
    $$(".qd-pane").forEach(function (p) { p.classList.toggle("is-on", p.getAttribute("data-pane") === name); });
    if (name === "risk") renderRisk();
    if (name === "act") renderAdvice();
    if (name === "lib") renderQaLib();
    if (name === "chat") {
      var log = q("qa-log");
      if (log) log.scrollTop = log.scrollHeight;
    }
  }

  /* ---- 对话流 ---- */
  function qaMsg(role, html) {
    QA_LOG.push(html);
    var box = q("qa-log");
    if (!box) return;
    box.insertAdjacentHTML("beforeend", html);
    box.scrollTop = box.scrollHeight;
  }

  function qaMe(text) {
    return '<div class="qa-msg is-me"><div class="qa-bub">' + esc(text) + "</div></div>";
  }

  function qaBot(r) {
    var facts = (r.facts || []).map(function (f) {
      return '<div class="qa-fact"><div class="k">' + f[0] + '</div><div class="v">' + f[1] +
        '</div><div class="d">' + (f[2] == null ? "" : f[2]) + "</div></div>";
    }).join("");
    var bullets = (r.bullets || []).map(function (b) { return "<li>" + b + "</li>"; }).join("");
    return '<div class="qa-msg is-bot"><div class="qa-ava">析</div><div class="qa-bub">' +
      '<div class="qa-meta"><span class="tag ' + (r.tag && /不建议|缺口|亏/.test(r.tag) ? "tag-warning" : "tag-info") + '">' +
      (r.tag || "已核算") + '</span><span class="g">' + (r.group || "") + "</span></div>" +
      '<div class="qa-title">' + r.title + "</div>" +
      '<div class="qa-lead">' + r.lead + "</div>" +
      (facts ? '<div class="qa-facts">' + facts + "</div>" : "") +
      (bullets ? '<ul class="qa-bullets">' + bullets + "</ul>" : "") +
      '<div class="qa-source"><span class="lb">依据</span><code>' + (r.source || "COST") +
      "</code>" + (overCount() ? "<span>· 覆盖 " + overCount() + " 项</span>" : "") + "</div>" +
      "</div></div>";
  }

  function qaMiss(r) {
    var list = (r.suggestions || []).map(function (it) {
      return '<button class="qa-chip" data-q="' + esc(it.q) + '">' + it.q + "</button>";
    }).join("");
    return '<div class="qa-msg is-bot"><div class="qa-ava">析</div><div class="qa-bub">' +
      '<div class="qa-title">当前没有对应的演示数据</div>' +
      '<div class="qa-lead">' +
      (r.error ? "演示测算暂时失败，请调整问题后重试。" : "当前可查询成本、毛利、产能与报价的演示测算。") +
      "</div>" + (list ? '<div class="qa-chips" style="padding:10px 0 0">' + list + "</div>" : "") +
      "</div></div>";
  }

  function qaThinking() {
    return '<div class="qa-msg is-bot" id="qa-think"><div class="qa-ava">析</div>' +
      '<div class="qa-bub"><div class="qa-think"><i></i><i></i><i></i>' +
      "<span>正在按当前参数计算…</span></div></div></div>";
  }

  function qaAsk(text) {
    var box = q("qa-log");
    if (!box || !text || !text.trim()) return;
    qaMsg("me", qaMe(text));
    box.insertAdjacentHTML("beforeend", qaThinking());
    box.scrollTop = box.scrollHeight;
    setTimeout(function () {
      var t = q("qa-think"); if (t) t.parentNode.removeChild(t);
      var r = window.QA ? window.QA.ask(text, OVER) : { miss: true };
      qaMsg("bot", r.miss ? qaMiss(r) : qaBot(r));
      bindChip();
    }, 300);
  }

  function bindChip() {
    $$("[data-q]").forEach(function (b) {
      if (b.__bound) return;
      b.__bound = true;
      b.addEventListener("click", function () {
        dockTab("chat");
        qaAsk(b.getAttribute("data-q"));
      });
    });
  }

  function qaWelcome() {
    var s = C.summary(CFG);
    qaMsg("welcome",
      '<div class="qa-msg is-bot"><div class="qa-ava">析</div><div class="qa-bub">' +
      '<div class="qa-empty">' +
      '<div class="t">成本问答（演示）</div>' +
      '<div class="d">可查询材料、人工、能源、物流和模具相关成本。' +
      '输入订单条件后，可查看单件成本、毛利和交期测算。' +
      '结果根据本页演示参数计算，正式数据请以业务系统为准。</div>' +
      '<div class="k">当前 ' + num(s.running, 0) + " 单在制 · " + num(s.qty / 10000, 1) +
      " 万件 · 六安 / 合肥工厂演示口径</div>" +
      "</div></div></div>");
  }

  /* ---- 问题库 ---- */
  function renderQaLib() {
    if (!q("qa-qs") || !window.QA) return;
    var groups = {};
    window.QA.INTENTS.forEach(function (it) {
      (groups[it.group] = groups[it.group] || []).push(it);
    });
    var html = "";
    Object.keys(groups).forEach(function (g) {
      html += '<div class="qa-grp-t">' + g + "</div>";
      groups[g].forEach(function (it) {
        html += '<button class="qa-q" data-iq="' + it.id + '">' + it.q + "</button>";
      });
    });
    set(q("qa-qs"), html);
    $$("#qa-qs .qa-q").forEach(function (b) {
      b.addEventListener("click", function () {
        var r = window.QA.run(b.getAttribute("data-iq"), OVER);
        if (r.miss) return;
        dockTab("chat");
        qaMsg("me", qaMe(r.question));
        qaMsg("bot", qaBot(r));
        bindChip();
      });
    });
  }

  /* 底部快捷提问：只放最短的那几句，窄栏里不折行 */
  var QA_CHIPS = [
    ["新订单预计毛利", "new-order"],
    ["哪些订单毛利为负", "loss-orders"],
    ["两厂成本对比", "region-diff"],
    ["钢价再涨 5%", "steel-up"]
  ];

  function renderQaChips() {
    if (!q("qa-chips") || !window.QA) return;
    var map = {};
    window.QA.INTENTS.forEach(function (it) { map[it.id] = it; });
    set(q("qa-chips"), QA_CHIPS.map(function (c) {
      return map[c[1]] ? '<button class="qa-chip" data-q="' + esc(map[c[1]].q) + '">' + c[0] + "</button>" : "";
    }).join(""));
    bindChip();
  }

  /* ---- 风险预警：全部由当前参数现场判定 ---- */
  function qaRisks() {
    var out = [];
    var pcmp = C.plantCompare(CFG);
    var sc = C.summary(CFG);

    C.ORDERS.forEach(function (o) {
      if (o.status === "done") return;
      var e = C.orderEval(o, CFG);
      if (e.margin < 0.05) {
        out.push({
          lv: e.margin < 0 ? "danger" : "warning", w: e.margin < 0 ? 0 : 1,
          k: e.margin < 0 ? "亏损" : "薄利",
          t: o.id + " 毛利 " + pc(e.margin) + " · " + C.PLANTS[e.plantId].short,
          d: "每件" + (e.unitMargin < 0 ? "亏 <b>" + num(-e.unitMargin) + "</b> 元" : "只挣 <b>" + num(e.unitMargin) + "</b> 元") +
            "，本单毛利 " + wan(e.gross) + " 万元",
          q: "现在哪几张单在亏钱？"
        });
      }
      if (e.slack < 3) {
        out.push({
          lv: "warning", w: 1, k: "交期",
          t: o.id + " 交期只剩 " + num(Math.max(e.slack, 0), 1) + " 天",
          d: "备料 3 天 + 生产 " + num(e.prodDays, 1) + " 天 + 在途 " + num(e.transitDays, 1) +
            " 天；物料没锁死就有违约风险",
          q: "两个厂的产能还剩多少？"
        });
      }
    });

    ["HF", "XC"].forEach(function (pl) {
      if (pcmp[pl].util > 0.85) {
        out.push({
          lv: "info", w: 1, k: "负荷",
          t: C.PLANTS[pl].short + " 负荷 " + pc(pcmp[pl].util, 0),
          d: "30 天在手 " + num(pcmp[pl].qty, 0) + " 件，日产能 " + num(pcmp[pl].capDaily, 0) +
            " 件，只剩 " + num(Math.max(0, pcmp[pl].capDaily * 30 - pcmp[pl].qty), 0) + " 件富余",
          q: "两个厂的产能还剩多少？"
        });
      }
    });

    if (Math.abs(sc.variance) > 0.02) {
      out.push({
        lv: sc.variance > 0 ? "warning" : "success", w: 2, k: "偏差",
        t: "已交付成本" + (sc.variance > 0 ? "超标准 " : "低于标准 ") + pc(Math.abs(sc.variance)),
        d: "6 单累计 " + wan(Math.abs(sc.actSum - sc.stdSum)) + " 万元，" + maxDevName(sc) + " 是最大偏差项",
        q: "已交付的单，钱漏在哪了？"
      });
    }

    out.sort(function (a, b) { return (a.w || 0) - (b.w || 0); });
    return out.slice(0, 6);
  }

  function renderRisk() {
    var box = q("qd-risk"); if (!box) return;
    var items = RISK_CACHE || (RISK_CACHE = qaRisks());
    if (!items.length) {
      set(box, '<div class="qd-empty">当前参数下没有触发预警。<br>把钢价或电价调高再看一次。</div>');
      return;
    }
    set(box, '<div class="qd-sec">按当前参数实时判定 · <b>' + items.length + "</b> 项</div>" +
      items.map(function (it) {
        return '<div class="qd-item" style="--lv:var(--' + it.lv + ')">' +
          '<div class="t"><span class="kt">' + it.k + "</span><span>" + it.t + "</span></div>" +
          '<div class="d">' + it.d + "</div>" +
          '<div class="a"><button class="qd-askb" data-q="' + esc(it.q) + '">问依据 →</button></div></div>';
      }).join(""));
    bindChip();
  }

  /* ---- 实施建议：每条都换算成钱和件 ---- */
  function qaAdvice() {
    var out = [], sc = C.summary(CFG), pcmp = C.plantCompare(CFG);
    var live = C.ORDERS.filter(function (o) { return o.status !== "done"; })
      .map(function (o) { return { o: o, e: C.orderEval(o, CFG) }; })
      .sort(function (a, b) { return a.e.margin - b.e.margin; });

    /* 1 · 挪单：最差的那张换到另一厂 */
    if (live.length) {
      var w = live[0], alt = w.e.plantId === "XC" ? "HF" : "XC";
      var e2 = C.orderEval(Object.assign({}, w.o, { plantId: alt }), CFG);
      var save = w.e.unit.total - e2.unit.total;
      if (save > 0.5) {
        out.push({
          k: "调度", t: "把 " + w.o.id + " 挪到" + C.PLANTS[alt].short,
          d: "单件省 <b>" + num(save) + " 元</b>，本单省 " + wan(save * w.o.qty) + " 万元；换厂后交期余量 " +
            num(e2.slack, 1) + " 天" + (e2.slack < 3 ? "（<b>偏紧，先锁料</b>）" : "（够用）"),
          q: "把这张单换到另一个厂，划不划算？"
        });
      }
    }

    /* 2 · 报价下限 */
    var u3 = C.cost("PA-03", "HF", CFG).total;
    var floor3 = u3 / (1 - CFG.target_margin);
    var list3 = C.PRODUCTS["PA-03"].listPrice;
    out.push({
      k: "报价", t: "A 柱报价下限 " + num(floor3) + " 元/件",
      d: "按目标毛利 <b>" + pc(CFG.target_margin, 0) + "</b> 反算；指导价 " + num(list3) +
        " 元，安全垫 " + num(list3 - floor3) + " 元",
      q: "这个产品报多少钱才够毛利？"
    });

    /* 3 · 钢材议价敏感性 */
    var overLow = Object.assign({}, OVER);
    overLow.mat_22MnB5_price = CFG.mat_22MnB5_price * 0.97;
    var scL = C.summary(C.cfg(overLow));
    out.push({
      k: "议价", t: "高强钢谈到 −3%，区域毛利 +" + num((scL.margin - sc.margin) * 100, 1) + " 个点",
      d: "22MnB5 从 " + num(CFG.mat_22MnB5_price) + " 降到 " + num(CFG.mat_22MnB5_price * 0.97) +
        " 元/kg，在手订单多赚 <b>" + wan(scL.gross - sc.gross) + " 万元</b>",
      q: "材料成本还能压多少？"
    });

    /* 4 · 区域电价差 */
    var reg = {};
    if (OVER.__region) for (var rk in OVER.__region) reg[rk] = Object.assign({}, OVER.__region[rk]);
    reg.EA = Object.assign({}, reg.EA, { elec_price: C.REGIONAL.HA.elec_price });
    var cfgE = C.cfg(Object.assign({}, OVER, { __region: reg }));
    var eNow = C.cost("PA-02", "HF", CFG).total;
    var eLow = C.cost("PA-02", "HF", cfgE).total;
    var qtyHF = pcmp.HF.qty || 0;
    out.push({
      k: "能源", t: "合肥电价降到六安水平（−" + num(C.REGIONAL.EA.elec_price - C.REGIONAL.HA.elec_price, 3) + " 元/度）",
      d: "PA-02 单件省 <b>" + num(eNow - eLow) + " 元</b>，在手 " + num(qtyHF / 10000, 1) +
        " 万件省 " + wan((eNow - eLow) * qtyHF) + " 万元；合同里争取谷段基数",
      q: "两个区域的参数具体差在哪几项？"
    });

    return out;
  }

  function renderAdvice() {
    var box = q("qd-act"); if (!box) return;
    var items = ACT_CACHE || (ACT_CACHE = qaAdvice());
    if (!items.length) { set(box, '<div class="qd-empty">暂无可执行动作。</div>'); return; }
    set(box, '<div class="qd-sec">按当前参数可执行的 · <b>' + items.length + "</b> 条</div>" +
      items.map(function (it) {
        return '<div class="qd-item" style="--lv:var(--brand-500)">' +
          '<div class="t"><span class="kt">' + it.k + "</span><span>" + it.t + "</span></div>" +
          '<div class="d">' + it.d + "</div>" +
          '<div class="a"><button class="qd-askb" data-q="' + esc(it.q) + '">问依据 →</button></div></div>';
      }).join("") +
      '<div class="qd-sec" style="margin-top:4px">改一个参数，这四条会跟着重算</div>');
    bindChip();
  }

  /* ---- 汇总刷新 ---- */
  function refreshDockNums() {
    RISK_CACHE = qaRisks();
    ACT_CACHE = qaAdvice();
    if (q("qd-n-risk")) q("qd-n-risk").textContent = RISK_CACHE.length;
    if (q("qd-n-act")) q("qd-n-act").textContent = ACT_CACHE.length;
  }

  function renderDock() {
    if (!q("qa-log")) return;
    if (q("qd-ver")) q("qd-ver").textContent = dockVer();
    if (!QA_READY) {
      QA_READY = true;
      qaWelcome();
      renderQaLib();
      renderQaChips();
      bindAsk();
    }
    refreshDockNums();
    if (DOCK_TAB !== "chat") dockTab(DOCK_TAB);
  }

  /* 参数改动后：标签数字、当前视图一起刷 */
  function dockSync() {
    if (!q("qd-dock")) return;
    if (q("qd-ver")) q("qd-ver").textContent = dockVer();
    refreshDockNums();
    if (DOCK_TAB === "risk") renderRisk();
    else if (DOCK_TAB === "act") renderAdvice();
    markStale();
  }

  /* 参数一改，聊天里已有的答案就变成旧口径了：隔一会儿插一条提示，
     避免每敲一个数字都刷一行。 */
  var STALE_T = null;
  function markStale() {
    if (!QA_READY || QA_LOG.length < 2) return;
    if (!q("qa-log")) return;
    clearTimeout(STALE_T);
    STALE_T = setTimeout(function () {
      var box = q("qa-log");
      if (!box || !box.lastElementChild) return;
      if (box.lastElementChild.className === "qa-note") return;
      box.insertAdjacentHTML("beforeend",
        '<div class="qa-note">参数已改为「' + dockVer() + '」· 上面的数字是旧口径，再问一次就是新的</div>');
      box.scrollTop = box.scrollHeight;
    }, 1100);
  }

  function bindAsk() {
    if (!q("qa-send") || q("qa-send").__bound) return;
    q("qa-send").__bound = true;
    q("qa-send").addEventListener("click", function () {
      var inp = q("qa-input");
      qaAsk(inp.value);
      inp.value = "";
      inp.focus();
    });
    q("qa-input").addEventListener("keydown", function (ev) {
      if (ev.key !== "Enter") return;
      var inp = q("qa-input");
      qaAsk(inp.value);
      inp.value = "";
    });
  }

  function initDock() {
    if (!q("qd-dock")) return;
    renderDock();
    dockTab("chat");

    /* 面板常驻：data-dock 只剩 reset（新对话） */
    D.addEventListener("click", function (ev) {
      var t = ev.target.closest("[data-dock]");
      if (!t) return;
      if (t.getAttribute("data-dock") === "reset") {
        QA_LOG = [];
        set(q("qa-log"), "");
        qaWelcome();
        var inp = q("qa-input"); if (inp) { inp.value = ""; inp.focus(); }
      }
    });

    D.addEventListener("click", function (ev) {
      var t = ev.target.closest("[data-qtab]");
      if (!t) return;
      dockTab(t.getAttribute("data-qtab"));
    });
  }

  /* ======================================================================
     R5 · 偏差复盘
     ====================================================================== */
  function renderR5() {
    if (!q("r5-dev")) return;
    var s = C.summary(CFG);
    if (C.ORDERS.some(function (o) { return o.status === "done" && !o.actualFactor; })) {
      set(q("r5-kpi"), '<div class="kpi"><div class="kpi-l">已交付订单</div><div class="kpi-v">' +
        num(s.done, 0) + '<small>单</small></div><div class="kpi-m">来自航宇演示数据库</div></div>' +
        '<div class="kpi"><div class="kpi-l">标准成本</div><div class="kpi-v">' + wan(s.stdSum) +
        '<small>万元</small></div><div class="kpi-m">按当前成本参数测算</div></div>' +
        '<div class="kpi"><div class="kpi-l">实际成本 / 偏差</div><div class="kpi-v">—</div>' +
        '<div class="kpi-m">尚无财务实绩记录</div></div>');
      set(q("r5-tags"), '<span class="tag tag-outline">实际成本待接入</span>');
      set(q("r5-dev"), '<p class="xs muted">缺少已交付订单的实际成本记录，暂无法计算成本偏差。</p>');
      set(q("r5-dev-note"), "数据待接入");
      set(q("r5-table"), C.ORDERS.filter(function (o) { return o.status === "done"; }).map(function (o) {
        var std = C.cost(o.productId, o.plantId, CFG, o.customerId).total;
        return '<tr><td class="td-strong mono">' + esc(o.id) + '</td><td>' +
          esc(C.PRODUCTS[o.productId].name) + '</td><td>' + esc(C.PLANTS[o.plantId].short) +
          '</td><td class="num-cell">' + num(o.qty, 0) + '</td><td class="num-cell">' + num(std) +
          '</td><td class="num-cell">—</td><td class="num-cell">—</td><td class="num-cell">—</td><td>待实绩</td></tr>';
      }).join(""));
      set(q("r5-std"), wan(s.stdSum));
      set(q("r5-act"), "—"); set(q("r5-diff"), "—"); set(q("r5-rate"), "—");
      set(q("r5-findings"), '<p class="xs muted">实际成本数据接入后，可按订单和成本项目复盘偏差。</p>');
      return;
    }
    var diff = s.actSum - s.stdSum;

    set(q("r5-kpi"), [
      ["已交付订单", num(s.done, 0), "单", "按交付件数加权"],
      ["标准成本", wan(s.stdSum), "万元", "报价时口径"],
      ["实际成本", wan(s.actSum), "万元", "财务结账口径"],
      ["偏差额", (diff > 0 ? "+" : "") + wan(diff), "万元", diff > 0 ? "超支" : "节约"],
      ["偏差率", (diff > 0 ? "+" : "") + pc(diff / s.stdSum), "", "目标 ±2%"],
      ["最大超支项", maxDevName(s), "", maxDevValue(s)]
    ].map(function (k, i) {
      var cls = "kpi" + ((i === 3 || i === 4) && diff > 0 ? " is-warn" : "");
      return '<div class="' + cls + '"><div class="kpi-l">' + k[0] + '</div>' +
        '<div class="kpi-v">' + k[1] + (k[2] ? "<small>" + k[2] + "</small>" : "") + "</div>" +
        '<div class="kpi-m">' + k[3] + "</div></div>";
    }).join(""));
    set(q("r5-tags"), [
      diff / s.stdSum > 0.02 ? '<span class="tag tag-danger">■ 偏差超 2%</span>' : '<span class="tag tag-success">✓ 偏差在容忍带内</span>',
      '<span class="tag tag-outline">' + C.REGION.snapshot + " 结账</span>"
    ].join(""));

    /* 归因条 */
    var devs = C.ITEMS.map(function (it) {
      return { key: it.key, name: it.name, v: s.itemAct[it.key] - s.itemStd[it.key], std: s.itemStd[it.key] };
    }).filter(function (d) { return Math.abs(d.v) > 1; });
    devs.sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); });
    var maxAbs = Math.max.apply(null, devs.map(function (d) { return Math.abs(d.v); }));
    set(q("r5-dev"), devs.map(function (d) {
      var up = d.v > 0;
      var w = maxAbs > 0 ? Math.abs(d.v) / maxAbs * (up ? 62 : 28) : 0;
      return '<div class="r"><span class="n">' + d.name + "</span>" +
        '<span class="ax"><i class="' + (up ? "up" : "dn") + '" style="width:' + w.toFixed(1) + "%;--w:" + w.toFixed(1) + '%"></i></span>' +
        '<span class="v">' + (up ? "+" : "") + wan(d.v) + " 万</span></div>";
    }).join(""));
    set(q("r5-dev-note"), "共 " + devs.length + " 项有偏差 · 单位万元");

    /* 订单表 */
    var done = C.ORDERS.filter(function (o) { return o.status === "done"; })
      .map(function (o) {
        var std = C.cost(o.productId, o.plantId, CFG, o.customerId).total;
        var act = C.actualCost(o, CFG);
        return { o: o, std: std, act: act };
      });
    set(q("r5-table"), done.map(function (r) {
      var o = r.o, f = o.actualFactor;
      var fac = [
        ["材料", f.material], ["能源", f.energy], ["人工", f.labor],
        ["物流", f.logistics], ["质量", f.quality]
      ].sort(function (a, b) { return Math.abs(b[1]) - Math.abs(a[1]); });
      var rate = (r.act - r.std) / r.std;
      return "<tr" + (rate > 0.04 ? ' class="is-risk"' : "") + ">" +
        '<td class="td-strong mono">' + o.id + "</td>" +
        "<td>" + C.PRODUCTS[o.productId].name + ' <span class="xs muted">' + C.CUSTOMERS[o.customerId].name.split(" · ")[0] + "</span></td>" +
        "<td>" + C.PLANTS[o.plantId].short + "</td>" +
        '<td class="num-cell">' + num(o.qty, 0) + "</td>" +
        '<td class="num-cell">' + num(r.std) + "</td>" +
        '<td class="num-cell">' + num(r.act) + "</td>" +
        '<td class="num-cell">' + (r.act - r.std > 0 ? "+" : "") + num(r.act - r.std) + "</td>" +
        '<td class="num-cell">' + (rate > 0 ? "+" : "") + pc(rate) + "</td>" +
        "<td><span class=\"chip\">" + fac[0][0] + " " + (fac[0][1] > 0 ? "+" : "") + pc(fac[0][1], 1) + "</span>" +
        '<span class="chip">' + fac[1][0] + " " + (fac[1][1] > 0 ? "+" : "") + pc(fac[1][1], 1) + "</span></td></tr>";
    }).join(""));
    set(q("r5-std"), wan(s.stdSum));
    set(q("r5-act"), wan(s.actSum));
    set(q("r5-diff"), (diff > 0 ? "+" : "") + wan(diff));
    set(q("r5-rate"), (diff > 0 ? "+" : "") + pc(diff / s.stdSum));

    /* 结论 */
    var top = devs[0], second = devs[1];
    var findings = [
      ["最大超支在「" + top.name + "」", "累计 " + (top.v > 0 ? "+" : "") + wan(top.v) + " 万元，占标准成本 " +
        pc(Math.abs(top.v) / s.stdSum) + "。这一项要在下一轮报价里按新口径调价，否则每单都在替上游垫钱。"],
      ["质量成本在抬", "6 单里有 4 单的质量成本高于标准，最多的一单高了 " +
        pc(Math.max.apply(null, C.ORDERS.filter(function (o) { return o.status === "done"; })
          .map(function (o) { return o.actualFactor.quality; }))) + "，指向抛丸后表面返修，需要工艺侧给结论。"],
      ["物流偏差在正负之间互相抵消", (function () {
        var dl = s.itemAct.logistics - s.itemStd.logistics;
        if (Math.abs(dl) < 2000) return "六单的运费偏差互相抵消，净额不到 0.2 万元 —— 但单看每单波动到 ±8%，说明干线报价还没标准化，应改为按线路锁定年框价。";
        return "运费整体" + (dl > 0 ? "超" : "省") + wan(Math.abs(dl)) + " 万元，属于偶发（回程带货 / 临时改配），不应写进标准成本。";
      })()]
    ];
    set(q("r5-findings"), findings.map(function (f, i) {
      return '<div><div class="row-between" style="margin-bottom:4px">' +
        '<span class="card-title" style="font-size:var(--fs-sm)">' + f[0] + "</span>" +
        '<span class="chip">' + (i + 1) + "</span></div>" +
        '<p class="xs muted" style="margin:0;line-height:1.7">' + f[1] + "</p></div>";
    }).join(""));
  }

  function maxDevName(s) {
    var best = "", bv = 0;
    C.ITEMS.forEach(function (it) {
      var d = s.itemAct[it.key] - s.itemStd[it.key];
      if (Math.abs(d) > Math.abs(bv)) { bv = d; best = it.name; }
    });
    return best;
  }
  function maxDevValue(s) {
    var bv = 0;
    C.ITEMS.forEach(function (it) {
      var d = s.itemAct[it.key] - s.itemStd[it.key];
      if (Math.abs(d) > Math.abs(bv)) bv = d;
    });
    return (bv > 0 ? "+" : "") + wan(bv) + " 万元";
  }

  /* ======================================================================
     R6 · 报价与决策
     ====================================================================== */
  /* 外协：郑州经开区一家专做管件的老厂，报价为「到厂价」（含对方运费）。
     价格表按产品给，比自制约便宜 1–2 元，但交期长、质量责任在对方。 */
  var OUT = {
    price: { "PA-01": 99, "PA-02": 88, "PA-03": 67, "PA-04": 138 },
    inspect: 1.5, risk: 0.03, lead: 12, plant: "郑州经开区"
  };

  function outsourceUnit(pid) {
    var base = OUT.price[pid];
    return base + OUT.inspect + base * OUT.risk + CFG.handling_fee;
  }

  function renderR6() {
    if (!q("r6-plans")) return;
    var o = curOrder();
    var eX = C.orderEval(Object.assign({}, o, { plantId: "XC" }), CFG);
    var eH = C.orderEval(Object.assign({}, o, { plantId: "HF" }), CFG);
    var oUnit = outsourceUnit(o.productId, o.customerId);
    var price = eX.price;
    var oGross = (price - oUnit) * o.qty - (o.newPart ? (CFG.tooling_cost + CFG.fixture_cost + CFG.tryout_cost) : 0);

    set(q("r6-order-tag"), o.id + " · " + C.CUSTOMERS[o.customerId].name.split(" · ")[0] + " · " + num(o.qty, 0) + " 件");
    set(q("r6-sub"), C.PRODUCTS[o.productId].name + " · 交期 " + o.dueDays + " 天 · 报价 " + num(price) + " 元/件");

    var plans = [
      {
        n: "六安工厂自产", e: eX, unit: eX.unit.total, margin: eX.margin, gross: eX.gross,
        lead: eX.leadDays, cap: "占热气胀线 " + num(o.qty / eX.capPerDay, 1) + " 天",
        risk: "模具与工艺都在自己手上，风险最低；跨省干线是唯一的成本敏感项。"
      },
      {
        n: "合肥工厂自产", e: eH, unit: eH.unit.total, margin: eH.margin, gross: eH.gross,
        lead: eH.leadDays, cap: "占后段线 " + num(o.qty / eH.capPerDay, 1) + " 天",
        risk: "要付 " + CFG.interplant_km + " km 半成品调拨；靠近客户，改单响应快。"
      },
      {
        n: "外协 · " + OUT.plant, e: null, unit: oUnit, margin: (price - oUnit) / price, gross: oGross,
        lead: OUT.lead + 0.5, cap: "不占自有产能", out: true,
        risk: "关键工序外置需客户备案；质量与交期由对方决定，来料不良由我方承担。"
      }
    ];
    /* 比价不能只看裸成本：外协的质量与交期不确定性按 2 元/件折价计入，
       否则会出现「为了 1 块钱把关键工序交出去」的荒唐决策。 */
    plans.forEach(function (p) { p.eff = p.unit + (p.out ? 2 : 0); });
    var best = plans.slice().sort(function (a, b) { return a.eff - b.eff; })[0];

    set(q("r6-plans"), plans.map(function (p) {
      return '<tr class="' + (p === best ? "is-best" : "") + '">' +
        '<td class="td-strong">' + p.n + (p === best ? ' <span class="tag tag-success">推荐</span>' : "") + "</td>" +
        '<td class="n">' + num(p.unit) + (p.out ? '<span class="cx-mini"> +2 风险</span>' : "") + "</td>" +
        '<td class="n">' + num(price - p.unit) + "</td>" +
        '<td class="n">' + pc(p.margin) + "</td>" +
        '<td class="n">' + wan(p.gross) + " 万</td>" +
        '<td class="n">' + num(p.lead, 1) + "</td>" +
        '<td class="n" style="font-size:var(--fs-2xs)">' + p.cap + "</td>" +
        '<td style="font-size:var(--fs-2xs);line-height:1.6;color:var(--text-3)">' + p.risk + "</td></tr>";
    }).join(""));
    set(q("r6-verdict"), "推荐「" + best.n + "」：单件 " + num(best.unit) + " 元、毛利率 " + pc(best.margin) +
      "、交期 " + num(best.lead, 1) + " 天。" +
      (function () {
        var out = plans.filter(function (p) { return p.out; })[0];
        var self = plans[0];
        if (!out) return "";
        var gap = self.unit - out.unit;
        return gap > 0 ? "外协裸成本便宜 " + num(gap) + " 元，但加上 2 元质量与交期风险折价后仍不划算 —— 不值得为 " +
          num(gap) + " 元把关键工序交出去。" : "外协比自产贵 " + num(-gap) + " 元，没有讨论空间。";
      })() +
      "三个方案的最大成本差已到 " +
      num(Math.max.apply(null, plans.map(function (p) { return p.unit; })) - Math.min.apply(null, plans.map(function (p) { return p.unit; }))) +
      " 元/件，本单就是 " + wan((Math.max.apply(null, plans.map(function (p) { return p.unit; })) - Math.min.apply(null, plans.map(function (p) { return p.unit; }))) * o.qty) + " 万元。");

    /* 敏感性：材料 × 运费 */
    var matKeys = ["mat_22MnB5_price", "mat_34MnB5_price", "mat_6061_T6_price"];
    var rowsF = [0.92, 1.0, 1.08], colsF = [0.8, 1.0, 1.2];
    var head = '<thead><tr><th>材料 \\ 运费</th>' + colsF.map(function (f) {
      return '<th class="n">' + (f === 1 ? "基准 " : (f > 1 ? "+" : "") + Math.round((f - 1) * 100) + "% ") + num(CFG.truck_rate * f) + " 元/km</th>";
    }).join("") + "</tr></thead>";
    var body = rowsF.map(function (mf) {
      var over = {};
      matKeys.forEach(function (k) { over[k] = BASE[k] * mf; });
      return "<tr><td>" + (mf === 1 ? "基准" : (mf > 1 ? "+" : "") + Math.round((mf - 1) * 100) + "%") + "</td>" +
        colsF.map(function (tf) {
          var c = C.cfg(over);
          c.truck_rate = BASE.truck_rate * tf;
          var e = C.orderEval(Object.assign({}, o, { plantId: "XC" }), c);
          var m = e.margin;
          var bg = m < 0 ? "var(--danger-bg)" : m < CFG.target_margin ? "var(--warning-bg)" : m < CFG.target_margin + 0.04 ? "var(--surface-2)" : "var(--success-bg)";
          return '<td class="n" style="background:' + bg + '">' + pc(m) + "</td>";
        }).join("") + "</tr>";
    }).join("");
    set(q("r6-sens"), head + "<tbody>" + body + "</tbody>");
    set(q("r6-sens-note"), "按六安方案 · 目标毛利 " + pc(CFG.target_margin, 0));

    /* 建议 */
    var floor = eX.unit.total / (1 - CFG.target_margin);
    var advice = [
      ["报价下限", "按目标毛利 " + pc(CFG.target_margin, 0) + " 反算，单价不应低于 <b>" + num(floor) + " 元/件</b>；当前报 " + num(price) + " 元，安全垫 " + num(price - floor) + " 元。"],
      ["最敏感的杠杆", "材料每涨 8%，毛利率掉 " + num((eX.margin - C.orderEval(Object.assign({}, o, { plantId: "XC" }), (function () { var c = C.cfg(); c.mat_22MnB5_price = BASE.mat_22MnB5_price * 1.08; return c; })()).margin) * 100, 1) + " 个点；运费每涨 20% 只掉 " + num((eX.margin - C.orderEval(Object.assign({}, o, { plantId: "XC" }), (function () { var c = C.cfg(); c.truck_rate = BASE.truck_rate * 1.2; return c; })()).margin) * 100, 1) + " 个点。谈价先谈钢。"],
      ["要不要外协", best.n.indexOf("外协") === 0 ? "外协确实更便宜，但要先确认客户接受关键工序外置，并把这部分质量风险计入准备金。" : "外协在当前参数下不划算，只有当自有产能排满（>90%）或客户接受涨价时才考虑。"]
    ];
    set(q("r6-advice"), advice.map(function (a, i) {
      return '<div><div class="cx-k" style="margin-bottom:4px">' + (i + 1) + " · " + a[0] + "</div>" +
        '<p class="xs" style="margin:0;line-height:1.75;color:var(--text-2)">' + a[1] + "</p></div>";
    }).join(""));
  }

  /* ======================================================================
     报价单
     ====================================================================== */
  function renderQuote() {
    var o = curOrder();
    var e = C.orderEval(o, CFG);
    var p = C.PRODUCTS[o.productId], cus = C.CUSTOMERS[o.customerId];
    var it = e.unit.items;
    var group = [
      ["材料与辅材", it.material + it.consumable],
      ["能源动力", it.energy],
      ["人工与设备", it.labor + it.equipment],
      ["模具摊销", it.tooling],
      ["质量成本", it.quality],
      ["包装", it.packaging],
      ["物流交付", it.logistics],
      ["资金占用", it.capital],
      ["制造管理费", it.overhead]
    ];
    var html = '<div class="q-hd"><div><h3>成本报价单 · ' + p.name + "</h3>" +
      '<div class="xs muted">' + cus.name + " · " + C.PLANTS[e.plantId].short + " · " + C.REGION.name + "</div></div>" +
      '<div style="text-align:right"><div class="no">QT-' + C.REGION.snapshot.replace(/-/g, "") + "-" + o.productId.slice(3) + "</div>" +
      '<div class="xs muted">有效期 30 天 · 参数 ' + (SCEN === "base" ? "基准" : scenName()) + "</div></div></div>" +
      '<table><tbody>' +
      '<tr><td>订单 / 数量</td><td class="n">' + num(o.qty, 0) + " 件</td></tr>" +
      '<tr><td>承诺交期</td><td class="n">' + o.dueDays + " 天</td></tr>" +
      group.map(function (g) { return "<tr><td>" + g[0] + '</td><td class="n">' + num(g[1]) + "</td></tr>"; }).join("") +
      '<tr class="sum"><td>单件成本</td><td class="n">' + num(e.unit.total) + " 元</td></tr>" +
      '<tr><td>报价单价</td><td class="n">' + num(e.price) + " 元</td></tr>" +
      '<tr><td>单件毛利</td><td class="n">' + num(e.unitMargin) + " 元（" + pc(e.margin) + "）</td></tr>" +
      (e.oneOff ? "<tr><td>一次性投入</td>" + '<td class="n">' + wan(e.oneOff) + " 万元</td></tr>" : "") +
      '<tr class="sum"><td>订单毛利总额</td><td class="n">' + wan(e.gross) + " 万元</td></tr>" +
      "</tbody></table>" +
      '<div class="cx-note" style="margin-top:12px">本报价按全生命周期成本口径（含物流、资金占用与制造管理费），不含税；' +
      "模具与工装按 " + num(CFG.tooling_life, 0) + " 件寿命摊销。参数版本：" + (SCEN === "base" ? "基准" : scenName()) +
      "（材料 " + num(CFG.mat_22MnB5_price) + " 元/kg、运价 " + num(CFG.truck_rate) + " 元/km）。</div>";
    set(q("quote-body"), html);
  }

  /* ======================================================================
     统一渲染
     ====================================================================== */
  function renderAllExceptParams() {
    snapshotBase();
    renderR0(); renderR1(); renderR2(); renderR3(); renderR5(); renderR6();
    dockSync();          /* 右侧面板的预警 / 建议跟着参数一起重算 */
  }
  function renderAll(includeParams) {
    renderAllExceptParams();
    if (includeParams !== false) renderParams();
    renderImpact();
  }

  /* 参数变化时，BASE 不变（基准永远是最初的默认值），只重算各页 */
  function snapshotBase() { /* 占位：保持 BASE 恒定，便于显示与基准的差 */ }

  /* ---------------------------------------------------------------- 绑定 */
  function init() {
    snapIcons();
    if (window.QA) window.QA.bind(C);

    /* 顶层按钮 */
    if (q("p-reset")) {
      q("p-reset").addEventListener("click", function () {
        OVER = {}; rebuild(); SCEN = "base";
        renderAll(true); renderRegTabs(); renderRegCmp();
      });
    }
    if (q("f-quote")) {
      q("f-quote").addEventListener("click", function () {
        renderQuote();
        var m = q("md-quote");
        if (m) { m.classList.add("open"); var mk = $(".mask"); if (mk) mk.classList.add("open"); }
      });
    }
    if (q("f-compare")) q("f-compare").addEventListener("click", function () {
      var t = $('.nav-item[data-goto="r6"]'); if (t) t.click();
    });
    if (q("r6-quote")) q("r6-quote").addEventListener("click", function () {
      renderQuote();
      var m = q("md-quote");
      if (m) { m.classList.add("open"); var mk = $(".mask"); if (mk) mk.classList.add("open"); }
    });

    initR1(); initR2();
    renderScen(); renderRegTabs(); renderRegCmp();
    renderAll(true);
    initDock();

    /* 页面切换后补一次重绘（hifi.js 切页会调用 activateIn） */
    var lastPage = "r0";
    D.addEventListener("click", function (ev) {
      var t = ev.target.closest("[data-goto]");
      if (!t) return;
      var id = t.getAttribute("data-goto");
      if (id === lastPage) return;
      lastPage = id;
      setTimeout(function () {
        if (id === "r2") renderR2();
        if (id === "r3") renderR3();
        if (id === "r5") renderR5();
        if (id === "r6") renderR6();
        if (id === "r0") renderR0();
        if (id === "r1") renderR1();
        if (id === "r4") { renderScen(); renderRegTabs(); renderRegCmp(); renderImpact(); renderParams(); }
      }, 30);
    });
  }

  /* 后台数据装入引擎后，沿用原七页的计算与交互重新绘制。 */
  window.HANGYU_COST_APP = {
    refreshFromData: function () {
      BASE = C.cfg();
      CFG = C.cfg(OVER);
      if (!C.CUSTOMERS[F.cus]) F.cus = Object.keys(C.CUSTOMERS)[0];
      if (!C.PRODUCTS[F.prod]) F.prod = Object.keys(C.PRODUCTS)[0];
      renderScen(); renderRegTabs(); renderRegCmp();
      renderAll(true);
      renderDock();
    }
  };

  if (D.readyState === "loading") D.addEventListener("DOMContentLoaded", init);
  else init();

})();

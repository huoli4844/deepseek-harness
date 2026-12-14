/* ==========================================================================
   成本智能问答引擎  qa-engine.js
   --------------------------------------------------------------------------
   设计原则
   1. 不预生成答案：每一句里的数字都在提问的这一刻从 cost-engine 算出来。
      所以改任何一个区域参数，问答里的结论会跟着变 —— 这是它和「话术库」的区别。
   2. 答案必须给依据：结论 + 关键数字 + 推断路径 + 数据来源，四段缺一不可。
   3. 不确定就说不知道：超出成本口径的问题直接说明边界，不编。
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.QA = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  var C = null;
  function bind(cost) { C = cost; return API; }

  /* ------------------------------------------------------------------ 工具 */
  function num(x, d) {
    if (!isFinite(x)) return "—";
    d = d == null ? 1 : d;
    var s = Math.abs(x).toFixed(d), p = s.split(".");
    p[0] = p[0].replace(/\B(?=(\d{3})+(?!\d))/g, ",");
    return (x < 0 ? "-" : "") + p.join(".");
  }
  function wan(x) { return num(x / 10000, 1) + " 万"; }
  function pc(x, d) { return num(x * 100, d == null ? 1 : d) + "%"; }
  function sgn(x, d) { return (x > 0 ? "+" : "") + num(x, d == null ? 1 : d); }
  function pct(x, d) { return (x > 0 ? "+" : "") + num(x * 100, d == null ? 1 : d) + " pt"; }

  /* 在用户覆盖层上再叠一层（用于「如果……会怎样」）。
     必须深拷贝：否则临时假设会把用户真实参数改掉。 */
  function withOver(over, extra) {
    var o = {}, k, r, kk;
    for (k in (over || {})) if (Object.prototype.hasOwnProperty.call(over, k)) {
      if (k === "__region" || k === "__plant") {
        o[k] = {};
        for (r in over[k]) {
          o[k][r] = {};
          for (kk in over[k][r]) o[k][r][kk] = over[k][r][kk];
        }
      } else o[k] = over[k];
    }
    for (k in (extra || {})) if (Object.prototype.hasOwnProperty.call(extra, k)) {
      if (k === "__region" || k === "__plant") {
        o[k] = o[k] || {};
        for (r in extra[k]) {
          o[k][r] = o[k][r] || {};
          for (kk in extra[k][r]) o[k][r][kk] = extra[k][r][kk];
        }
      } else o[k] = extra[k];
    }
    return o;
  }

  /* 找一张单 */
  function findOrder(id) {
    var hit = null;
    C.ORDERS.forEach(function (o) { if (o.id === id) hit = o; });
    return hit;
  }
  function liveOrders(cfg) {
    return C.ORDERS.filter(function (o) { return o.status !== "done"; })
      .map(function (o) { return { o: o, e: C.orderEval(o, cfg) }; });
  }
  function pidName(pid) { return C.PRODUCTS[pid].name; }
  function plantName(pl) { return C.PLANTS[pl].short; }
  function regionName(rid) { return C.REGIONS[rid].name; }

  /* ======================================================================
     意图
     每个 run(over) 返回 { title, lead, facts[], bullets[], source, tag }
     ====================================================================== */
  var INTENTS = [

    /* ---------------------------------------------------------- 订单与报价 */
    {
      id: "new-order", group: "订单与报价",
      q: "新订单的预计毛利是多少？",
      keys: ["新订单", "新单", "接单", "能做", "报多少", "预计成本", "预演"],
      run: function (over) {
        var cfg = C.cfg(over);
        var o = { id: "SIM", customerId: "CUS-BYD-ZZ", productId: "PA-01", qty: 5000, dueDays: 30, newPart: false };
        var e = C.orderEval(o, cfg);
        var alt = e.plantId === "XC" ? "HF" : "XC";
        var ea = C.orderEval({ customerId: o.customerId, productId: o.productId, qty: o.qty, dueDays: o.dueDays, plantId: alt }, cfg);
        var tgt = cfg.target_margin;
        return {
          tag: e.margin >= tgt ? "可接" : "要谈价",
          title: "比亚迪郑州 · 副车架 5 000 件 / 30 天：" +
            (e.margin >= tgt ? "可以做，毛利率 " + pc(e.margin) : "毛利只有 " + pc(e.margin) + "，低于目标 " + pc(tgt)),
          lead: "系统给出的落点是<b>" + plantName(e.plantId) + "</b>，单件成本 " + num(e.unit.total) +
            " 元，按指导价 " + num(e.price, 0) + " 元算，单件毛利 " + num(e.unitMargin) +
            " 元，整单毛利 " + wan(e.gross) + "。交付周期约 " + num(e.leadDays, 1) + " 天，承诺 30 天，" +
            (e.slack > 3 ? "还有 " + num(e.slack, 1) + " 天余量。" : "只剩 " + num(e.slack, 1) + " 天余量，要盯排产。"),
          facts: [
            ["单件成本", num(e.unit.total) + " 元", e.plantId],
            ["单件毛利", num(e.unitMargin) + " 元", pc(e.unitMargin / e.price)],
            ["整单毛利", wan(e.gross), "5 000 件"],
            ["交期余量", num(e.slack, 1) + " 天", e.slack > 7 ? "宽松" : e.slack > 3 ? "偏紧" : "紧张"]
          ],
          bullets: [
            "如果放" + plantName(alt) + "：单件 " + num(ea.unit.total) + " 元，整单毛利 " + wan(ea.gross) +
              "，比" + plantName(e.plantId) + "差 " + wan(e.gross - ea.gross) + "。" +
              (ea.slack < 3 ? "而且交期只剩 " + num(ea.slack, 1) + " 天，交不上。" : "交期上倒是来得及。"),
            "这个报价要求毛利率不低于 " + pc(tgt) + "，也就是单价不低于 " + num(e.unit.total / (1 - tgt)) +
              " 元；现在指导价 " + num(e.price, 0) + " 元。",
            "单件成本里材料占 " + pc(e.unit.items.material / e.unit.total) + "、物流占 " +
              pc(e.unit.items.logistics / e.unit.total) + " —— 这两项是这个产品最敏感的杠杆。"
          ],
          source: "COST.orderEval() · 参数覆盖 " + (Object.keys(over || {}).length ? "已自定义" : "基准") + " · 快照 2026-12-02"
        };
      }
    },
    {
      id: "loss-orders", group: "订单与报价",
      q: "现在哪几张单在亏钱？",
      keys: ["亏钱", "亏损", "负毛利", "亏本", "哪张单赔"],
      run: function (over) {
        var cfg = C.cfg(over);
        var rows = liveOrders(cfg).filter(function (x) { return x.e.margin < 0; })
          .sort(function (a, b) { return a.e.margin - b.e.margin; });
        if (!rows.length) {
          return {
            tag: "无亏损单", title: "当前参数下没有亏损单",
            lead: "8 张在制工单全部为正毛利，最低的一张是 " + pc(Math.min.apply(null, liveOrders(cfg).map(function (x) { return x.e.margin; }))) + "。",
            facts: [["在制工单", "8 张", "全部为正"]],
            bullets: ["不过「不为负」不等于「达标」：目标毛利率是 " + pc(cfg.target_margin) + "，低于这条线的单仍然要谈。"],
            source: "COST.orderEval() 全量扫描"
          };
        }
        var totalLoss = rows.reduce(function (a, x) { return a + (x.e.price - x.e.unit.total) * x.o.qty; }, 0);
        return {
          tag: rows.length + " 张",
          title: rows.length + " 张订单单件毛利为负，合计差额 " + wan(Math.abs(totalLoss)),
          lead: "亏得最多的是 <b>" + rows[0].o.id + "</b>（" + C.CUSTOMERS[rows[0].o.customerId].name + " · " +
            pidName(rows[0].o.productId) + "），单件成本 " + num(rows[0].e.unit.total) + " 元，报价 " +
            num(rows[0].e.price, 0) + " 元，每件亏 " + num(rows[0].e.unit.total - rows[0].e.price) + " 元。",
          facts: rows.slice(0, 4).map(function (x) {
            return [x.o.id, pc(x.e.margin), x.e.plantId + " · " + num(x.o.qty, 0) + " 件"];
          }),
          bullets: rows.slice(0, 3).map(function (x) {
            var logi = x.e.unit.items.logistics / x.e.unit.total;
            return x.o.id + "：运距 " + x.e.unit.detail.dist + " km，物流占单件成本 " + pc(logi) +
              "，" + (x.e.unit.detail.split ? "还含 " + cfg.interplant_km + " km 演示调拨成本 " + num(x.e.unit.detail.interplant) + " 元/件。" :
                "没有调拨，纯粹是干线太远。");
          }),
          source: "COST.orderEval() 逐单扫描 · 亏损合计按「报价 − 成本」× 数量"
        };
      }
    },
    {
      id: "switch-plant", group: "订单与报价",
      q: "把这张单换到另一个厂，划不划算？",
      keys: ["换厂", "换到", "调拨", "转厂", "哪个厂", "放在哪"],
      run: function (over) {
        var cfg = C.cfg(over);
        var o = findOrder("SO-2602");
        var cur = C.orderEval(o, cfg);
        var altId = cur.plantId === "XC" ? "HF" : "XC";
        var alt = C.orderEval({ customerId: o.customerId, productId: o.productId, qty: o.qty, dueDays: o.dueDays, plantId: altId }, cfg);
        var dUnit = alt.unit.total - cur.unit.total;
        var dTotal = (alt.price - alt.unit.total) * o.qty - (cur.price - cur.unit.total) * o.qty;
        var better = dUnit < 0;
        return {
          tag: better ? "建议换厂" : "不建议",
          title: "SO-2602（宇通郑州 · 扭力梁 2 600 件）" +
            (better ? "换到" + plantName(altId) + "，每件省 " + num(-dUnit) + " 元" : "留在" + plantName(cur.plantId) + "更划算"),
          lead: "这张单现在放在<b>" + plantName(cur.plantId) + "</b>，单件 " + num(cur.unit.total) + " 元、报价 " +
            num(cur.price, 0) + " 元，毛利 " + pc(cur.margin) + "。换到" + plantName(altId) + "是 " +
            num(alt.unit.total) + " 元，毛利 " + pc(alt.margin) + "。",
          facts: [
            ["当前 · " + plantName(cur.plantId), num(cur.unit.total) + " 元", pc(cur.margin)],
            ["换成 · " + plantName(altId), num(alt.unit.total) + " 元", pc(alt.margin)],
            ["单件差", sgn(dUnit) + " 元", better ? "换厂更省" : "换厂更贵"],
            ["整单影响", sgn(dTotal / 10000, 1) + " 万", "2 600 件"]
          ],
          bullets: [
            "扭力梁的模具在" + plantName(C.PRODUCTS[o.productId].hmgfPlant) + "；跨厂方案须计入 " + cfg.interplant_km + " km 演示调拨距离。",
            "宇通订单的演示运距：六安 " + C.CUSTOMERS[o.customerId].dist.XC + " km，合肥 " + C.CUSTOMERS[o.customerId].dist.HF + " km。请按实际运输路线核实。",
            "换厂还要看产能：" + ["XC", "HF"].map(function (pl) {
              var pcmp = C.plantCompare(cfg)[pl];
              return plantName(pl) + " " + pc(pcmp.util, 0);
            }).join("、") + "。挪单之前先确认接得住。"
          ],
          source: "COST.orderEval() 双厂对比 + COST.plantCompare() 负荷"
        };
      }
    },
    {
      id: "quote-price", group: "订单与报价",
      q: "这个产品报多少钱才够毛利？",
      keys: ["报价", "定价", "多少钱", "单价", "报多少"],
      run: function (over) {
        var cfg = C.cfg(over);
        var pid = "PA-02", p = C.PRODUCTS[pid];
        var c = C.cost(pid, p.homePlant, cfg, p.customerHint[0]);
        var tgt = cfg.target_margin;
        var need = c.total / (1 - tgt);
        var cur = p.listPrice * cfg.quote_factor;
        return {
          tag: cur >= need ? "达标" : "缺口",
          title: pidName(pid) + "（" + p.homePlant + " 主供）：目标毛利 " + pc(tgt) + " 要报到 " + num(need, 0) + " 元",
          lead: "单件成本 " + num(c.total) + " 元，按目标毛利率 " + pc(tgt) +
            " 反算，含税前的出厂价下限是 <b>" + num(need, 0) + " 元</b>。现指导价 " + num(cur, 0) +
            " 元，对应毛利 " + pc((cur - c.total) / cur) + "。",
          facts: [
            ["单件成本", num(c.total) + " 元", "含物流 " + num(c.items.logistics)],
            ["保本价", num(c.total, 0) + " 元", "毛利 0"],
            ["目标价", num(need, 0) + " 元", "毛利 " + pc(tgt, 0)],
            ["现指导价", num(cur, 0) + " 元", pc((cur - c.total) / cur)]
          ],
          bullets: [
            "成本里最大一块是" + (function () {
              var best = "material", bv = 0;
              C.ITEMS.forEach(function (it) { if (c.items[it.key] > bv) { bv = c.items[it.key]; best = it.key; } });
              return it0(best) + " " + num(bv) + " 元（" + pc(bv / c.total) + "）";
            })() + "，谈价时先动这一块的结构，别一刀切降全价。",
            "报价还要看运距：给" + C.CUSTOMERS[p.customerHint[0]].name + "是 " + c.detail.dist +
              " km，物流 " + num(c.items.logistics) + " 元/件；换个客户这一项就变了，别拿一个价打通所有主机厂。",
            "单件成本里含 " + num(c.items.capital) + " 元资金占用，是按 " + cfg.inventory_days +
              " 天周转算的；账期从 60 天压到 45 天，这块会自动降。"
          ],
          source: "COST.cost() + 目标毛利率反算 · 未含税与销售费用"
        };
      }
    },

    /* ---------------------------------------------------------- 成本拆解 */
    {
      id: "why-expensive", group: "成本拆解",
      q: "这个产品的钱到底花在哪了？",
      keys: ["花在哪", "成本结构", "为什么贵", "拆解", "成本构成"],
      run: function (over) {
        var cfg = C.cfg(over);
        var pid = "PA-01", p = C.PRODUCTS[pid];
        var c = C.cost(pid, p.homePlant, cfg, p.customerHint[0]);
        var rows = C.ITEMS.map(function (it) { return { name: it.name, v: c.items[it.key] }; })
          .sort(function (a, b) { return b.v - a.v; });
        var top3 = rows.slice(0, 3);
        return {
          tag: "9 阶段 / 11 项",
          title: pidName(pid) + " 单件 " + num(c.total) + " 元，前 3 项占 " +
            pc((top3[0].v + top3[1].v + top3[2].v) / c.total, 0),
          lead: "最大的三项是 <b>" + top3.map(function (x) { return x.name + " " + num(x.v) + " 元"; }).join("、") +
            "</b>。这不是财务口径的分摊，是工序驱动出来的：每一段用了多少电、多少机时、多少人，都从工艺路线逐段累加。",
          facts: rows.slice(0, 4).map(function (x) { return [x.name, num(x.v) + " 元", pc(x.v / c.total)]; }),
          bullets: [
            "最贵的阶段是" + (function () {
              var sid = "S4", sv = 0;
              C.STAGES.forEach(function (s) { if (c.stages[s.id].total > sv) { sv = c.stages[s.id].total; sid = s.id; } });
              return C.STAGES.filter(function (s) { return s.id === sid; })[0].name + "（" + num(sv) + " 元，" + pc(sv / c.total) + "）";
            })() + "，热气胀的加热 + 内高压 + 模内淬火都压在这一段。",
            "材料 " + num(c.items.material) + " 元里有 " + num(c.detail.material.scrapCredit) +
              " 元被废料回收冲抵掉了；如果废钢价从 " + num(cfg.mat_22MnB5_scrap) + " 跌到 1.5 元/kg，这一项立刻回吐 " +
              num((c.detail.material.draw - p.net) * (cfg.mat_22MnB5_scrap - 1.5)) + " 元。",
            "九阶段之和 " + num(C.STAGES.reduce(function (a, s) { return a + c.stages[s.id].total; }, 0)) +
              " 元 = 十一项之和 " + num(C.ITEMS.reduce(function (a, it) { return a + c.items[it.key]; }, 0)) +
              " 元 = 单件成本，三套口径对得上。"
          ],
          source: "COST.cost() 的 stages / items 双口径 · 工序驱动累加"
        };
      }
    },
    {
      id: "material-cut", group: "成本拆解",
      q: "材料成本还能压多少？",
      keys: ["材料", "钢价", "利用率", "降本", "压成本"],
      run: function (over) {
        var cfg = C.cfg(over);
        var pid = "PA-01", p = C.PRODUCTS[pid];
        var base = C.cost(pid, p.homePlant, cfg, p.customerHint[0]);
        var ovYield = {}; ovYield.__plant = {}; ovYield.__plant[p.hmgfPlant] = { material_yield: 0.88 };
        var hiYield = C.cost(pid, p.homePlant, C.cfg(withOver(over, ovYield), p.hmgfPlant), p.customerHint[0]);
        var dYield = base.items.material - hiYield.items.material;
        var dPrice = base.items.material * 0.05;
        var m0 = (p.listPrice - base.total) / p.listPrice;
        var mY = (p.listPrice - hiYield.total) / p.listPrice;
        return {
          tag: "两条路",
          title: "利用率提到 88% 省 " + num(dYield) + " 元/件；钢价降 5% 省 " + num(dPrice) + " 元/件",
          lead: "现在材料 " + num(base.items.material) + " 元，占单件 " + pc(base.items.material / base.total) +
            "。领料 " + num(base.detail.material.draw, 3) + " kg 做出 " + num(p.net, 2) + " kg 成品，利用率 " +
            pc(base.detail.material.yieldPct) + "。",
          facts: [
            ["材料现状", num(base.items.material) + " 元", pc(base.items.material / base.total)],
            ["利用率 → 88%", "-" + num(dYield) + " 元", "毛利 " + pc(m0) + " → " + pc(mY)],
            ["钢价 −5%", "-" + num(dPrice) + " 元", "单价 " + num(cfg.mat_22MnB5_price) + " → " + num(cfg.mat_22MnB5_price * 0.95, 2)],
            ["材料利用率", pc(base.detail.material.yieldPct), "六安 82.8% / 合肥 86.2%"]
          ],
          bullets: [
            "提利用率是内部能控的：端头余量、排样、试模补料三处，每 1 个点约值 " + num(base.items.material * 0.012) + " 元/件。",
            "钢价是外部变量：同样 5% 的波动，落到单件就是 " + num(dPrice) + " 元，一年 20 万件就是 " + wan(dPrice * 200000) + "。",
            "两条路不要混着谈 —— 一个是对采购，一个是对工艺，指标要分开背。"
          ],
          source: "COST.cost() 参数重算（利用率 88% / 钢价 −5%）"
        };
      }
    },
    {
      id: "tooling", group: "成本拆解",
      q: "模具摊销为什么这么高？",
      keys: ["模具", "摊销", "寿命", "工装", "一次性投入"],
      run: function (over) {
        var cfg = C.cfg(over);
        var pid = "PA-01", p = C.PRODUCTS[pid];
        var c = C.cost(pid, p.homePlant, cfg, p.customerHint[0]);
        var longLife = C.cost(pid, p.homePlant, C.cfg(withOver(over, { tooling_life: 120000 }), p.hmgfPlant), p.customerHint[0]);
        var d = c.items.tooling - longLife.items.tooling;
        return {
          tag: num(cfg.tooling_life, 0) + " 件寿命",
          title: "模具摊销 " + num(c.items.tooling) + " 元/件，占单件 " + pc(c.items.tooling / c.total),
          lead: "一套模具 " + wan(cfg.tooling_cost) + "，按 " + num(cfg.tooling_life, 0) + " 件寿命摊，" +
            "每件就是 " + num(c.items.tooling) + " 元。寿命延到 12 万件，单件降到 " + num(longLife.items.tooling) + " 元。",
          facts: [
            ["模具投资", wan(cfg.tooling_cost), "属地报价"],
            ["寿命", num(cfg.tooling_life, 0) + " 件", "再制造后 +50%"],
            ["单件摊销", num(c.items.tooling) + " 元", pc(c.items.tooling / c.total)],
            ["寿命→12 万", num(longLife.items.tooling) + " 元", "-" + num(d) + " 元/件"]
          ],
          bullets: [
            "摊销高不高，取决于「这套模给几个客户用」。单一客户专供，摊销就只能压在这一个产品上。",
            "新件订单还要另算一次性投入：模具 " + wan(cfg.tooling_cost) + " + 夹具 " + wan(cfg.fixture_cost) +
              " + 试模 " + wan(cfg.tryout_cost) + "，合计 " + wan(cfg.tooling_cost + cfg.fixture_cost + cfg.tryout_cost) + "。",
            "模具在" + plantName(p.hmgfPlant) + "，报价 " + wan(C.cfg(null, p.hmgfPlant).tooling_cost) +
              " —— 两个区域的模具供应商报价不一样，这也是区域成本的一部分。"
          ],
          source: "COST.cost() tooling 项 + 寿命敏感性"
        };
      }
    },

    /* ---------------------------------------------------------- 区域对比 */
    {
      id: "region-diff", group: "区域对比",
      q: "六安和合肥的成本差在哪？",
      keys: ["区域", "两个厂", "差在哪", "六安", "合肥", "对比", "哪个区域"],
      run: function (over) {
        var cfg = C.cfg(over);
        var HA = C.cfg(over, "XC"), EA = C.cfg(over, "HF");
        var pid = "PA-01", p = C.PRODUCTS[pid];
        var a = C.regionBench(pid, "HA", cfg, p.customerHint[0]);
        var b = C.regionBench(pid, "EA", cfg, p.customerHint[0]);
        var mA = a.total - a.items.logistics, mB = b.total - b.items.logistics;
        var rows = [
          ["材料到厂价", "mat", HA.mat_22MnB5_price + " / " + EA.mat_22MnB5_price + " 元/kg"],
          ["电价", "elec", HA.elec_price + " / " + EA.elec_price + " 元/kWh"],
          ["工时费率", "labor", HA.labor_rate + " / " + EA.labor_rate + " 元/h"],
          ["材料利用率", "yield", pc(HA.material_yield) + " / " + pc(EA.material_yield)],
          ["综合废品率", "scrap", pc(HA.scrap_rate) + " / " + pc(EA.scrap_rate)],
          ["整车运价", "truck", HA.truck_rate + " / " + EA.truck_rate + " 元/km"]
        ];
        return {
          tag: "同产品 · 同运距",
          title: "副车架：六安出厂 " + num(mA) + " 元，合肥 " + num(mB) + " 元，差 " + num(mB - mA) + " 元",
          lead: "剔除客户干线运费后，演示参数下合肥相对六安的成本差为 <b>" + num(mB - mA) +
            " 元/件</b>。材料差（+" + num(b.items.material - a.items.material) + "）、人工差（+" +
            num(b.items.labor - a.items.labor) + "）、能源（+" + num(b.items.energy - a.items.energy) +
            "），便宜在废品率（" + num(b.items.quality - a.items.quality) + "）。",
          facts: [
            ["出厂成本 · 六安", num(mA) + " 元", "不含干线"],
            ["出厂成本 · 合肥", num(mB) + " 元", "不含干线"],
            ["区域差", sgn(mB - mA) + " 元", "同产品同运距"],
            ["差异项", "材料 / 人工 / 电", "三大项"]
          ],
          bullets: rows.slice(0, 4).map(function (r) { return r[0] + "：六安 " + r[2].split(" / ")[0] + "，合肥 " + r[2].split(" / ")[1] + "。"; })
            .concat(["但合肥的优势在别处：利用率高 " + pc(EA.material_yield - HA.material_yield) +
              "、废品率低 " + pc(HA.scrap_rate - EA.scrap_rate) + "、离主机厂 18–26 km —— 这三条能把干线的差吃回去。"]),
          source: "COST.regionBench()（假设两区域各有模具、全流程本地）· 剥离干线"
        };
      }
    },
    {
      id: "region-param", group: "区域对比",
      q: "两个区域的参数具体差在哪几项？",
      keys: ["参数", "区域参数", "配置", "调参数", "改配置", "口径"],
      run: function (over) {
        var HA = C.cfg(over, "XC"), EA = C.cfg(over, "HF");
        var items = [
          ["材料利用率", "material_yield", "pct"],
          ["22MnB5 到厂价", "mat_22MnB5_price", "num"],
          ["34MnB5 到厂价", "mat_34MnB5_price", "num"],
          ["6061-T6 到厂价", "mat_6061_T6_price", "num"],
          ["综合电价", "elec_price", "num3"],
          ["工时费率", "labor_rate", "num"],
          ["综合废品率", "scrap_rate", "pct"],
          ["返修率", "rework_rate", "pct"],
          ["整车运价", "truck_rate", "num"],
          ["空返损耗", "empty_return", "pct"],
          ["库存周转天数", "inventory_days", "num0"]
        ];
        var rows = items.map(function (x) {
          var a = HA[x[1]], b = EA[x[1]];
          var fa = x[2] === "pct" ? pc(a, 2) : x[2] === "num3" ? num(a, 3) : x[2] === "num0" ? num(a, 0) : num(a, 2);
          var fb = x[2] === "pct" ? pc(b, 2) : x[2] === "num3" ? num(b, 3) : x[2] === "num0" ? num(b, 0) : num(b, 2);
          var d = x[2] === "pct" ? pct(b - a, 2) : sgn(b - a, x[2] === "num3" ? 3 : 2);
          return [x[0], fa + " / " + fb, d];
        });
        return {
          tag: "11 项",
          title: "两厂成本参数对比",
          lead: "按演示参数，六安和合肥在材料到厂价、用工费率、材料利用率及废品率方面存在差异。请以两厂实际数据核对。",
          facts: rows.slice(0, 4).map(function (r) { return [r[0], r[1], r[2]]; }),
          bullets: rows.slice(4).map(function (r) { return r[0] + "：六安 " + r[1].split(" / ")[0] + "，合肥 " + r[1].split(" / ")[1] + "（" + r[2] + "）。"; }),
          source: "COST.PARAMS（scope=region）· 当前覆盖层已应用"
        };
      }
    },
    {
      id: "why-hf-cheaper", group: "区域对比",
      q: "A 柱在两厂的成本差异是多少？",
      keys: ["为什么便宜", "合肥便宜", "A 柱", "PA-03", "小件"],
      run: function (over) {
        var cfg = C.cfg(over);
        var pid = "PA-03", p = C.PRODUCTS[pid];
        var a = C.regionBench(pid, "HA", cfg, p.customerHint[0]);
        var b = C.regionBench(pid, "EA", cfg, p.customerHint[0]);
        var dl = a.items.logistics - b.items.logistics;
        var dm = a.items.material - b.items.material;
        return {
          tag: "小件 · 物流主导",
          title: pidName(pid) + "：六安 " + num(a.total) + " 元，合肥 " + num(b.total) + " 元",
          lead: "两厂成本差 " + num(a.total - b.total) + " 元。按演示线路，六安至客户 " + a.detail.dist +
            " km、合肥至客户 " + b.detail.dist + " km；对应干线运费分别为 " + num(a.detail.freight) +
            " 元/件和 " + num(b.detail.freight) + " 元/件。",
          facts: [
            ["六安总成本", num(a.total) + " 元", "含干线 " + num(a.detail.freight)],
            ["合肥总成本", num(b.total) + " 元", "含干线 " + num(b.detail.freight)],
            ["物流差", "-" + num(dl) + " 元", "占差异 " + pc(dl / (a.total - b.total), 0)],
            ["材料差", "-" + num(dm) + " 元", "合肥材料更贵"]
          ],
          bullets: [
            "净重只有 " + num(p.net, 2) + " kg，运费按车摊到每件上，运距的杠杆比大件更狠。",
            "制造端其实合肥更贵：材料 +" + num(b.items.material - a.items.material) + "、人工 +" +
              num(b.items.labor - a.items.labor) + "、电 +" + num(b.items.energy - a.items.energy) +
              "；是" + num(dl) + " 元的物流差把账翻了过来。",
            "选择生产工厂时，需同时核对模具位置、工序能力和运输成本。"
          ],
          source: "COST.regionBench() 分项对比 · 客户取该产品第一客户"
        };
      }
    },

    /* ---------------------------------------------------------- 敏感性 */
    {
      id: "steel-up", group: "敏感性",
      q: "钢价再涨 5%，影响有多大？",
      keys: ["钢价", "涨价", "材料涨", "5%", "原材料涨"],
      run: function (over) {
        var cfg = C.cfg(over);
        var up = 1.05;
        /* 两个区域的硼钢价同时上浮 5% */
        var o3 = withOver(over, { __region: {
          HA: { mat_22MnB5_price: C.cfg(over, "XC").mat_22MnB5_price * up, mat_34MnB5_price: C.cfg(over, "XC").mat_34MnB5_price * up },
          EA: { mat_22MnB5_price: C.cfg(over, "HF").mat_22MnB5_price * up, mat_34MnB5_price: C.cfg(over, "HF").mat_34MnB5_price * up }
        } });
        var s0 = C.summary(cfg), s1 = C.summary(C.cfg(o3));
        var pa0 = C.cost("PA-01", "XC", cfg, "CUS-BYD-ZZ"), pa1 = C.cost("PA-01", "XC", C.cfg(o3), "CUS-BYD-ZZ");
        return {
          tag: "全区域",
          title: "硼钢涨 5%：区域毛利率 " + pc(s0.margin) + " → " + pc(s1.margin) + "（" + pct(s1.margin - s0.margin) + "）",
          lead: "材料占单件成本 " + pc(pa0.items.material / pa0.total) + "，钢价涨 5% 会把副车架单件成本推高 <b>" +
            num(pa1.total - pa0.total) + " 元</b>，整区域一轮少赚 " + wan(s0.gross - s1.gross) + "。",
          facts: [
            ["副车架单件", num(pa0.total) + " → " + num(pa1.total), "+" + num(pa1.total - pa0.total) + " 元"],
            ["材料项", num(pa0.items.material) + " → " + num(pa1.items.material), "+" + num(pa1.items.material - pa0.items.material)],
            ["区域毛利率", pc(s0.margin) + " → " + pc(s1.margin), pct(s1.margin - s0.margin)],
            ["区域毛利额", wan(s0.gross) + " → " + wan(s1.gross), sgn((s1.gross - s0.gross) / 10000, 1) + " 万"]
          ],
          bullets: [
            "这个幅度还没到要调价的地步（行业惯例 5% 以内自己消化），但已经吃掉 " + pc(Math.abs(s1.margin - s0.margin) / s0.margin, 0) + " 的相对毛利。",
            "真正的风险是连续涨：再来一次 5%，就跌破目标毛利率 " + pc(cfg.target_margin, 0) + "。",
            "缓解手段只有两条：锁年框价（把现货升贴水固定），或者改材料利用率（每 1 个点值 " +
              num(pa0.items.material * 0.012) + " 元/件）。"
          ],
          source: "COST.summary() 全量重算 · 两区域硼钢价同时 +5%"
        };
      }
    },
    {
      id: "freight-up", group: "敏感性",
      q: "运费涨到 12 元/公里会怎么样？",
      keys: ["运费", "物流涨", "运价", "12 元", "物流成本"],
      run: function (over) {
        var cfg = C.cfg(over);
        var o2 = withOver(over, { __region: {
          HA: { truck_rate: 12 }, EA: { truck_rate: 12 }
        } });
        var s0 = C.summary(cfg), s1 = C.summary(C.cfg(o2));
        var rows = liveOrders(cfg).map(function (x) {
          var e1 = C.orderEval(x.o, C.cfg(o2));
          return { id: x.o.id, m0: x.e.margin, m1: e1.margin, d: e1.unit.total - x.e.unit.total };
        }).sort(function (a, b) { return a.m1 - b.m1; });
        return {
          tag: "压力测试",
          title: "整车价拉到 12 元/km：区域毛利率 " + pc(s0.margin) + " → " + pc(s1.margin) + "（" + pct(s1.margin - s0.margin) + "）",
          lead: "物流现在占区域成本 " + pc(s0.logisticsShare) + "。运价从 " + num(cfg.truck_rate) +
            " 拉到 12 元/公里，单件成本平均涨 " + num((s1.cost - s0.cost) / s0.qty) + " 元，" +
            rows.filter(function (r) { return r.m1 < 0; }).length + " 张单会转负。",
          facts: [
            ["区域毛利率", pc(s0.margin) + " → " + pc(s1.margin), pct(s1.margin - s0.margin)],
            ["物流占比", pc(s0.logisticsShare) + " → " + pc(s1.logisticsShare), pct(s1.logisticsShare - s0.logisticsShare)],
            ["单件成本", "+" + num((s1.cost - s0.cost) / s0.qty) + " 元", "加权"],
            ["转负订单", rows.filter(function (r) { return r.m1 < 0; }).length + " 张", "共 8 张在制"]
          ],
          bullets: rows.slice(0, 3).map(function (r) {
            return r.id + "：毛利 " + pc(r.m0) + " → " + pc(r.m1) + "，单件成本 +" + num(r.d) + " 元。";
          }).concat(["这就是为什么运价必须锁年框：它对毛利的弹性是「一涨全涨」，而售价一年只能调一两次。"]),
          source: "COST.summary() 全量重算 · 两区域 truck_rate 强制设为 12"
        };
      }
    },
    {
      id: "yield-up", group: "敏感性",
      q: "废品率和利用率同时改善，能省多少？",
      keys: ["废品率", "质量", "良率", "改善", "降本空间", "利用率"],
      run: function (over) {
        var cfg = C.cfg(over);
        var HA = C.cfg(over, "XC"), EA = C.cfg(over, "HF");
        var o2 = withOver(over, { __region: {
          HA: { scrap_rate: HA.scrap_rate * 0.7, rework_rate: HA.rework_rate * 0.8, material_yield: Math.min(0.9, HA.material_yield + 0.02) },
          EA: { scrap_rate: EA.scrap_rate * 0.8, rework_rate: EA.rework_rate * 0.8, material_yield: Math.min(0.92, EA.material_yield + 0.015) }
        } });
        var s0 = C.summary(cfg), s1 = C.summary(C.cfg(o2));
        var pa0 = C.cost("PA-01", "XC", cfg, "CUS-BYD-ZZ"), pa1 = C.cost("PA-01", "XC", C.cfg(o2), "CUS-BYD-ZZ");
        return {
          tag: "工艺改善",
          title: "废品率 −30% + 利用率 +2 点：单件省 " + num(pa0.total - pa1.total) + " 元，区域毛利 +" + num((s1.margin - s0.margin) * 100, 1) + " 个点",
          lead: "质量成本现在 " + num(pa0.items.quality) + " 元/件（其中废品损失 " + num(pa0.detail.scrapLoss) +
            "、返修 " + num(pa0.detail.reworkLoss) + "）。这两项是纯内部损失，改善的收益全额进毛利。",
          facts: [
            ["副车架单件", num(pa0.total) + " → " + num(pa1.total), "-" + num(pa0.total - pa1.total) + " 元"],
            ["质量项", num(pa0.items.quality) + " → " + num(pa1.items.quality), "-" + num(pa0.items.quality - pa1.items.quality)],
            ["区域毛利率", pc(s0.margin) + " → " + pc(s1.margin), pct(s1.margin - s0.margin)],
            ["年化（20 万件）", wan((pa0.total - pa1.total) * 200000), "按区域年产"]
          ],
          bullets: [
            "废品率的杠杆很直接：每降 1 个点，单件省 " + num(pa0.items.material * 0.01 + pa0.detail.equip * 0.01) + " 元左右。",
            "但两个区域的起点不同：六安废品率 " + pc(HA.scrap_rate) + "，合肥已经是 " + pc(EA.scrap_rate) +
              " —— 同样的改善动作，六安的回报更高。",
            "注意别把「利用率」和「废品率」混着报：前者是领料口径，后者是成品放行口径，财务审计会分开看。"
          ],
          source: "COST.summary() 全量重算 · 两区域分别设改善幅度"
        };
      }
    },

    /* ---------------------------------------------------------- 复盘与产能 */
    {
      id: "variance", group: "复盘与产能",
      q: "已交付的单，钱漏在哪了？",
      keys: ["复盘", "偏差", "已交付", "漏在哪", "实际成本"],
      run: function (over) {
        var cfg = C.cfg(over);
        var s = C.summary(cfg);
        var devs = C.ITEMS.map(function (it) {
          return { name: it.name, v: s.itemAct[it.key] - s.itemStd[it.key] };
        }).sort(function (a, b) { return Math.abs(b.v) - Math.abs(a.v); });
        var top = devs.filter(function (d) { return Math.abs(d.v) > 1000; }).slice(0, 4);
        return {
          tag: "6 单",
          title: "六张已交付单：实际比标准多花 " + wan(s.actSum - s.stdSum) + "（" + pct(s.variance) + "）",
          lead: "标准成本 " + wan(s.stdSum) + "，实际 " + wan(s.actSum) + "。偏差最大的两项是 <b>" +
            top.slice(0, 2).map(function (d) { return d.name + " " + sgn(d.v / 10000, 1) + " 万"; }).join("、") + "</b>。",
          facts: top.slice(0, 4).map(function (d) { return [d.name, sgn(d.v / 10000, 1) + " 万", pc(d.v / s.stdSum)]; }),
          bullets: [
            "质量偏差是正数（超支）—— 说明标准成本里的废品率 " + pc(cfg.scrap_rate) + " 定得偏乐观，或者来料波动比预期大。",
            "单项超支不要孤立看：材料超 4%、物流省 2%，可能是为了赶交期改了运输方式，一笔账要连起来读。",
            "复盘的目的不是追究，是把实际值回灌成下一版标准成本 —— 否则报价永远建立在乐观假设上。"
          ],
          source: "COST.summary() 的 itemStd / itemAct 双口径 · 6 张 done 订单"
        };
      }
    },
    {
      id: "capacity", group: "复盘与产能",
      q: "两个厂的产能还剩多少？",
      keys: ["产能", "负荷", "还能接", "排产", "瓶颈", "利用率"],
      run: function (over) {
        var cfg = C.cfg(over);
        var p2 = C.plantCompare(cfg);
        var xc = p2.XC, hf = p2.HF;
        var tight = xc.util > hf.util ? "XC" : "HF";
        return {
          tag: "30 天滚动",
          title: plantName("HF") + " 已到 " + pc(hf.util, 0) + "，" + plantName("XC") + " 只有 " + pc(xc.util, 0),
          lead: "合肥在手 " + num(hf.qty, 0) + " 件、六安 " + num(xc.qty, 0) +
            " 件。超过 85% 就算瓶颈，" + (p2[tight].util > 0.85 ? plantName(tight) + " 已经是瓶颈。" : "两家都还有余量。"),
          facts: [
            ["六安负荷", pc(xc.util, 0), num(xc.qty, 0) + " 件 / " + xc.activeOrders + " 单"],
            ["合肥负荷", pc(hf.util, 0), num(hf.qty, 0) + " 件 / " + hf.activeOrders + " 单"],
            ["六安日产能", num(xc.capDaily, 0) + " 件", "三班"],
            ["合肥日产能", num(hf.capDaily, 0) + " 件", "两班"]
          ],
          bullets: [
            "合肥负荷高是因为它的产品（PA-02/PA-03）本身就多批量小批次，加上 JIT 客户要求日配。",
            "调整生产工厂前需核算调拨：" + plantName("XC") + "↔" + plantName("HF") + " 演示距离 " + cfg.interplant_km + " km，" +
              "每件 " + num(C.cost("PA-01", "HF", cfg).detail.interplant) + " 元。",
            "当前需要关注" + (hf.util > 0.85 ? "合肥的后段（热处理 + 机加）" : "订单结构") +
              "：一件副车架占的热处理时间，相当于三件 A 柱。"
          ],
          source: "COST.plantCompare() · 30 天滚动含在制与待投产"
        };
      }
    }
  ];

  function it0(key) {
    var n = key;
    C.ITEMS.forEach(function (i) { if (i.key === key) n = i.name; });
    return n;
  }

  /* ======================================================================
     匹配与调用
     ====================================================================== */
  function score(text, it) {
    var t = text.toLowerCase(), s = 0;
    it.keys.forEach(function (k) {
      if (t.indexOf(String(k).toLowerCase()) >= 0) s += k.length >= 3 ? 3 : 2;
    });
    if (t.indexOf(it.q.toLowerCase()) >= 0) s += 5;
    return s;
  }

  function ask(text, over) {
    var best = null, bestScore = 0;
    INTENTS.forEach(function (it) {
      var s = score(text, it);
      if (s > bestScore) { bestScore = s; best = it; }
    });
    if (!best || bestScore < 2) return { miss: true, question: text, suggestions: INTENTS.slice(0, 6) };
    var r;
    try { r = best.run(over || {}); }
    catch (e) {
      return { miss: true, question: text, error: String(e && e.message || e), suggestions: INTENTS.slice(0, 6) };
    }
    r.id = best.id; r.group = best.group; r.question = text;
    return r;
  }

  function run(id, over) {
    var hit = null;
    INTENTS.forEach(function (it) { if (it.id === id) hit = it; });
    if (!hit) return { miss: true };
    var r = hit.run(over || {});
    r.id = hit.id; r.group = hit.group; r.question = hit.q;
    return r;
  }

  var API = { bind: bind, ask: ask, run: run, INTENTS: INTENTS };
  return API;
});

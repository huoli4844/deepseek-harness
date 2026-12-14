/** 智能推演纯投影：把设备、物料等异常按「信号 → 本体 → 智能体与技能 → 候选方案」展开；只读快照，不写回生产。 */
(function () {
  'use strict';

  /** 事件对象前缀到业务分组；未知前缀保留原始编号。 */
  function groupOf(object) {
    var id = String(object || '');
    if (id.indexOf('EQ-') === 0) return 'device';
    if (id.indexOf('MAT-') === 0) return 'material';
    if (id.indexOf('ORD-') === 0) return 'order';
    if (id.indexOf('WO-') === 0) return 'workorder';
    return 'other';
  }

  /** 分组到默认本体类；具体规则类优先。 */
  var DEFAULT_CLASS = { device: 'Equipment', material: 'Material', order: 'Order', workorder: 'WorkOrder', other: 'Scheduling' };

  /** 分组到智能体编组（演示用固定编组，不代表平台真实路由）。 */
  function agentsFor(group, ruleKind) {
    var list;
    if (group === 'device') list = [['设备智能体', '停机影响面与恢复条件'], ['排产智能体', '改派与重排窗口']];
    else if (group === 'material') list = [['仓储智能体', '账实差与齐套'], ['采购智能体', '补货与到料'], ['排产智能体', '等料工单释放']];
    else if (group === 'order') list = [['交付智能体', '交期与优先级'], ['排产智能体', '插单与拆分工单']];
    else if (group === 'workorder') list = [['工艺智能体', '版本与工序'], ['质量智能体', '校核与放行']];
    else list = [['调度智能体', '事件归并与分发']];
    if (ruleKind === '校核' && !list.some(function (item) { return item[0] === '质量智能体'; })) list.push(['质量智能体', '规则校核']);
    return list.map(function (item) { return { name: item[0], role: item[1] }; });
  }

  /** 分组到技能清单；技能与规则、动作一一对应，便于逐条核对。 */
  function skillsFor(group, rule) {
    var names = {
      device: ['停机影响面评估', '设备改派', '重排方案生成'],
      material: ['齐套预检', '补料到料核对', '等料阻塞解除'],
      order: ['插单影响评估', '拆分工单', '优先级排序'],
      workorder: ['报工偏差追溯', '工艺版本一致性校核'],
      other: ['事件归并'],
    }[group] || ['事件归并'];
    return names.map(function (name) {
      return { name: name, basis: rule ? '规则 ' + rule.id + '：' + rule.desc : '事件来源：' + group };
    });
  }

  /** 按分组列出候选方案的前置条件；条件来自规则与快照缺口，不推断已批准。 */
  function conditionsFor(group, rule) {
    var base = {
      device: ['需要 MES 回传恢复时间后才能锁定排程窗口', '改派目标设备须具备对应工艺资质（规则 P-EQUIPMENT）', '受影响工单的冻结范围需计划人工确认（规则 S-FREEZE）'],
      material: ['需 WMS 盘点校准账实差后再排料', '补货到料时间以收货记录为准', '齐套预检通过后才可释放等料工单（规则 S-KIT-MATCH）'],
      order: ['插单需计划确认优先级覆盖范围（规则 S-PRIORITY）', '已开工工序不参与重排（规则 S-FREEZE）'],
      workorder: ['改绑需版本审批号与生效区间一致（规则 P-REVISION）', '校核结论不能替代质量放行记录'],
      other: ['需人工确认事件归类'],
    }[group] || [];
    return rule ? base.concat(['本轮引用规则 ' + rule.id + '（' + rule.kind + '）：' + rule.desc]) : base;
  }

  /** 领域条目按域名归并；兼容单域与多域两种响应。 */
  function domainsOf(snapshot) {
    var domains = {};
    var items = snapshot && snapshot.items;
    if (Array.isArray(items)) items.forEach(function (item) { if (item && item.domain) domains[item.domain] = item.payload || {}; });
    var extra = snapshot && snapshot.domains;
    if (extra && typeof extra === 'object') Object.keys(extra).forEach(function (key) { if (!domains[key]) domains[key] = extra[key] || {}; });
    return domains;
  }

  /** 读取数组字段；缺失按未知处理，不补零。 */
  function list(value) { return Array.isArray(value) ? value : []; }

  /** 文本合并后判断包含，用于关联知识候选。 */
  function blob(values) { return values.filter(Boolean).map(String).join(' '); }

  /** 物料名称里的「ORD-006 / 025 批次」不写全订单号，按数字段补匹配。 */
  function matchOrders(text, orders) {
    var hits = [];
    orders.forEach(function (order) {
      var id = order.order_id || '';
      if (!id) return;
      var at = text.indexOf(id);
      if (at < 0) {
        var digits = id.replace(/^ORD-/u, '');
        var found = digits !== id ? new RegExp('(?:^|[^0-9])0*' + digits + '(?![0-9])', 'u').exec(text) : null;
        if (found) at = found.index + (found[0].length - digits.length);
      }
      if (at >= 0) hits.push({ order: order, at: at });
    });
    return hits.sort(function (a, b) { return a.at - b.at; }).map(function (hit) { return hit.order; });
  }

  /** 把类级关系转成可读三元组，并只保留与本类相邻的关系。 */
  function relationsOf(cls, links, classLabel) {
    var seen = {}, rows = [];
    list(links).forEach(function (link) {
      if (!link || (link.from !== cls && link.to !== cls)) return;
      var key = link.from + '>' + link.to + '>' + link.label;
      if (seen[key]) return;
      seen[key] = true;
      rows.push({ from: classLabel(link.from), to: classLabel(link.to), label: link.label, raw: link.from + '—' + link.label + '→' + link.to });
    });
    return rows.slice(0, 6);
  }

  /** 实例明细行；缺记录时明确未知。 */
  function instanceRows(group, object, context) {
    var rows = [];
    if (group === 'device') {
      var eq = context.equipment.find(function (item) { return item.equipment_id === object; });
      if (!eq) return [{ label: '设备记录', value: '场景快照未包含该设备，无法展开' }];
      rows.push({ label: '设备', value: ey(eq.equipment_id) + ' · ' + ey(eq.type_label) });
      rows.push({ label: '状态', value: ey(eq.status) + (eq.status_code ? '（' + ey(eq.status_code) + '）' : '') });
      rows.push({ label: '产线', value: ey(eq.home_line) + (eq.stage ? ' · ' + ey(eq.stage) : '') });
      rows.push({ label: '当前任务', value: eq.current_task ? ey(eq.current_task) : '未回传' });
    } else if (group === 'material') {
      var mat = context.materials.find(function (item) { return item.material_id === object; });
      if (!mat) return [{ label: '物料记录', value: '场景快照未包含该物料，无法展开' }];
      rows.push({ label: '物料', value: ey(mat.material_id) + ' · ' + ey(mat.name) });
      rows.push({ label: '账实差', value: typeof mat.variance === 'number' ? (mat.variance > 0 ? '+' : '') + mat.variance + ' 件' : '未知' });
      rows.push({ label: '账面 / 实盘', value: (typeof mat.book_qty === 'number' ? mat.book_qty : '未知') + ' / ' + (typeof mat.on_hand === 'number' ? mat.on_hand : '未知') + ' 件' });
      rows.push({ label: '库位 / 状态', value: ey(mat.bin_id) + ' · ' + ey(mat.state) });
    } else if (group === 'order') {
      var order = context.orders.find(function (item) { return item.order_id === object; });
      if (!order) return [{ label: '订单记录', value: '场景快照未包含该订单，无法展开' }];
      rows.push({ label: '订单', value: ey(order.order_id) + ' · ' + ey(order.product_name) });
      rows.push({ label: '数量', value: typeof order.qty === 'number' ? order.qty + ' 件' : '未知' });
      rows.push({ label: '交期', value: typeof order.due_minute === 'number' ? '第 ' + order.due_minute + ' 分钟' : '未知' });
      rows.push({ label: '状态 / 优先级', value: ey(order.status) + ' · ' + ey(order.priority) });
    } else if (group === 'workorder') {
      var wo = context.workOrders.find(function (item) { return item.wo_id === object; });
      if (!wo) return [{ label: '工单记录', value: '场景快照未包含该工单，无法展开' }];
      rows.push({ label: '工单', value: ey(wo.wo_id) + ' · 订单 ' + ey(wo.order_id) });
      rows.push({ label: '状态', value: ey(wo.status_label || wo.status) });
      rows.push({ label: '设备 / 产线', value: ey(wo.equipment_id) + ' · ' + ey(wo.lane) });
      rows.push({ label: '计划窗口', value: (typeof wo.plan_start_minute === 'number' ? wo.plan_start_minute : '未知') + '–' + (typeof wo.plan_end_minute === 'number' ? wo.plan_end_minute : '未知') + ' 分钟' });
    }
    return rows;
  }

  /** 影响面：从快照事实推算，缺失字段保留未知。 */
  function impactOf(group, object, ev, context) {
    var rows = [], risks = [], links = [];
    if (group === 'device') {
      var eq = context.equipment.find(function (item) { return item.equipment_id === object; });
      var line = context.scheduleLines.find(function (item) { return eq && item.line_id === eq.home_line; });
      var minutes = String(ev.summary || '').match(/(\d+)\s*分钟/gu) || [];
      var last = minutes.length ? /(\d+)/u.exec(minutes[minutes.length - 1]) : null;
      rows.push({ label: '停机时长', value: last ? last[1] + ' 分钟（事件描述）' : '未知，待 MES 回执' });
      rows.push({ label: '停机窗口', value: line && line.note ? line.note : '未知，快照未记录窗口' });
      rows.push({ label: '产线负荷', value: line && typeof line.load_pct === 'number' ? line.load_pct + '% · ' + line.work_orders + ' 张工单 / ' + line.equipment_count + ' 台设备' : '未知' });
      if (line && typeof line.load_pct === 'number' && line.load_pct >= 80) risks.push('产线负荷 ' + line.load_pct + '%，停机会直接挤压已排窗口');
      var affected = context.workOrders.filter(function (item) {
        if (!eq) return false;
        return item.equipment_id === object || (item.lane === eq.home_line && item.status !== 'completed');
      });
      rows.push({ label: '受影响工单', value: affected.length ? affected.length + ' 张（' + affected.slice(0, 4).map(function (item) { return item.wo_id; }).join('、') + (affected.length > 4 ? ' 等' : '') + '）' : '快照中未识别到在制工单' });
      if (affected.length) risks.push('受影响工单 ' + affected.length + ' 张，冻结与改派范围需确认');
      var eqFreeze = affected.filter(function (item) { return item.frozen_in_plan_a; });
      if (eqFreeze.length) risks.push('其中 ' + eqFreeze.length + ' 张已在方案 A 中冻结');
      links = affected.map(function (item) { return item.wo_id; });
    } else if (group === 'material') {
      var mat = context.materials.find(function (item) { return item.material_id === object; });
      rows.push({ label: '账实差', value: mat && typeof mat.variance === 'number' ? mat.variance + ' 件' : '未知' });
      rows.push({ label: '库位', value: mat ? ey(mat.bin_id) : '未知' });
      var text = blob([mat && mat.name, mat && mat.note]);
      var orders = matchOrders(text, context.orders);
      rows.push({ label: '关联订单', value: orders.length ? orders.map(function (item) { return item.order_id; }).join('、') : '快照未回传订单归属' });
      var relatedWos = context.workOrders.filter(function (item) { return orders.some(function (order) { return order.order_id === item.order_id; }); });
      rows.push({ label: '关联工单', value: relatedWos.length ? relatedWos.length + ' 张（' + relatedWos.slice(0, 4).map(function (item) { return item.wo_id; }).join('、') + '）' : '未知' });
      if (mat && typeof mat.variance === 'number' && mat.variance < 0) risks.push('齐套缺口 ' + Math.abs(mat.variance) + ' 件，等料工单存在停线风险');
      var pending = relatedWos.filter(function (item) { return item.status !== 'completed'; });
      if (pending.length) risks.push(pending.length + ' 张关联工单未完工');
      links = relatedWos.map(function (item) { return item.wo_id; }).concat(orders.map(function (item) { return item.order_id; }));
    } else if (group === 'order') {
      var target = context.orders.find(function (item) { return item.order_id === object; });
      rows.push({ label: '交期 / 偏差', value: target ? (typeof target.due_minute === 'number' ? '第 ' + target.due_minute + ' 分钟' : '未知') + (typeof target.deviation_minute === 'number' ? ' · 偏差 ' + target.deviation_minute + ' 分钟' : '') : '未知' });
      var ownWos = context.workOrders.filter(function (item) { return item.order_id === object; });
      rows.push({ label: '拆分工单', value: ownWos.length ? ownWos.length + ' 张（' + ownWos.map(function (item) { return item.wo_id; }).join('、') + '）' : '未知' });
      var open = ownWos.filter(function (item) { return item.status !== 'completed'; });
      rows.push({ label: '未完工', value: open.length + ' 张' });
      if (open.length) risks.push('插单将挤占 ' + open.length + ' 张未完工工单的窗口');
      links = ownWos.map(function (item) { return item.wo_id; }).concat([object]);
    } else if (group === 'workorder') {
      var wo = context.workOrders.find(function (item) { return item.wo_id === object; });
      if (wo) {
        var late = typeof wo.plan_end_minute === 'number' ? '计划 ' + wo.plan_start_minute + '–' + wo.plan_end_minute + ' 分钟' : '计划窗口未知';
        rows.push({ label: '计划窗口', value: late });
        rows.push({ label: '设备 / 产线', value: ey(wo.equipment_id) + ' · ' + ey(wo.lane) });
        rows.push({ label: '绑定版本', value: ey(wo.bound_process_version) });
      } else {
        rows.push({ label: '工单', value: '快照未包含该工单' });
      }
      risks.push('报工偏差以 MES 报工为准，排程侧不推定');
      links = [object];
    }
    var review = context.metrics && context.metrics.review;
    if (review) {
      rows.push({ label: '复盘口径', value: 'OEE ' + ey(review.oee_pct) + '% · 停机 ' + ey(review.downtime_min) + ' 分钟 · 延误工单 ' + ey(review.delayed_wo) + ' 张' });
    }
    return { rows: rows, risks: risks, links: links };
  }

  /** 关联动作回执与知识候选；只展示快照里已有的记录。 */
  function evidenceOf(ev, rule, object, context, links) {
    var actions = context.actions.filter(function (item) {
      return (rule && item.rule === rule.id) || (item.object && String(item.object).indexOf(object) >= 0);
    }).map(function (item) {
      return { at: item.at, node: item.node, rule: item.rule, action: item.action, object: item.object, result: item.result };
    });
    var orders = context.orders.filter(function (item) { return item.order_id === object; }).map(function (item) { return item.order_id; });
    var text = blob([object, ev.summary].concat(orders).concat(links || []));
    var knowledge = (context.improvements || []).filter(function (item) {
      return text.indexOf(item.source || '') >= 0 || text.indexOf(item.id || '') >= 0 || (item.basis && text.indexOf(item.basis) >= 0)
        || blob([item.title, item.basis]).split(' ').some(function (word) { return word.length > 3 && text.indexOf(word) >= 0; });
    }).map(function (item) {
      return { id: item.id, title: item.title, basis: item.basis, source: item.source, status: item.status };
    });
    return { actions: actions, knowledge: knowledge };
  }

  /** 汇总候选方案：动作回执 + 知识候选 + 条件/风险/缺口，标注只读与模拟。 */
  function planOf(ev, rule, group, impact, evidence) {
    var steps = evidence.actions.map(function (item) {
      return (item.at ? item.at + ' ' : '') + item.node + ' ' + item.action + (item.object ? '（' + item.object + '，' + item.result + '）' : '');
    }).concat(evidence.knowledge.map(function (item) {
      return '知识候选 ' + item.id + '：' + item.title + '（' + item.status + '）';
    }));
    var derived = false;
    if (!steps.length) {
      derived = true;
      steps = [rule
        ? '按规则 ' + rule.id + '（' + rule.kind + '）重新校核该对象的约束与受影响窗口，形成候选处理清单'
        : '按事件对象归并影响面，形成候选处理清单'];
    }
    var title = evidence.knowledge.length ? evidence.knowledge[0].title
      : evidence.actions.length ? evidence.actions[0].action
        : '按规则 ' + (rule ? rule.id : (ev.rule || '—')) + ' 生成候选方案';
    var gaps = ['方案为只读候选，需计划人工确认后才可执行；当前无写回接口', '停机恢复与到料时间来自快照，不是实时回执'];
    if (group === 'device') gaps.push('改派目标设备的资质需按 P-EQUIPMENT 复核');
    if (group === 'material') gaps.push('账实差需 WMS 盘点校准后才能排料');
    gaps.push('成本未核算：缺少成本实绩凭证，不参与本页判断');
    return {
      title: title, steps: steps, derived: derived, conditions: conditionsFor(group, rule),
      risks: impact.risks, gaps: gaps, readOnly: true,
    };
  }

  /** 单条事件展开为四段链路；字段缺失时保留未知说明。 */
  function caseOf(ev, context) {
    var object = ev.object;
    var group = groupOf(object);
    var rule = context.rules[ev.rule] || null;
    var cls = (rule && rule.cls) || DEFAULT_CLASS[group];
    var clsRecord = context.classes[cls] || null;
    var impact = impactOf(group, object, ev, context);
    var evidence = evidenceOf(ev, rule, object, context, impact.links);
    var plan = planOf(ev, rule, group, impact, evidence);
    var item = {
      id: ev.event_id, at: ev.at, type: ev.type, severity: ev.severity, group: group,
      object: object, summary: ev.summary, source: ev.source, ruleId: ev.rule,
      rule: rule ? { id: rule.id, cls: rule.cls, kind: rule.kind, desc: rule.desc, expr: rule.expr || '', note: rule.note || '' } : null,
      ontology: {
        cls: cls,
        label: clsRecord ? clsRecord.label : cls,
        kind: clsRecord ? clsRecord.kind_label : '未知',
        instances: clsRecord && typeof clsRecord.instance_count === 'number' ? clsRecord.instance_count : null,
        attributes: clsRecord && Array.isArray(clsRecord.attributes) ? clsRecord.attributes : [],
        relations: relationsOf(cls, context.links, context.classLabel),
      },
      instance: instanceRows(group, object, context),
      impact: impact.rows,
      agents: agentsFor(group, rule && rule.kind),
      skills: skillsFor(group, rule),
      plan: plan,
      evidence: evidence,
    };
    return item;
  }

  /** 转义展示文本；缺值统一为「未知」。 */
  function ey(value) {
    if (value === null || value === undefined || value === '') return '未知';
    return String(value);
  }

  /** 构建整个推演视图；快照缺失时返回空案例并保留提示。 */
  window.HangyuAnalysisModel = {
    build: function (snapshot) {
      var domains = domainsOf(snapshot);
      var ontology = domains.ontology || {};
      var classes = {}, classLabel = function (name) {
        return classes[name] ? classes[name].label : (name || '未知');
      };
      list(ontology.records).forEach(function (item) { if (item && item.class) classes[item.class] = item; });
      var rules = {};
      list((domains.rules || {}).records).forEach(function (item) { if (item && item.id) rules[item.id] = item; });
      var context = {
        classes: classes, classLabel: classLabel, rules: rules,
        version: snapshot && typeof snapshot.dataset_version === 'number' ? snapshot.dataset_version : null,
        links: list(ontology.links),
        events: list((domains.events || {}).records),
        actions: list((domains.actions || {}).records),
        improvements: list((domains.metrics || {}).improvements),
        equipment: list((domains.equipment || {}).records),
        materials: list((domains.materials || {}).records),
        orders: list((domains.orders || {}).records),
        workOrders: list((domains['work-orders'] || {}).records),
        scheduleLines: list((domains.schedule || {}).lines),
        metrics: domains.metrics || {},
      };
      var cases = context.events.map(function (ev) { return caseOf(ev, context); });
      var review = (context.metrics.review || {});
      var summary = ontology.summary || {};
      return {
        meta: {
          dataset: snapshot && snapshot.dataset_code ? snapshot.dataset_code : '未知数据集',
          version: snapshot && typeof snapshot.dataset_version === 'number' ? snapshot.dataset_version : null,
          asOf: snapshot && snapshot.as_of_at ? snapshot.as_of_at : '',
          dataKind: snapshot && snapshot.data_kind ? snapshot.data_kind : '',
        },
        counts: {
          cases: cases.length,
          classes: list(ontology.records).length,
          links: list(ontology.links).length,
          rules: list((domains.rules || {}).records).length,
          actions: context.actions.length,
          knowledge: context.improvements.length,
        },
        ontology: {
          summary: summary,
          classLabel: classLabel,
          classCount: summary.class_total || null,
          linkTotal: summary.link_total || null,
          linkUnique: summary.link_unique || null,
          breakdown: summary.class_breakdown || null,
          linkBreakdown: summary.link_breakdown || null,
          instanceCore: summary.instance_core_total || null,
        },
        metrics: review,
        cases: cases,
        defaultCaseId: (cases.filter(function (item) { return item.group === 'device' || item.group === 'material'; })[0] || cases[0] || {}).id || '',
      };
    },
  };
})();

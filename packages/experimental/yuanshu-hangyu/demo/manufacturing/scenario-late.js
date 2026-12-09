/** 将制造场景后四页的数据投影到原型位置，保留导航和抽屉交互。 */
(function () {
  'use strict';

  const state = { ontology: null, metrics: null, knowledge: null, rules: null, orders: null,
    currentClass: 'Equipment', currentCategory: 'ProcessWindow', expandedOrders: false };

  function trusted(event) {
    try { return event.source === window.parent && event.origin === new URL(document.referrer).origin; }
    catch { return false; }
  }

  function at(selector) { return document.querySelector(selector); }
  function all(selector) { return [...document.querySelectorAll(selector)]; }
  function set(selector, value) {
    const target = at(selector);
    if (target && value !== undefined && value !== null) target.textContent = String(value);
  }
  function item(tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined && value !== null) element.textContent = String(value);
    return element;
  }
  function cell(row, value, className) { row.append(item('td', className, value ?? '—')); }
  function badge(page, version) {
    set(`#${page} [data-hangyu-source]`, `模拟场景快照 · 版本 ${version}`);
  }
  function safeRecords(scenario) { return Array.isArray(scenario?.payload?.records) ? scenario.payload.records : []; }

  function disableUnbackedActions() {
    for (const button of all('#p7 [data-adopt]')) {
      button.disabled = true;
      button.title = '暂无改进建议采纳写入接口；仅可查看模拟快照';
      button.textContent = '待接入';
      button.removeAttribute('data-adopt');
      button.removeAttribute('data-toast');
    }
    const exportButton = all('#p7 button').find(button => button.textContent?.includes('导出报告'));
    if (exportButton) {
      exportButton.disabled = true;
      exportButton.title = '暂无复盘报告生成与下载接口';
      exportButton.removeAttribute('data-toast');
    }
    const review = all('#p9 button').find(button => button.textContent?.trim() === '提交评审');
    if (review) {
      review.disabled = true;
      review.title = '暂无规则评审提交接口；不能将模拟快照提交审批';
      review.textContent = '评审接口待接入';
      review.removeAttribute('data-toast');
    }
  }

  function renderOntologySummary(scenario) {
    state.ontology = scenario;
    const summary = scenario.payload.summary || {};
    const values = [summary.class_total, summary.instance_core_total, summary.link_total];
    all('#p6 .grid .big-num .num').forEach((target, index) => {
      if (Number.isFinite(values[index])) target.textContent = String(values[index]);
    });
    const cards = all('#p6 .grid .card-bd > p');
    for (const [index, breakdown] of [summary.class_breakdown, summary.instance_core_breakdown,
      summary.link_breakdown].entries()) {
      if (cards[index] && breakdown && typeof breakdown === 'object') {
        cards[index].textContent = Object.entries(breakdown).map(([key, value]) => `${key} ${value}`).join(' · ');
      }
    }
    for (const record of safeRecords(scenario)) {
      const node = all('#onto-tree [data-cls]').find(target => target.dataset.cls === record.class);
      if (node) {
        const count = node.querySelector('.ti-c');
        if (count) count.textContent = String(record.instance_count ?? '—');
      }
    }
    set('#p6 .pg-sub', `当前模拟数据集包含 ${safeRecords(scenario).length} 个已展开类、${scenario.payload.links?.length ?? '—'} 条类级关系；统计总量按场景快照口径。`);
    renderOntologyClass(state.currentClass);
    badge('p6', scenario.dataset_version);
  }

  function renderOntologyClass(code) {
    const scenario = state.ontology;
    const classes = new Map(safeRecords(scenario).map(record => [record.class, record]));
    const record = classes.get(code);
    if (!record) return;
    state.currentClass = code;
    const links = (scenario.payload.links || []).filter(link => link.from === code || link.to === code);
    set('#cls-title', `类详情 · ${record.label}`);
    set('#cls-tag', record.class);
    set('#onto-title', `本体图 · 以${record.label}为中心`);
    set('#onto-links-title', `链接明细 · ${record.label}`);
    const body = at('#cls-body');
    if (body) {
      body.replaceChildren();
      const heading = item('p', 'body', `${record.kind_label || '类'} · ${record.instance_count ?? '—'} 个场景实例`);
      body.append(heading);
      const details = item('dl', 'kv');
      for (const attribute of record.attributes || []) {
        details.append(item('dt', '', attribute.name), item('dd', '', attribute.value));
      }
      body.append(details);
      const rules = item('p', 'xs muted', `关联规则：${(record.rules || []).join('、') || '—'}`);
      body.append(rules);
    }
    const rows = at('#onto-links');
    if (rows) {
      rows.replaceChildren();
      for (const link of links) {
        const row = item('tr');
        row.dataset.cls = link.from === code ? link.to : link.from;
        cell(row, classes.get(link.from)?.label || link.from);
        cell(row, link.label);
        cell(row, classes.get(link.to)?.label || link.to);
        rows.append(row);
      }
    }
    set('#onto-note', `图形采用原型布局；下方 ${links.length} 条类级关系和左侧属性读取自模拟场景快照。`);
    all('#onto-tree [data-cls]').forEach(node => node.classList.toggle('is-on', node.dataset.cls === code));
  }

  function renderDeliveryTable() {
    const scenario = state.metrics;
    const delivery = scenario?.payload?.order_delivery;
    if (!Array.isArray(delivery)) return;
    const orders = new Map((state.orders?.payload?.records || []).map(order => [order.order_id, order]));
    const table = all('#p7 .card').find(card => card.querySelector('.card-title')?.textContent?.includes('单明细'))?.querySelector('table');
    const target = table?.querySelector('tbody');
    if (!target) return;
    target.replaceChildren();
    const sorted = [...delivery].sort((a, b) => (a.due_minute ?? Infinity) - (b.due_minute ?? Infinity));
    for (const entry of (state.expandedOrders ? sorted : sorted.slice(0, 6))) {
      const order = orders.get(entry.order_id);
      const row = item('tr', entry.status === '未达成' ? 'is-risk' : '');
      cell(row, entry.order_id, 'td-strong mono');
      cell(row, order ? `${order.product_id} ${order.product_name}` : '—');
      cell(row, `${entry.qty} 件`, 'num-cell');
      cell(row, entry.due_minute, 'num-cell num');
      cell(row, entry.actual_finish_minute, 'num-cell num');
      cell(row, Number.isFinite(entry.deviation_minute)
        ? `${entry.deviation_minute > 0 ? '+' : ''}${entry.deviation_minute} min` : '—', 'num-cell');
      cell(row, entry.status);
      target.append(row);
    }
    const title = table?.closest('.card')?.querySelector('.card-title');
    if (title) title.textContent = `${delivery.length} 单明细`;
    const subtitle = table?.closest('.card')?.querySelector('.card-sub');
    if (subtitle) subtitle.textContent = `按交期排序 · 显示 ${target.children.length} 行`;
    const failed = delivery.filter(entry => entry.status !== '达成').length;
    const count = table?.closest('.card')?.querySelector('.card-hd .chip b');
    if (count) count.textContent = String(failed);
    const footer = table?.querySelector('tfoot tr');
    if (footer) {
      const cells = footer.querySelectorAll('td');
      if (cells[0]) cells[0].textContent = `合计 ${delivery.length} 单（显示 ${target.children.length} 单）`;
      if (cells[1]) cells[1].textContent = `合计 ${delivery.reduce((sum, entry) => sum + (entry.qty || 0), 0)} 件`;
      if (cells[4]) cells[4].textContent = `${delivery.length - failed} 达成 / ${failed} 未达成`;
      const button = footer.querySelector('button');
      if (button) {
        button.textContent = state.expandedOrders ? '收起' : '展开全部';
        button.dataset.toast = state.expandedOrders ? `已展示全部 ${delivery.length} 单` : '已收起到首屏';
      }
    }
  }

  function renderMetricsDetail(scenario) {
    state.metrics = scenario;
    const recommendations = scenario.payload.improvements;
    const card = all('#p7 .card').find(target => target.querySelector('.card-title')?.textContent === '工艺改进建议');
    if (card && Array.isArray(recommendations)) {
      const nodes = card.querySelectorAll('.list-item');
      recommendations.forEach((entry, index) => {
        if (!nodes[index]) return;
        const title = nodes[index].querySelector('.li-title');
        const description = nodes[index].querySelector('.li-desc');
        const button = nodes[index].querySelector('[data-adopt]');
        if (title) title.textContent = entry.title;
        if (description) description.textContent = `来源 ${entry.source} · 依据 ${entry.basis}`;
        if (button) button.dataset.adopt = entry.id;
      });
    }
    renderDeliveryTable();
    badge('p7', scenario.dataset_version);
  }

  function renderKnowledgeCategory(code) {
    const scenario = state.knowledge;
    if (!scenario) return;
    const category = (scenario.payload.categories || []).find(entry => entry.key === code);
    if (!category) return;
    state.currentCategory = code;
    const entries = safeRecords(scenario).filter(entry => entry.category === code)
      .sort((a, b) => (b.cited_count || 0) - (a.cited_count || 0));
    const body = at('#kb-rows');
    if (body) {
      body.replaceChildren();
      for (const entry of entries) {
        const row = item('tr', entry.status === '待复核' ? 'is-risk' : '');
        row.dataset.kb = entry.id;
        row.dataset.drawerOpen = '#dw-kb';
        cell(row, entry.id, 'td-strong mono'); cell(row, entry.title); cell(row, entry.kind);
        cell(row, entry.source); cell(row, entry.cited_count, 'num-cell num');
        cell(row, entry.last_cited); cell(row, entry.status);
        body.append(row);
      }
    }
    set('#kb-sub', `${category.label} · 按引用次数排序 · ${entries.length} 条`);
    set('#kb-count', `共 ${category.total} 条`);
    set('#kb-foot', `${category.desc} 本类引用 ${category.cites} 次，${category.hits} 次进入草案。目录级条目仅显示已落库的摘要。`);
    all('#cat-tree [data-cat]').forEach(node => node.classList.toggle('is-on', node.dataset.cat === code));
  }

  function renderKnowledgeDetail(code) {
    const entry = safeRecords(state.knowledge).find(record => record.id === code);
    if (!entry) return;
    const body = at('#kb-body');
    if (!body) return;
    body.replaceChildren();
    body.append(item('p', 'body', entry.summary || '暂无详情'));
    const details = item('dl', 'kv');
    for (const [label, value] of [['分类', entry.kind], ['来源', entry.source], ['版本', entry.version],
      ['状态', entry.status], ['引用次数', entry.cited_count], ['最近引用', entry.last_cited]]) {
      details.append(item('dt', '', label), item('dd', '', value ?? '—'));
    }
    body.append(details);
    if (entry.detail_level !== 'full') {
      body.append(item('p', 'xs muted', '该条目仅有目录摘要，参数和引用明细尚未入库。'));
    } else {
      const table = item('table', 'table table-compact table-tight');
      const head = item('thead'); const header = item('tr');
      for (const label of ['参数', '取值', '允许区间']) header.append(item('th', '', label));
      head.append(header); table.append(head);
      const rows = item('tbody');
      for (const parameter of entry.param_window || []) {
        const row = item('tr'); cell(row, parameter.param); cell(row, parameter.value); cell(row, parameter.range);
        rows.append(row);
      }
      table.append(rows); body.append(table);
      body.append(item('p', 'xs muted', `关联工单：${(entry.work_orders || []).join('、') || '—'}；规则：${(entry.rules || []).join('、') || '—'}`));
      if (entry.note) body.append(item('p', 'xs muted', entry.note));
    }
    set('#kb-title', `知识卡 · ${code}`);
  }

  function renderKnowledgeSummary(scenario) {
    state.knowledge = scenario;
    const totals = scenario.payload.totals || {};
    const values = [totals.total, totals.cited, scenario.payload.categories?.length
      ? Math.round((scenario.payload.categories.reduce((sum, entry) => sum + (entry.hits || 0), 0) / (totals.cited || 1)) * 100) : null,
      state.metrics?.payload?.pending_candidates];
    all('#p8 .grid .stat-value span:first-child').forEach((element, index) => {
      if (Number.isFinite(values[index])) element.textContent = String(values[index]);
    });
    for (const category of scenario.payload.categories || []) {
      const node = all('#cat-tree [data-cat]').find(element => element.dataset.cat === category.key);
      const count = node?.querySelector('.ti-c');
      if (count) count.textContent = String(category.total);
    }
    const candidates = state.metrics?.payload?.improvements;
    if (Array.isArray(candidates)) {
      for (const candidate of candidates) {
        const row = all('#p8 [data-cand]').find(node => node.dataset.cand === candidate.id);
        if (!row) continue;
        const title = row.querySelector('.li-title');
        const description = row.querySelector('.li-desc');
        const status = row.querySelector('[data-cand-status]');
        if (title) title.textContent = candidate.title;
        if (description) description.textContent = `来源 ${candidate.source} · 依据 ${candidate.basis}`;
        if (status) status.textContent = candidate.status;
      }
      const footer = all('#p8 .card').find(card => card.querySelector('.card-title')?.textContent?.includes('本轮沉淀'))?.querySelector('.card-ft');
      if (footer) footer.textContent = '候选知识来自模拟复盘快照；采纳与评审写入接口待接入。';
    }
    renderKnowledgeCategory(state.currentCategory);
    badge('p8', scenario.dataset_version);
  }

  function renderRuleDetail(code, drawer) {
    const entry = safeRecords(state.rules).find(record => record.id === code);
    const target = at(drawer ? '#rule-body' : '#rule-detail');
    if (!entry || !target) return;
    target.replaceChildren();
    target.append(item('p', 'body', `${entry.kind} · ${entry.desc}`));
    target.append(item('div', 'code-line', entry.expr));
    const details = item('dl', 'kv');
    for (const [label, value] of [['触发次数', entry.trig], ['最近触发', entry.last],
      ['结论', entry.result], ['输入', entry.input], ['输出', entry.output], ['本体类', entry.cls]]) {
      details.append(item('dt', '', label), item('dd', '', value ?? '—'));
    }
    target.append(details);
    if (entry.note) target.append(item('p', 'xs muted', entry.note));
    if (Array.isArray(entry.samples)) {
      const list = item('div', 'list');
      for (const sample of entry.samples) {
        const row = item('div', 'list-item');
        row.append(item('div', 'li-main', `${sample.at} · ${sample.object} · ${sample.basis}`),
          item('span', 'li-meta', sample.verdict));
        list.append(row);
      }
      target.append(list);
    }
    if (drawer) set('#rule-title', `规则详情 · ${code}`);
    else all('#p9 [data-rule]').forEach(node => node.classList.toggle('is-on', node.dataset.rule === code));
  }

  function renderRules(scenario) {
    state.rules = scenario;
    const records = safeRecords(scenario);
    const total = records.reduce((sum, record) => sum + (record.trig || 0), 0);
    const rejected = records.filter(record => record.result === '拦截').length;
    const values = [records.length, total, rejected];
    all('#p9 .grid .stat-value span:first-child').forEach((element, index) => {
      if (Number.isFinite(values[index])) element.textContent = String(values[index]);
    });
    const table = all('#p9 .card').find(card => card.querySelector('.card-title')?.textContent?.includes('规则全表'))?.querySelector('table');
    const target = table?.querySelector('tbody');
    if (target) {
      target.replaceChildren();
      for (const record of records) {
        const row = item('tr', record.result === '拦截' ? 'is-risk' : '');
        cell(row, record.id, 'td-strong mono'); cell(row, record.kind); cell(row, record.desc);
        cell(row, record.trig, 'num-cell num'); cell(row, record.last, 'mono'); cell(row, record.result);
        const action = item('td'); const button = item('button', 'evi', '看证据');
        button.dataset.ruleOpen = record.id; button.dataset.drawerOpen = '#dw-rule';
        action.append(button); row.append(action); target.append(row);
      }
      const footer = table.querySelector('tfoot tr');
      if (footer) {
        const cells = footer.querySelectorAll('td');
        if (cells[0]) cells[0].textContent = `${records.length} 条合计`;
        if (cells[1]) cells[1].textContent = String(total);
        if (cells[2]) cells[2].textContent = `最近触发结论：拦截 ${rejected} 条`;
      }
    }
    for (const record of records) {
      const node = all('#p9 [data-rule]').find(element => element.dataset.rule === record.id);
      if (!node) continue;
      const description = node.querySelector('.li-desc');
      const count = node.querySelector('.li-meta');
      if (description) description.textContent = record.desc;
      if (count) count.textContent = String(record.trig);
    }
    set('#p9 .pg-sub', `当前模拟批次登记 ${records.length} 条规则，其中 ${rejected} 条最近触发结论为拦截；规则详情来自数据库快照。`);
    renderRuleDetail('P-EQUIPMENT', false);
    badge('p9', scenario.dataset_version);
  }

  window.addEventListener('message', event => {
    if (!trusted(event) || event.data?.type !== 'hangyu-manufacturing-snapshot'
      || !Array.isArray(event.data.scenarios)) return;
    const scenes = new Map(event.data.scenarios.map(scenario => [scenario.domain, scenario]));
    state.orders = scenes.get('orders');
    for (const [domain, render] of [['ontology', renderOntologySummary], ['metrics', renderMetricsDetail],
      ['knowledge', renderKnowledgeSummary], ['rules', renderRules]]) {
      const scenario = scenes.get(domain);
      if (scenario?.data_kind === 'simulation' && scenario.payload) render(scenario);
    }
    disableUnbackedActions();
  });

  document.addEventListener('click', event => {
    if (!state.metrics && !state.ontology && !state.knowledge && !state.rules) return;
    const target = event.target;
    const expand = target.closest('#p7 table tfoot button');
    if (expand && state.metrics) {
      state.expandedOrders = !state.expandedOrders;
      renderDeliveryTable();
      return;
    }
    const classNode = target.closest('#p6 [data-cls]');
    if (classNode && state.ontology) {
      window.setTimeout(() => renderOntologyClass(classNode.dataset.cls), 0);
      return;
    }
    const category = target.closest('#p8 [data-cat]');
    if (category && state.knowledge) {
      window.setTimeout(() => renderKnowledgeCategory(category.dataset.cat), 0);
      return;
    }
    const knowledge = target.closest('#p8 [data-kb]');
    if (knowledge && state.knowledge) {
      window.setTimeout(() => renderKnowledgeDetail(knowledge.dataset.kb), 0);
      return;
    }
    const rule = target.closest('#p9 [data-rule], #p9 [data-rule-open]');
    if (rule && state.rules) {
      const code = rule.dataset.rule || rule.dataset.ruleOpen;
      window.setTimeout(() => renderRuleDetail(code, Boolean(rule.dataset.ruleOpen)), 0);
    }
  });
})();

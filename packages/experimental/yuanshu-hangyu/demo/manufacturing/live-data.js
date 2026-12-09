/** 将航宇制造接口的事实嵌入原型，不改动仿真流程的事件绑定。 */
(function () {
  'use strict';

  const MESSAGE_TYPE = 'hangyu-manufacturing-snapshot';
  const cover = document.getElementById('hangyu-live-cover');
  const loadingMessage = document.getElementById('hangyu-live-message');
  let loaded = false;
  const METRICS = [
    ['orders', '订单', '张'],
    ['work_orders', '工单', '张'],
    ['operations', '工序', '道'],
    ['equipment', '设备', '台'],
    ['rules', '规则', '条'],
    ['knowledge', '知识', '条'],
    ['events', '事件', '件'],
  ];

  function node(tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined) element.textContent = String(value);
    return element;
  }

  function parentOrigin() {
    try { return new URL(document.referrer).origin; }
    catch { return null; }
  }

  function validSnapshot(data) {
    if (!data || typeof data !== 'object' || !data.counts || !Array.isArray(data.orders)) return false;
    return METRICS.every(([key]) => Number.isSafeInteger(data.counts[key]) && data.counts[key] >= 0);
  }

  function makeMetric(key, label, unit, counts) {
    const card = node('div', 'stat');
    card.append(node('span', 'stat-label', label));
    const value = node('div', 'stat-value num');
    value.append(node('span', '', counts[key]), node('span', '', unit));
    card.append(value);
    return card;
  }

  function renderFacts(data) {
    const target = document.querySelector('#p0 .kpi-strip');
    if (!target) return;
    let card = document.getElementById('hangyu-manufacturing-facts');
    if (!card) {
      card = node('div', 'card');
      card.id = 'hangyu-manufacturing-facts';
      target.parentNode.insertBefore(card, target);
    }
    card.replaceChildren();
    const header = node('div', 'card-hd');
    header.append(node('span', 'card-title', '制造数据集'),
      node('span', 'card-sub', '由航宇后台接口读取'),
      node('span', 'spacer'),
      node('span', 'tag tag-info', `版本 ${data.dataset_version ?? '—'}`));
    const body = node('div', 'card-bd');
    const grid = node('div', 'grid');
    for (const [key, label, unit] of METRICS) {
      const col = node('div', 'col-3 col-sm-12');
      col.append(makeMetric(key, label, unit, data.counts));
      grid.append(col);
    }
    body.append(grid);
    const foot = node('div', 'card-ft');
    foot.append(node('span', 'xs muted', `数据来源：${data.dataset_code || '航宇制造演示数据集'} · 类型：模拟数据 · 下方原型流程用于演示`));
    card.append(header, body, foot);
  }

  function renderOrders(data) {
    const target = document.querySelector('#p0 #hangyu-manufacturing-facts .card-bd');
    if (!target) return;
    const wrap = node('div', 'table-wrap');
    wrap.style.marginTop = '16px';
    const table = node('table', 'table table-compact');
    const head = node('thead');
    const headRow = node('tr');
    for (const title of ['订单号', '产品', '数量', '状态']) headRow.append(node('th', '', title));
    head.append(headRow);
    const body = node('tbody');
    for (const order of data.orders.slice(0, 8)) {
      const row = node('tr');
      row.append(node('td', 'td-strong mono', order.code ?? '—'),
        node('td', '', order.product ?? '—'),
        node('td', 'num-cell num', Number.isFinite(order.quantity) ? `${order.quantity} 件` : '—'),
        node('td', '', order.status ?? '—'));
      body.append(row);
    }
    if (!body.children.length) {
      const empty = node('td', 'muted', '暂无订单记录');
      empty.colSpan = 4;
      const row = node('tr'); row.append(empty); body.append(row);
    }
    table.append(head, body); wrap.append(table); target.append(wrap);
    target.append(node('p', 'xs muted', `展示前 ${Math.min(data.orders.length, 8)} 张订单；原型中的排程和决策记录为固定演示情景。`));
  }

  function setText(selector, value) {
    const element = document.querySelector(selector);
    if (element) element.textContent = value;
  }

  function setKpiValue(selector, value, unit) {
    const element = document.querySelector(selector);
    if (element) element.replaceChildren(document.createTextNode(String(value)), node('small', '', unit));
  }

  function markDemoKpis() {
    for (const index of [2, 3, 4, 6]) {
      const detail = document.querySelector(`#p0 .kpi-strip .kpi:nth-child(${index}) .kpi-m`);
      if (detail && !detail.dataset.hangyuDemo) {
        detail.append(node('span', '', ' · 仿真演示'));
        detail.dataset.hangyuDemo = 'true';
      }
    }
  }

  function renderOriginalKpis(data) {
    const inProgress = data.orders.filter((order) => order.status === 'in_progress').length;
    setKpiValue('#p0 .kpi-strip .kpi:first-child .kpi-v', inProgress, '单');
    setText('#p0 .kpi-strip .kpi:first-child .kpi-m', '按当前数据集订单状态统计');
    setText('#p0 .kpi-strip .kpi:nth-child(5) .kpi-l', '工单总数');
    setKpiValue('#p0 .kpi-strip .kpi:nth-child(5) .kpi-v', data.counts.work_orders, '张');
    const frozen = data.work_order_status?.frozen;
    setText('#p0 .kpi-strip .kpi:nth-child(5) .kpi-m',
      Number.isSafeInteger(frozen) ? `含冻结 ${frozen} 张 · 来源：制造接口` : '来源：制造接口');
    setText('#p0 .rail-legend .rl-row:nth-child(3) .rl-label',
      `${data.counts.work_orders} WO / ${data.counts.equipment} EQ`);
    for (const page of ['p0', 'p1']) {
      const flow = document.querySelectorAll(`#${page} .flow-node`);
      for (const [index, value] of [[0, `${data.counts.orders} 单`],
        [1, `${data.counts.work_orders} 工单`], [3, `${data.counts.equipment} 台`]]) {
        const detail = flow[index]?.querySelector('.fn-m');
        if (detail) detail.textContent = value;
      }
    }
    markDemoKpis();
  }

  function renderOriginalOrderTable(data) {
    const orders = new Map(data.orders.map((order) => [order.code, order]));
    const workCounts = new Map();
    for (const work of data.work_orders || []) {
      workCounts.set(work.order_code, (workCounts.get(work.order_code) || 0) + 1);
    }
    for (const row of document.querySelectorAll('#p1 [data-panel="s1"] tbody tr')) {
      const cells = row.querySelectorAll('td');
      const order = orders.get(cells[0]?.textContent?.trim());
      if (!order || cells.length < 8) continue;
      cells[1].textContent = order.product || '—';
      cells[2].textContent = Number.isFinite(order.quantity) ? `${order.quantity} 件` : '—';
      cells[6].textContent = `${workCounts.get(order.code) || 0} 张`;
    }
    const totals = document.querySelectorAll('#p1 [data-panel="s1"] .table-foot b.num');
    if (totals[0]) totals[0].textContent = data.counts.orders;
    if (totals[1]) totals[1].textContent = data.counts.work_orders;
    const foot = document.querySelector('#p1 [data-panel="s1"] .table-foot .xs');
    if (foot && !foot.dataset.hangyuSource) {
      foot.append(node('span', '', ' · 产品、数量、工单数来自接口；交期与处置状态为仿真演示'));
      foot.dataset.hangyuSource = 'true';
    }
  }

  function renderEquipmentMatrix(data) {
    const equipment = new Map((data.equipment || []).map((item) => [item.code, item]));
    for (const button of document.querySelectorAll('#p2 .eq-matrix [data-eq]')) {
      const record = equipment.get(button.dataset.eq);
      if (!record) continue;
      button.classList.remove('is-run', 'is-idle', 'is-fault');
      button.classList.add(record.status === 'broken' ? 'is-fault'
        : record.status === 'running' ? 'is-run' : 'is-idle');
      button.title = `${record.code} · ${record.name} · ${record.status}`;
    }
    const header = [...document.querySelectorAll('#p2 .card-title')]
      .find((element) => element.textContent.startsWith('设备矩阵'));
    if (header) header.textContent = `设备矩阵 · ${data.counts.equipment} 台`;
  }

  function renderRules(data) {
    if (!Array.isArray(data.rules)) return;
    const rules = new Map(data.rules.map((record) => [record.code, record]));
    const total = document.querySelector('#p9 .grid .stat-value span');
    if (total) total.textContent = String(data.rules.length);
    for (const item of document.querySelectorAll('#p9 [data-rule]')) {
      const record = rules.get(item.dataset.rule);
      if (!record) continue;
      const detail = item.querySelector('.li-desc');
      const count = item.querySelector('.li-meta');
      if (detail) detail.textContent = record.description;
      if (count) count.textContent = String(record.trigger_count);
    }
    for (const row of document.querySelectorAll('#p9 table tbody tr')) {
      const code = row.querySelector('td')?.textContent?.trim();
      const record = rules.get(code);
      if (!record) continue;
      const cells = row.querySelectorAll('td');
      if (cells[1]) cells[1].textContent = record.kind;
      if (cells[2]) cells[2].textContent = record.description;
      if (cells[3]) cells[3].textContent = String(record.trigger_count);
    }
  }

  function renderKnowledge(data) {
    if (!Array.isArray(data.knowledge)) return;
    const counts = new Map();
    let citations = 0;
    for (const record of data.knowledge) {
      counts.set(record.category, (counts.get(record.category) || 0) + 1);
      citations += record.cited_count;
    }
    const values = document.querySelectorAll('#p8 .grid .stat-value span:first-child');
    if (values[0]) values[0].textContent = String(data.knowledge.length);
    if (values[1]) values[1].textContent = String(citations);
    for (const item of document.querySelectorAll('#p8 #cat-tree [data-cat]')) {
      const count = item.querySelector('.ti-c');
      if (count) count.textContent = String(counts.get(item.dataset.cat) || 0);
    }
  }

  function renderEvents(data) {
    if (!Array.isArray(data.events)) return;
    const cards = document.querySelectorAll('#p3 .event-card');
    data.events.slice(0, cards.length).forEach((event, index) => {
      const card = cards[index];
      const code = card.querySelector('.ev-no');
      const title = card.querySelector('.ev-v');
      const description = card.querySelector('.cc-body');
      const source = card.querySelector('.cc-meta');
      if (code) code.textContent = event.code;
      if (title) title.textContent = event.title;
      if (description) description.textContent = event.description;
      if (source) source.textContent = `来源 ${event.source || '—'}`;
    });
  }

  function markPrototypePages(data) {
    for (const page of document.querySelectorAll('.page')) {
      const bar = page.querySelector('.topbar');
      if (!bar) continue;
      let badge = bar.querySelector('[data-hangyu-source]');
      if (!badge) {
        badge = node('span', 'tag tag-outline');
        badge.dataset.hangyuSource = 'true';
        const title = bar.querySelector('.topbar-title');
        title?.insertAdjacentElement('afterend', badge);
      }
      badge.textContent = page.id === 'p0' ? '接口数据与流程演示' : '流程演示 · 接口数据见订单总览';
    }
    const title = document.querySelector('#p0 .pg-title');
    if (title) title.textContent = `制造运营 · ${data.counts.orders} 张订单、${data.counts.work_orders} 张工单`;
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || !parentOrigin() || event.origin !== parentOrigin()) return;
    if (!event.data || event.data.type !== MESSAGE_TYPE || !validSnapshot(event.data.payload)) return;
    const data = event.data.payload;
    renderFacts(data);
    renderOrders(data);
    renderOriginalKpis(data);
    renderOriginalOrderTable(data);
    renderEquipmentMatrix(data);
    renderRules(data);
    renderKnowledge(data);
    renderEvents(data);
    markPrototypePages(data);
    loaded = true;
    if (cover) cover.hidden = true;
  });
  window.setTimeout(() => {
    if (!loaded && loadingMessage) loadingMessage.textContent = '航宇演示数据加载超时，请返回后重试。';
  }, 12000);
})();

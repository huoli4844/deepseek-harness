/** 原订单表的只读详情桥：沿用原抽屉样式，由父页面代理查询工单与工序。 */
(function () {
  'use strict';
  const title = document.getElementById('hangyu-order-title');
  const body = document.getElementById('hangyu-order-body');
  let selected = '';
  let available = new Set();

  function parentOrigin() {
    try { return new URL(document.referrer).origin; }
    catch { return null; }
  }

  function node(tag, className, value) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (value !== undefined) element.textContent = String(value);
    return element;
  }

  function field(label, value) {
    const row = node('div', 'row-between');
    row.append(node('span', 'xs muted', label), node('span', 'mono', value ?? '—'));
    return row;
  }

  function renderDetail(detail) {
    if (!detail || !detail.order || detail.order.code !== selected || !Array.isArray(detail.work_orders)) return;
    title.textContent = `订单详情 · ${selected}`;
    body.replaceChildren();
    const summary = node('div', 'card');
    const summaryBody = node('div', 'card-bd stack-sm');
    summaryBody.append(field('产品', detail.order.product), field('数量', `${detail.order.quantity} 件`),
      field('状态', detail.order.status), field('交期', detail.order.due_date),
      field('关联工单', `${detail.order.work_order_count} 张`),
      field('关联工序', `${detail.order.operation_count} 道`));
    summary.append(summaryBody);
    body.append(summary);
    for (const work of detail.work_orders) {
      const card = node('div', 'card');
      const header = node('div', 'card-hd');
      header.append(node('span', 'card-title mono', work.code), node('span', 'spacer'),
        node('span', 'tag tag-outline', work.status));
      const content = node('div', 'card-bd stack-sm');
      content.append(field('数量', `${work.quantity} 件`), field('车间', work.workshop),
        field('计划开始', work.plan_start), field('计划结束', work.plan_end));
      const tableWrap = node('div', 'table-wrap');
      const table = node('table', 'table table-compact');
      const head = node('thead');
      const headRow = node('tr');
      for (const label of ['工序', '名称', '状态', '设备']) headRow.append(node('th', '', label));
      head.append(headRow);
      const rows = node('tbody');
      for (const operation of work.operations || []) {
        const row = node('tr');
        row.append(node('td', 'mono', operation.code), node('td', '', operation.process),
          node('td', '', operation.status), node('td', 'mono', operation.equipment_code || '—'));
        rows.append(row);
      }
      table.append(head, rows);
      tableWrap.append(table);
      content.append(tableWrap);
      card.append(header, content);
      body.append(card);
    }
  }

  function bindRows() {
    for (const row of document.querySelectorAll('#p1 [data-panel="s1"] tbody tr')) {
      const cell = row.querySelector('td');
      const code = cell?.textContent?.trim();
      if (!code || !available.has(code) || cell.querySelector('[data-hangyu-order]')) continue;
      const button = node('button', 'evi mono', code);
      button.type = 'button';
      button.dataset.hangyuOrder = code;
      button.dataset.drawerOpen = '#dw-hangyu-order';
      button.title = `查看 ${code} 的工单与工序`;
      cell.replaceChildren(button);
    }
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest('[data-hangyu-order]');
    if (!button || !available.has(button.dataset.hangyuOrder)) return;
    selected = button.dataset.hangyuOrder;
    title.textContent = `订单详情 · ${selected}`;
    body.textContent = '正在查询订单详情…';
    window.parent.postMessage({ type: 'hangyu-manufacturing-order-request', code: selected }, parentOrigin());
  });

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || !parentOrigin() || event.origin !== parentOrigin()
      || !event.data || typeof event.data !== 'object') return;
    if (event.data.type === 'hangyu-manufacturing-snapshot') {
      if (!Array.isArray(event.data.payload?.orders)) return;
      available = new Set(event.data.payload.orders.map((order) => order.code));
      bindRows();
    }
    if (event.data.type === 'hangyu-manufacturing-list-result'
      && Array.isArray(event.data.payload?.items)) {
      for (const order of event.data.payload.items) available.add(order.code);
    }
    if (event.data.type === 'hangyu-manufacturing-order-result' && event.data.code === selected) {
      if (event.data.error) body.textContent = event.data.error;
      else renderDetail(event.data.payload);
    }
  });
})();

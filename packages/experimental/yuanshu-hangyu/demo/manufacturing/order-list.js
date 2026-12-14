/** 制造订单档案：沿用原型卡片样式，通过父页面代理完成全量搜索和分页。 */
(function () {
  'use strict';
  let page = 1;
  let keyword = '';
  let sortBy = 'code';
  let sortDir = 'asc';
  let mounted = false;
  let rows;
  let status;
  let pagination;
  let input;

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

  function request(nextPage, nextKeyword) {
    page = nextPage;
    keyword = nextKeyword;
    status.textContent = '正在查询订单…';
    rows.replaceChildren();
    pagination.replaceChildren();
    window.parent.postMessage({ type: 'hangyu-manufacturing-list-request', page, keyword, sortBy, sortDir }, parentOrigin());
  }

  function mount() {
    if (mounted) return;
    const panel = document.querySelector('#p1 [data-panel="s1"]');
    if (!panel) return;
    mounted = true;
    const card = node('div', 'card');
    card.id = 'hangyu-order-list';
    card.style.marginTop = '16px';
    const header = node('div', 'card-hd');
    header.append(node('span', 'card-title', '数据库订单档案'), node('span', 'spacer'));
    input = node('input', 'input');
    input.type = 'search';
    input.maxLength = 120;
    input.placeholder = '搜索订单号或产品';
    input.setAttribute('aria-label', '搜索订单号或产品');
    const search = node('button', 'btn btn-secondary btn-sm', '查询');
    search.type = 'button';
    search.addEventListener('click', () => { request(1, input.value.trim()); });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') request(1, input.value.trim());
    });
    header.append(input, search);
    const wrap = node('div', 'table-wrap');
    const table = node('table', 'table table-compact');
    const head = node('thead');
    const labels = node('tr');
    const columns = [['code', '订单号'], ['product', '产品'], ['quantity', '数量'],
      ['due_date', '交期'], ['work_order_count', '工单'], ['operation_count', '工序'], ['status', '状态']];
    for (const [field, label] of columns) {
      const th = node('th');
      th.dataset.hangyuSort = field;
      th.tabIndex = 0;
      th.title = `按${label}排序`;
      th.append(node('span', '', label));
      th.addEventListener('click', () => { changeSort(field); });
      th.addEventListener('keydown', (event) => {
        if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); changeSort(field); }
      });
      labels.append(th);
    }
    head.append(labels);
    rows = node('tbody');
    table.append(head, rows);
    wrap.append(table);
    const foot = node('div', 'table-foot');
    status = node('span', 'xs muted', '正在查询订单…');
    pagination = node('div', 'pagination');
    foot.append(status, pagination);
    card.append(header, wrap, foot);
    panel.append(card);
    request(1, '');
  }

  function changeSort(field) {
    sortDir = sortBy === field && sortDir === 'asc' ? 'desc' : 'asc';
    sortBy = field;
    for (const header of document.querySelectorAll('#hangyu-order-list [data-hangyu-sort]')) {
      header.setAttribute('aria-sort', header.dataset.hangyuSort === sortBy
        ? sortDir === 'asc' ? 'ascending' : 'descending' : 'none');
    }
    request(1, keyword);
  }

  function addRow(order) {
    const row = node('tr');
    const first = node('td', 'td-strong mono');
    const button = node('button', 'evi mono', order.code);
    button.type = 'button';
    button.dataset.hangyuOrder = order.code;
    button.dataset.drawerOpen = '#dw-hangyu-order';
    button.title = `查看 ${order.code} 的工单与工序`;
    first.append(button);
    row.append(first, node('td', '', order.product || '—'),
      node('td', 'num-cell', Number.isFinite(order.quantity) ? `${order.quantity} 件` : '—'),
      node('td', '', order.due_date || '—'),
      node('td', 'num-cell', String(order.work_order_count ?? '—')),
      node('td', 'num-cell', String(order.operation_count ?? '—')),
      node('td', '', order.status || '—'));
    rows.append(row);
  }

  function pageButton(value, label, disabled, current) {
    const button = node('button', current ? 'page-btn is-on' : 'page-btn', label);
    button.type = 'button';
    button.disabled = disabled;
    button.title = label === '上一页' || label === '下一页' ? label : `第 ${label} 页`;
    button.addEventListener('click', () => { request(value, keyword); });
    pagination.append(button);
  }

  function render(result) {
    if (!result || !Array.isArray(result.items) || !Number.isSafeInteger(result.total)) {
      status.textContent = '订单接口返回结构不完整。';
      return;
    }
    rows.replaceChildren();
    for (const order of result.items) addRow(order);
    if (!result.items.length) {
      const empty = node('td', 'muted', '没有符合条件的订单');
      empty.colSpan = 7;
      const row = node('tr'); row.append(empty); rows.append(row);
    }
    const pages = Math.max(1, Math.ceil(result.total / 10));
    status.textContent = `共 ${result.total} 张订单 · 第 ${page} / ${pages} 页 · 服务端排序`;
    pagination.replaceChildren();
    pageButton(page - 1, '上一页', page === 1, false);
    const start = Math.floor((page - 1) / 10) * 10 + 1;
    for (let value = start; value <= Math.min(start + 9, pages); value++) {
      pageButton(value, String(value), value === page, value === page);
    }
    pageButton(page + 1, '下一页', page >= pages, false);
  }

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || !parentOrigin() || event.origin !== parentOrigin()
      || !event.data || typeof event.data !== 'object') return;
    if (event.data.type === 'hangyu-manufacturing-snapshot') mount();
    if (event.data.type === 'hangyu-manufacturing-list-result' && mounted
      && event.data.page === page && event.data.keyword === keyword
      && event.data.sortBy === sortBy && event.data.sortDir === sortDir) {
      if (event.data.error) status.textContent = event.data.error;
      else render(event.data.payload);
    }
  });
})();

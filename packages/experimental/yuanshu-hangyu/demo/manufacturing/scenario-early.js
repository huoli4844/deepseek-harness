/** 将模拟场景快照填入制造流程前半段原有组件，不改页面结构。 */
(function () {
  'use strict';

  function trusted(event) {
    try {
      return event.source === window.parent && event.origin === new URL(document.referrer).origin;
    } catch { return false; }
  }

  function element(tag, className, content) {
    const item = document.createElement(tag);
    if (className) item.className = className;
    item.textContent = content == null ? '—' : String(content);
    return item;
  }

  function set(selector, content) {
    const target = document.querySelector(selector);
    if (target && content != null) target.textContent = String(content);
  }

  function cells(row, values) {
    row.replaceChildren(...values.map(value => element('td', '', value)));
  }

  function mark(page, scenario) {
    const label = document.querySelector(`#${page} [data-hangyu-source]`);
    if (label) label.textContent = `模拟场景快照 · 版本 ${scenario.dataset_version}`;
  }

  function renderEvents(scenario) {
    const data = scenario.payload;
    if (!Array.isArray(data.records)) return;
    const cards = document.querySelectorAll('#p3 .event-card');
    data.records.slice(0, cards.length).forEach((record, index) => {
      const card = cards[index];
      const no = card.querySelector('.ev-no');
      const value = card.querySelector('.ev-v');
      const summary = card.querySelector('.cc-body');
      const source = card.querySelector('.cc-meta');
      if (no) no.textContent = record.event_id || '—';
      if (value) value.textContent = record.object || '—';
      if (summary) summary.textContent = record.summary || '—';
      if (source) source.textContent = `来源 ${record.source || '—'}`;
    });
    const rest = document.querySelectorAll('#p3 .ingest-bar .ing');
    data.records.slice(4, 4 + rest.length).forEach((record, index) => {
      rest[index].textContent = `${record.event_id || '—'} ${record.summary || '—'}`;
    });
    set('#p3 .topbar .tag', `事件 ${data.records.length} 件 · 模拟`);
    mark('p3', scenario);
  }

  function renderActions(scenario) {
    const data = scenario.payload;
    if (!Array.isArray(data.records)) return;
    const body = document.querySelector('#sim-log-tb');
    if (body) {
      body.replaceChildren(...data.records.map(record => {
        const row = document.createElement('tr');
        cells(row, [record.at, record.node, record.action, record.object, record.rule, record.result]);
        return row;
      }));
    }
    if (Array.isArray(data.change_trace)) {
      const table = [...document.querySelectorAll('#p5 table')]
        .find(item => item.querySelector('th')?.textContent?.trim() === '时间');
      const tbody = table?.querySelector('tbody');
      if (tbody) tbody.replaceChildren(...data.change_trace.map(record => {
        const row = document.createElement('tr');
        cells(row, [record.at, record.object, record.change, record.basis, record.status]);
        return row;
      }));
    }
    if (Array.isArray(data.receipts)) {
      const cards = document.querySelectorAll('#p5 .grid .col-4 .receipt');
      data.receipts.slice(0, cards.length).forEach((receipt, index) => {
        const card = cards[index];
        const target = card.querySelector('.cc-hd .mono');
        const status = card.querySelector('.cc-hd .st');
        const name = card.querySelector('.row-between .xs');
        const time = card.querySelector('.row-between .mono');
        const body = card.querySelector('.cc-body');
        if (target) target.textContent = receipt.target || '—';
        if (status) status.textContent = receipt.verified ? '模拟回执已校验' : '模拟回执待校验';
        if (name) name.textContent = receipt.name || '—';
        if (time) time.textContent = receipt.at || '—';
        if (body) body.textContent = `${receipt.detail || '—'} · 模拟回执`;
      });
      set('#p5 .pg-head .tag-success', `模拟回执 ${data.receipts.filter(item => item.verified).length}/${data.receipts.length}`);
    }
    mark('p1', scenario);
    mark('p5', scenario);
  }

  function renderOperations(scenario) {
    const records = scenario.payload?.records;
    if (!Array.isArray(records)) return;
    const statusNames = { completed: '已完成', planned: '已排', archived: '已归档', in_progress: '进行中' };
    const count = key => records.reduce((map, record) => {
      const value = record[key];
      if (typeof value === 'string') map.set(value, (map.get(value) || 0) + 1);
      return map;
    }, new Map());
    const summary = map => [...map.entries()].map(([name, total]) =>
      `${statusNames[name] || name} ${total}`).join(' · ');
    let card = document.getElementById('hangyu-operation-snapshot');
    if (!card) {
      card = element('div', 'card', '');
      card.id = 'hangyu-operation-snapshot';
      const anchor = document.getElementById('sim-log-tb')?.closest('.card');
      anchor?.parentNode?.insertBefore(card, anchor);
    }
    const head = element('div', 'card-hd', '');
    head.append(element('span', 'card-title', `工序段 · ${records.length}`),
      element('span', 'card-sub', `模拟快照 · 版本 ${scenario.dataset_version}`));
    const body = element('div', 'card-bd stack-sm', '');
    body.append(element('div', 'body', `状态：${summary(count('status'))}`),
      element('div', 'xs muted', `工序：${summary(count('segment'))}`));
    card.replaceChildren(head, body);
    mark('p1', scenario);
  }

  function renderFreeze(schedule, workOrders) {
    if (!Array.isArray(schedule.freeze_list)) return;
    const works = new Map((workOrders?.records || []).map(record => [record.wo_id, record]));
    const drawer = document.querySelector('#dw-freeze .list');
    if (!drawer) return;
    drawer.replaceChildren(...schedule.freeze_list.map(code => {
      const work = works.get(code);
      const item = element('div', 'list-item', '');
      const main = element('div', 'li-main', '');
      main.append(element('div', 'li-title mono', code),
        element('div', 'li-desc', work?.note || '当前场景列入冻结清单'));
      item.append(main, element('span', 'li-meta', work?.lane || '—'));
      return item;
    }));
    set('#dw-freeze .drawer-title', `冻结工单 ${schedule.freeze_list.length} 张 · 模拟`);
    const notes = document.querySelectorAll('#p2 .card-title');
    const title = [...notes].find(item => item.textContent?.startsWith('冲突与冻结任务'));
    if (title) title.textContent = `冲突与冻结任务 · ${schedule.freeze_list.length} 张`;
  }

  function renderMaterial(scenario) {
    const records = scenario.payload?.records;
    if (!Array.isArray(records)) return;
    const shortage = records.find(record => record.material_id === 'MAT-KIT-06');
    if (!shortage) return;
    const target = [...document.querySelectorAll('#p2 .list-item')]
      .find(item => item.querySelector('.li-title')?.textContent?.startsWith('WO-025-02'));
    const detail = target?.querySelector('.li-desc');
    if (detail) detail.textContent = `${shortage.material_id} · ${shortage.state || '—'}；账面 ${shortage.book_qty ?? '—'} 件，差异 ${shortage.variance ?? '—'} 件；库位 ${shortage.bin_id || '—'}。${shortage.note || ''}`;
    mark('p2', scenario);
  }

  function renderResources(equipment, materials, workstations, bins) {
    const sources = [equipment, materials, workstations, bins];
    if (sources.some(item => !item || !Array.isArray(item.payload?.records))) return;
    const devices = equipment.payload.records;
    const materialsList = materials.payload.records;
    const stations = workstations.payload.records;
    const binList = bins.payload.records;
    const deviceByCode = new Map(devices.map(item => [item.equipment_id, item]));
    for (const button of document.querySelectorAll('#p2 .eq-matrix [data-eq]')) {
      const record = deviceByCode.get(button.dataset.eq);
      if (!record) continue;
      button.classList.remove('is-run', 'is-idle', 'is-fault');
      button.classList.add(record.status_code === 'fault' ? 'is-fault'
        : record.status_code === 'run' ? 'is-run' : 'is-idle');
      button.title = `${record.equipment_id} · ${record.status || '—'} · ${record.current_task || '暂无当前任务'} · 模拟快照`;
    }
    const card = document.createElement('div');
    card.className = 'card';
    card.id = 'hangyu-resource-snapshot';
    const head = element('div', 'card-hd', '');
    head.append(element('span', 'card-title', '生产资源快照'),
      element('span', 'card-sub', `模拟数据 · 版本 ${equipment.dataset_version}`));
    const body = element('div', 'card-bd', '');
    const list = element('dl', 'kv', '');
    const shortages = materialsList.filter(item => Number(item.variance) < 0);
    const occupied = binList.reduce((sum, item) => sum + (Number(item.occupied_pallet) || 0), 0);
    const capacity = binList.reduce((sum, item) => sum + (Number(item.capacity_pallet) || 0), 0);
    const rows = [
      ['设备', `${devices.length} 台 · 执行中 ${devices.filter(item => item.status_code === 'run').length} · 停机 ${devices.filter(item => item.status_code === 'fault').length}`],
      ['物料', `${materialsList.length} 项 · 盘亏 ${shortages.length} 项`],
      ['工位', `${stations.length} 个 · ${new Set(stations.map(item => item.line)).size} 个工区`],
      ['库位', `${binList.length} 个 · 已占 ${occupied}/${capacity} 托位`],
    ];
    for (const [label, value] of rows) list.append(element('dt', '', label), element('dd', '', value));
    body.append(list);
    if (shortages.length) {
      const detail = shortages.map(item => `${item.material_id}: ${item.variance} 件`).join('；');
      body.append(element('p', 'xs muted', `盘亏记录：${detail}。按模拟快照展示，尚未接入真实 WMS 盘点。`));
    }
    card.append(head, body);
    const stack = document.querySelector('#p2 .split-main > .stack');
    const previous = document.getElementById(card.id);
    previous?.remove();
    stack?.append(card);
    const title = [...document.querySelectorAll('#p2 .card-title')]
      .find(item => item.textContent?.startsWith('设备矩阵'));
    if (title) title.textContent = `设备矩阵 · ${devices.length} 台`;
    mark('p2', equipment);
  }

  function renderPlan(scenario) {
    const data = scenario.payload;
    if (!Array.isArray(data.candidate_plans)) return;
    const plan = data.candidate_plans.find(item => item.selected === true);
    if (!plan) return;
    set('#p3 .pg-sub', `模拟方案 ${plan.plan}：预计 ${plan.delivered}/${plan.total} 单守住交期，新增延误 ${plan.delay_min} 分钟，换机 ${plan.changeover} 次；等待人工确认。`);
    const values = document.querySelectorAll('#p3 .impact-cell .ic-v');
    for (const [index, value] of [[0, `${plan.delivered}/${plan.total}`], [1, `${plan.delay_min} 分钟`],
      [2, `${plan.changeover} 次`], [3, `${plan.frozen_wo} 张`]]) {
      if (values[index]) values[index].textContent = value;
    }
    const chips = document.querySelectorAll('#p3 .chip-row .chip b');
    for (const [index, value] of [[0, data.metrics?.affected_orders], [1, plan.frozen_wo], [2, plan.changeover]]) {
      if (chips[index] && value != null) chips[index].textContent = String(value);
    }
    const note = document.querySelector('#p3 .ab-note');
    if (note) note.textContent = '当前仅展示模拟方案；后台尚无排程发布与审批接口。';
    for (const button of document.querySelectorAll('#p3 .action-bar [data-modal-open]')) {
      button.disabled = true;
      button.title = '排程发布与审批接口尚未接入';
    }
    const forward = document.querySelector('#p3 .action-bar [data-toast]');
    if (forward) {
      forward.disabled = true;
      forward.title = '尚无通知调度员的后台接口';
    }
    mark('p3', scenario);
  }

  function renderDraft(scenario) {
    const draft = scenario.payload?.records?.[0];
    if (!draft || !Array.isArray(draft.route) || !Array.isArray(draft.parameters)) return;
    const before = draft.verdict?.before;
    if (before) {
      set('#p4 .pg-title', `工艺草案 ${draft.draft_id}：${before.pass} 项通过、${before.block} 项待修正`);
      const tags = document.querySelectorAll('#p4 .pg-head .tag');
      if (tags[0]) tags[0].textContent = `通过 ${before.pass}`;
      if (tags[1]) tags[1].textContent = `拦截 ${before.block}`;
    }
    const cards = document.querySelectorAll('#p4 .split-3 .card');
    const routeTable = cards[1]?.querySelector('table tbody');
    if (routeTable) routeTable.replaceChildren(...draft.route.map(record => {
      const row = document.createElement('tr');
      cells(row, [record.segment, `${record.prep_min} min`, `${record.per_piece_min} min`,
        record.equipment, record.inspection]);
      return row;
    }));
    const paramTable = cards[2]?.querySelector('table tbody');
    if (paramTable) paramTable.replaceChildren(...draft.parameters.map(record => {
      const row = document.createElement('tr');
      if (record.verdict !== '一致') row.className = 'is-risk';
      cells(row, [record.param, record.reference, record.draft, record.verdict]);
      return row;
    }));
    set('#p4 .pg-sub', `${draft.work_order || '—'} · ${draft.product_name || '—'}。路线及参数来自模拟工艺草案，仍需人工复核。`);
    mark('p4', scenario);
  }

  window.addEventListener('message', event => {
    if (!trusted(event) || event.data?.type !== 'hangyu-manufacturing-snapshot'
      || !Array.isArray(event.data.scenarios)) return;
    const scenarios = new Map(event.data.scenarios.filter(item => item?.data_kind === 'simulation')
      .map(item => [item.domain, item]));
    const events = scenarios.get('events');
    const actions = scenarios.get('actions');
    const schedule = scenarios.get('schedule');
    const draft = scenarios.get('process-draft');
    const materials = scenarios.get('materials');
    const operations = scenarios.get('operations');
    const equipment = scenarios.get('equipment');
    const workstations = scenarios.get('workstations');
    const bins = scenarios.get('bins');
    if (events) renderEvents(events);
    if (actions) renderActions(actions);
    if (schedule) {
      renderPlan(schedule);
      renderFreeze(schedule.payload, scenarios.get('work-orders')?.payload);
    }
    if (draft) renderDraft(draft);
    if (operations) renderOperations(operations);
    if (materials) renderMaterial(materials);
    renderResources(equipment, materials, workstations, bins);
  });
})();

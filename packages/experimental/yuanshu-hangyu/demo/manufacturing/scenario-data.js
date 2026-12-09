/** 将后台已落库的模拟排程和复盘快照映射到原型中的对应位置。 */
(function () {
  'use strict';

  function trusted(event) {
    try {
      return event.source === window.parent && event.origin === new URL(document.referrer).origin;
    } catch { return false; }
  }

  function set(selector, value) {
    const target = document.querySelector(selector);
    if (target && value !== undefined && value !== null) target.textContent = String(value);
  }

  function sourceBadge(page, version) {
    const target = document.querySelector(`#${page} [data-hangyu-source]`);
    if (target) target.textContent = `模拟场景快照 · 版本 ${version}`;
  }

  function renderSchedule(scenario) {
    const data = scenario.payload;
    if (!Array.isArray(data.records) || !data.metrics || !Array.isArray(data.lines)) return;
    const page = document.getElementById('p2');
    if (!page) return;
    const chips = page.querySelectorAll('.pg-head .chip b');
    const planned = data.records.filter(record => record.wo_id).length;
    if (chips[0]) chips[0].textContent = String(planned);
    if (chips[1]) chips[1].textContent = String(data.records.filter(record => record.kind === 'downtime').length);
    if (chips[2]) chips[2].textContent = String(data.freeze_list?.length ?? '—');
    set('#p2 .pg-sub', `模拟排程快照：${data.lines.length} 个工区、${planned} 段工单安排；按数据库中的场景记录显示。`);
    const rows = page.querySelectorAll('.gantt-row');
    for (const [index, line] of data.lines.entries()) {
      const row = rows[index];
      if (!row) continue;
      const code = row.querySelector('.gl-n');
      if (code) code.textContent = line.line_id || '—';
      const label = row.querySelector('.gl-s');
      if (label) label.textContent = line.name || '—';
      const track = row.querySelector('.gantt-track');
      if (!track) continue;
      const records = data.records.filter(record => record.lane === line.line_id);
      track.replaceChildren();
      track.style.setProperty('--rows', String(Math.max(1, records.length)));
      for (const [position, record] of records.entries()) {
        if (!Number.isFinite(record.start_minute) || !Number.isFinite(record.end_minute)) continue;
        const bar = document.createElement('div');
        const kind = record.kind === 'downtime' ? 'is-fault'
          : record.kind === 'late' ? 'is-late' : record.kind === 'frozen' ? 'is-frozen' : '';
        bar.className = `g-bar ${kind}`;
        bar.style.setProperty('--gs', String(record.start_minute));
        bar.style.setProperty('--ge', String(record.end_minute));
        bar.style.setProperty('--row', String(position));
        bar.title = `${record.wo_id || record.equipment_id || '—'} · ${record.segment || '—'} · ${record.start_minute}–${record.end_minute} 分钟`;
        const caption = document.createElement('span');
        caption.className = 'g-l';
        caption.textContent = record.wo_id || record.segment || '—';
        bar.append(caption);
        track.append(bar);
      }
    }
    const ticks = page.querySelectorAll('.gantt-ticks span');
    ticks.forEach((tick, index) => { tick.textContent = `第 ${index * 60} 分钟`; });
    set('#p2 .topbar .tag', `模拟班次 ${data.snapshot?.shift_start || '—'} → ${data.snapshot?.shift_end || '—'}`);
    sourceBadge('p2', scenario.dataset_version);
  }

  function renderWeekly(weekly) {
    if (!Array.isArray(weekly) || weekly.length !== 7 || weekly.some(item => !Number.isFinite(item.rate))) return;
    const svg = document.querySelector('#p7 .split-main svg');
    if (!svg) return;
    const ns = 'http://www.w3.org/2000/svg';
    const layer = document.createElementNS(ns, 'g');
    layer.setAttribute('data-hangyu-weekly', 'true');
    const old = svg.querySelector('[data-hangyu-weekly]');
    old?.remove();
    const points = weekly.map((item, index) => `${40 + index * 100},${160 - (item.rate - 85) * 8}`).join(' ');
    const oldLine = svg.querySelector('polyline');
    if (oldLine) oldLine.setAttribute('points', points);
    const oldArea = svg.querySelector('path');
    if (oldArea) oldArea.setAttribute('d', `M${points.replaceAll(' ', ' L')} L640,160 L40,160 Z`);
    for (const [index, item] of weekly.entries()) {
      const circle = document.createElementNS(ns, 'circle');
      circle.setAttribute('cx', String(40 + index * 100));
      circle.setAttribute('cy', String(160 - (item.rate - 85) * 8));
      circle.setAttribute('r', '3.5');
      circle.setAttribute('fill', 'var(--surface)');
      circle.setAttribute('stroke', 'var(--brand-500)');
      circle.setAttribute('stroke-width', '2');
      layer.append(circle);
    }
    const oldCircles = svg.querySelector('g[fill="var(--surface)"]');
    oldCircles?.remove();
    svg.append(layer);
    const labels = svg.querySelectorAll('g[fill="var(--text-3)"] text');
    weekly.forEach((item, index) => {
      if (!labels[index]) return;
      labels[index].textContent = String(item.rate);
      labels[index].setAttribute('y', String(152 - (item.rate - 85) * 8));
    });
    svg.setAttribute('aria-label', `本周七天模拟交付达成率：${weekly.map(item => item.rate).join('、')}`);
  }

  function renderMetrics(scenario) {
    const data = scenario.payload;
    const review = data.review;
    if (!review || typeof review !== 'object') return;
    const values = document.querySelectorAll('#p7 .grid > div .stat-value span:first-child');
    const metrics = [review.delivered, review.avg_delay_min, review.oee_pct,
      review.changeover, review.process_automation_pct, review.prep_cycle_hours];
    metrics.forEach((value, index) => { if (values[index] && Number.isFinite(value)) values[index].textContent = String(value); });
    set('#p7 .pg-sub', `模拟复盘快照：预计 ${review.delivered ?? '—'} / ${review.total ?? '—'} 张订单按期交付；设备综合效率 ${review.oee_pct ?? '—'}%。`);
    renderWeekly(data.weekly_delivery_rate);
    sourceBadge('p7', scenario.dataset_version);
  }

  window.addEventListener('message', event => {
    if (!trusted(event) || event.data?.type !== 'hangyu-manufacturing-snapshot'
      || !Array.isArray(event.data.scenarios)) return;
    for (const scenario of event.data.scenarios) {
      if (scenario?.data_kind !== 'simulation' || !scenario.payload) continue;
      if (scenario.domain === 'schedule') renderSchedule(scenario);
      if (scenario.domain === 'metrics') renderMetrics(scenario);
    }
  });
})();

/** 原设备抽屉的数据适配：展示概览档案和同版本模拟设备场景。 */
(function () {
  'use strict';
  let records = new Map();
  let scenarioRecords = new Map();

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

  function render(code) {
    const record = records.get(code);
    const body = document.getElementById('eq-body');
    const title = document.getElementById('eq-title');
    if (!record || !body || !title) return;
    title.textContent = `设备卡 · ${code}`;
    const card = node('div', 'card');
    const header = node('div', 'card-hd');
    header.append(node('span', 'card-title', '数据库设备档案'),
      node('span', 'spacer'), node('span', 'tag tag-outline', record.status));
    const content = node('div', 'card-bd');
    const fields = node('dl', 'kv');
    for (const [label, value] of [
      ['设备编号', record.code], ['设备名称', record.name], ['设备类型', record.type],
      ['运行状态', record.status], ['所在车间', record.workshop],
    ]) {
      fields.append(node('dt', '', label), node('dd', 'mono', value || '—'));
    }
    content.append(fields);
    card.append(header, content);
    const scenario = scenarioRecords.get(code);
    if (scenario) {
      const simulation = node('div', 'card');
      const heading = node('div', 'card-hd');
      heading.append(node('span', 'card-title', '模拟场景设备信息'),
        node('span', 'tag tag-outline', '非实时 MES 状态'));
      const details = node('dl', 'kv');
      for (const [label, value] of [
        ['当前任务', scenario.current_task], ['任务说明', scenario.task_note],
        ['所属工区', scenario.home_line], ['班次日历', scenario.calendar_id],
        ['设备能力', scenario.capability_label && scenario.capability_value
          ? `${scenario.capability_label} ${scenario.capability_value}` : '—'],
        ['能力范围', scenario.capability_range], ['单批上限', scenario.batch_limit],
        ['R1 允许', scenario.process_2_r1_allowed == null ? '—' : scenario.process_2_r1_allowed ? '是' : '否'],
        ['R2 允许', scenario.process_2_r2_allowed == null ? '—' : scenario.process_2_r2_allowed ? '是' : '否'],
      ]) {
        details.append(node('dt', '', label), node('dd', '', value ?? '—'));
      }
      const detailBody = node('div', 'card-bd');
      detailBody.append(details);
      simulation.append(heading, detailBody);
      body.replaceChildren(card, simulation);
    } else {
      const hint = node('div', 'alert alert-info');
      hint.append(node('span', 'a-ic', 'i'), node('div', 'a-body', '该设备的模拟场景详情尚未入库。'));
      body.replaceChildren(card, hint);
    }
  }

  document.addEventListener('click', (event) => {
    const button = event.target.closest('#p2 .eq-matrix [data-eq]');
    if (button) render(button.dataset.eq);
  });

  window.addEventListener('message', (event) => {
    if (event.source !== window.parent || !parentOrigin() || event.origin !== parentOrigin()
      || !event.data || event.data.type !== 'hangyu-manufacturing-snapshot'
      || !Array.isArray(event.data.payload?.equipment)) return;
    records = new Map(event.data.payload.equipment.map((record) => [record.code, record]));
    const equipment = event.data.scenarios?.find((item) => item.domain === 'equipment'
      && item.data_kind === 'simulation' && item.dataset_version === event.data.payload.dataset_version);
    scenarioRecords = new Map((Array.isArray(equipment?.payload?.records) ? equipment.payload.records : [])
      .map((record) => [record.equipment_id, record]));
    render('EQ-BODY-01');
  });
})();

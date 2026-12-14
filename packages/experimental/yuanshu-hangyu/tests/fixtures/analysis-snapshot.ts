/** 智能推演页测试共用的场景快照夹具；只含四段链路所需字段，数值与航宇制造模拟场景一致。 */
export const analysisSnapshot = {
  dataset_code: 'hangyu-manufacturing-prototype',
  dataset_version: 1,
  data_kind: 'simulation',
  as_of_at: '2026-12-07T03:59:38+08:00',
  items: [
    {
      domain: 'events',
      payload: {
        records: [
          { event_id: 'EV-03', at: '21:05:00', rule: 'P-EQUIPMENT', type: '停机', object: 'EQ-BODY-01', source: 'MES 设备', summary: '超高压成形压机故障停机至第 200 分钟，占 LINE-A 主体装配 135 分钟', severity: 'danger' },
          { event_id: 'EV-04', at: '21:03:00', rule: 'S-KIT-MATCH', type: '盘亏', object: 'MAT-KIT-06', source: 'WMS 盘点', summary: '账实差 −110 件；第 127 分钟补货到齐', severity: 'warning' },
          { event_id: 'EV-01', at: '21:05:00', rule: 'S-PRIORITY', type: '插单', object: 'ORD-025', source: 'ERP 改单', summary: '襟翼滑轨支撑件 10 件，第 65 分钟插入', severity: 'danger' },
          { event_id: 'EV-09', at: '21:06:00', rule: 'X-UNKNOWN', type: '未识别', object: 'ZZ-01', source: '未登记来源', summary: '快照外事件 <script>alert(1)</script>', severity: 'info' },
        ],
      },
    },
    {
      domain: 'rules',
      payload: {
        records: [
          { id: 'P-EQUIPMENT', cls: 'Equipment', kind: '校核', desc: '设备须有资质且在允许清单内', expr: "equipment.status == 'ready'", note: '' },
          { id: 'S-KIT-MATCH', cls: 'Material', kind: '排程', desc: '物料齐套前置约束', expr: 'kit.ready == true', note: '' },
          { id: 'S-PRIORITY', cls: 'Order', kind: '排程', desc: '优先级 0 插单先于已排未开工', expr: '', note: '' },
        ],
      },
    },
    {
      domain: 'ontology',
      payload: {
        summary: {
          class_total: 943, link_total: 1239, link_unique: 60, instance_core_total: 244,
          class_breakdown: { '对象': 621, '状态': 88, '规则': 47, '过程': 187 },
          link_breakdown: { '工具': 268, '施事': 312, '条件': 401, '结果': 258 },
        },
        records: [
          { kind: 'obj', class: 'Equipment', label: '设备', kind_label: '对象', instance_count: 42, attributes: [{ name: '设备编号', value: 'EQ-001…042' }] },
          { kind: 'obj', class: 'Material', label: '物料', kind_label: '对象', instance_count: 26, attributes: [{ name: '物料编号', value: 'MAT-001…026' }] },
          { kind: 'obj', class: 'Order', label: '订单', kind_label: '对象', instance_count: 25, attributes: [] },
          { kind: 'obj', class: 'WorkOrder', label: '工单', kind_label: '对象', instance_count: 45, attributes: [] },
          { kind: 'proc', class: 'Operation', label: '工序', kind_label: '过程', instance_count: 180, attributes: [] },
        ],
        links: [
          { from: 'Equipment', to: 'Operation', label: '施事' },
          { from: 'Operation', to: 'WorkOrder', label: '属于' },
          { from: 'Order', to: 'WorkOrder', label: '分解' },
          { from: 'Material', to: 'Order', label: '需求' },
        ],
      },
    },
    { domain: 'equipment', payload: { records: [{ equipment_id: 'EQ-BODY-01', type_label: '主体装配（超高压成形压机）', status: '停机', status_code: 'fault', home_line: 'LINE-A', stage: '装配', current_task: '停机中 · 原 WO-003-02 已改派 EQ-BODY-03' }] } },
    { domain: 'materials', payload: { records: [{ material_id: 'MAT-KIT-06', name: '齐套件 · ORD-006 / 025 批次', note: '账实差 −110 件，补货第 127 分钟到齐', variance: -110, on_hand: 35, book_qty: 35, state: '盘亏', bin_id: 'C-01-04' }] } },
    {
      domain: 'orders',
      payload: {
        records: [
          { order_id: 'ORD-025', product_name: '襟翼滑轨支撑件', qty: 10, due_minute: 395, status: '插单', priority: 'P0' },
          { order_id: 'ORD-006', product_name: '机身框缘条', qty: 8, due_minute: 367, status: '进行中', priority: 'P1' },
        ],
      },
    },
    {
      domain: 'work-orders',
      payload: {
        records: [
          { wo_id: 'WO-003-02', order_id: 'ORD-003', status: 'frozen', status_label: '冻结（待确认）', lane: 'LINE-A', equipment_id: 'EQ-BODY-03', plan_start_minute: 90, plan_end_minute: 210, qty: 7, bound_process_version: 'PROC-02-R1', frozen_in_plan_a: true },
          { wo_id: 'WO-025-02', order_id: 'ORD-025', status: 'queued', status_label: '排队', lane: 'LINE-A', equipment_id: 'EQ-BODY-02', plan_start_minute: 120, plan_end_minute: 180, qty: 5, bound_process_version: 'PROC-02-R1', frozen_in_plan_a: false },
          { wo_id: 'WO-006-01', order_id: 'ORD-006', status: 'queued', status_label: '排队', lane: 'LINE-B', equipment_id: 'EQ-BODY-04', plan_start_minute: 0, plan_end_minute: 60, qty: 4, bound_process_version: 'PROC-02-R1', frozen_in_plan_a: false },
        ],
      },
    },
    { domain: 'schedule', payload: { lines: [{ line_id: 'LINE-A', name: '主体成形区', note: '含 EQ-BODY-01 停机窗口 65–200 min', load_pct: 82, work_orders: 4, equipment_count: 14 }] } },
    {
      domain: 'actions',
      payload: {
        records: [
          { at: '21:03:18', node: 'S04', rule: 'P-EQUIPMENT', action: '改派设备', object: 'EQ-BODY-01 → 02', result: '完成' },
          { at: '21:05:40', node: 'S08', rule: 'S-FREEZE', action: '冻结受影响工单', object: '12 张', result: '完成' },
          { at: '21:05:12', node: 'S07', rule: '—', action: '归并 4 件事件为一次重排', object: 'EV-01…04', result: '完成' },
        ],
      },
    },
    {
      domain: 'metrics',
      payload: {
        review: { oee_pct: 78.4, downtime_min: 135, delayed_wo: 3 },
        improvements: [
          { id: 'KB-C2', title: '主体装配增设 1 台备用成形压机', basis: '单机停机造成 135 分钟空窗', source: 'WO-003-02', status: '待评审' },
          { id: 'KB-C3', title: '插单评审增加物料齐套预检', basis: 'MAT-KIT-06 盘亏 −110 件导致等料', source: 'WO-025-02', status: '待评审' },
        ],
      },
    },
  ],
}

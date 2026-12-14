/** 智能体指挥空间原型数据；复用订单案例事实，阶段播放不改变生产状态或人工审批结论。 */
(function(){
  'use strict';
  var data=window.HangyuOperating;
  var agents=[
    {id:'order',name:'订单履约',role:'跟踪交期与客户承诺',x:23,y:80},
    {id:'schedule',name:'生产排程',role:'核对工序与产能窗口',x:23,y:50},
    {id:'material',name:'物料保障',role:'核对齐套与到货承诺',x:23,y:20},
    {id:'equipment',name:'设备保障',role:'设备诊断与检修窗口核验',x:77,y:80},
    {id:'quality',name:'质量保障',role:'检验、放行与追溯核对',x:77,y:50},
    {id:'collaboration',name:'跨厂协同',role:'协调批次、资料和承诺回执',x:77,y:20}
  ];
  var flows={
    'CASE-025':{
      agents:['equipment','quality','schedule','collaboration','order'],
      stages:[
        {name:'异常接入',from:'equipment',to:'brain',label:'HT-02 温控异常',detail:'设备保障关联 HT-02 温控偏差和 WO-025-A，识别热处理恢复条件。',artifact:'设备诊断记录已完成',condition:'设备状态仍为故障检查'},
        {name:'影响核验',from:'brain',to:'schedule',label:'核对合肥加工窗口',detail:'排程核对六安热处理与合肥后序加工依赖，订单履约核对 HY-025 交期。',artifact:'跨厂工序依赖已关联',condition:'合肥仍等待六安批次'},
        {name:'联合复核',from:'schedule',to:'quality',label:'请求质量放行条件',detail:'质量保障核对试炉验收，设备保障提供 HT-03 备用炉候选，跨厂协同核对接收窗口。',artifact:'备选炉次与资质核对记录',condition:'候选方案不等于已批准'},
        {name:'待人工确认',from:'quality',to:'collaboration',label:'方案回传 / 等待确认',detail:'等待六安生产负责人和质量负责人复核设备改派及验收要求，当前未改派。',artifact:'待确认方案与交接清单',condition:'试炉报告待质量验收；批准前不执行改派'}
      ]},
    'CASE-021':{
      agents:['material','schedule','collaboration','order'],
      stages:[
        {name:'缺料接入',from:'material',to:'brain',label:'坯料短缺登记',detail:'物料保障关联南昌成形工单及坯料短缺，核对采购跟踪记录。',artifact:'缺料阻塞记录已关联',condition:'设备缺料待机，非设备故障'},
        {name:'影响核验',from:'brain',to:'schedule',label:'核验配套计划',detail:'核对南昌成形与天津配套依赖，识别 HY-021 的交接风险。',artifact:'配套工序影响清单',condition:'生产尚未恢复'},
        {name:'到货承诺跟踪',from:'schedule',to:'material',label:'请求供应商回执',detail:'采购负责人跟踪补料承诺；到厂后仍需收料与检验。',artifact:'待回传到货承诺',condition:'等待供应商到货回执'}
      ]},
    'CASE-018':{
      agents:['quality','order','schedule'],
      stages:[
        {name:'任务关联',from:'order',to:'brain',label:'终检任务核对',detail:'订单履约关联 HY-018 的终检任务和交付窗口。',artifact:'终检任务与订单关联',condition:'检查批号与检验要求'},
        {name:'成果核验',from:'brain',to:'quality',label:'核对96件检验成果',detail:'核对李颖提交的 96 件检验报告及主管验收记录。',artifact:'96 件检验报告已验收',condition:'放行记录仍待签收'},
        {name:'成果回流',from:'quality',to:'order',label:'验收结果回传',detail:'主管验收结果回传履约视角；终检任务已闭环，放行记录待签收。',artifact:'终检验收结果已归集',condition:'未将待签收记录标为完成'}
      ]}
  };
  flows['CASE-025'].work={equipment:'核对 HT-02 温控诊断与校准记录；HT-03 仅作为待确认候选，当前未改派。',quality:'核对试炉报告、质量验收与批次放行条件；验收前不能恢复放行。',schedule:'核对 WO-025-B 加工窗口与六安前序依赖，开工条件尚未满足。',collaboration:'跟进六安 → 合肥批次交接承诺，核对接收窗口与责任回执。',order:'跟踪 HY-025 交期风险，关联受阻工序与恢复承诺。'};
  flows['CASE-021'].work={material:'跟踪采购补料回执，核对供应商承诺、收料与检验窗口。',schedule:'核对南昌成形与天津配套计划，待补料承诺后复核开工窗口。',collaboration:'协调南昌 → 天津的批次交接，记录缺料对配套的影响。',order:'跟踪 HY-021 的交付窗口，生产尚未恢复，不将到货预计当成履约结果。'};
  flows['CASE-018'].work={quality:'核对李颖提交的 96 件检验报告与主管验收；放行记录待签收。',order:'归集终检验收成果，跟进放行记录签收与下一交付窗口。',schedule:'核对终检完成情况与后续交付窗口，关联已验收成果。'};
  var reviews=[{id:'review-025',caseId:'CASE-025',title:'HT-03 替代炉次与设备改派',assignees:['六安生产负责人','六安质量负责人'],requestedAt:'2026-12-07T15:38:00+08:00',state:'待人工审核',condition:'试炉报告待质量验收；批准前不执行改派'}];
  var signals=[
    {caseId:'CASE-025',from:'equipment',to:'brain',label:'HT-02 温控诊断回传'},
    {caseId:'CASE-025',from:'brain',to:'schedule',label:'核对合肥后序窗口'},
    {caseId:'CASE-025',from:'quality',to:'brain',label:'试炉验收条件待确认'},
    {caseId:'CASE-021',from:'material',to:'brain',label:'补料到货承诺跟踪'},
    {caseId:'CASE-021',from:'brain',to:'collaboration',label:'南昌—天津交接影响核对'},
    {caseId:'CASE-018',from:'quality',to:'brain',label:'96 件终检成果已归集'},
    {caseId:'CASE-018',from:'brain',to:'order',label:'放行记录待签收跟踪'}
  ];
  var resources=[
    {id:'order',load:[28,31,29,30],tokens:186400},
    {id:'schedule',load:[46,48,45,47],tokens:324800},
    {id:'material',load:[22,24,23,21],tokens:142600},
    {id:'equipment',load:[36,39,37,35],tokens:268100},
    {id:'quality',load:[32,35,33,34],tokens:215900},
    {id:'collaboration',load:[26,29,27,28],tokens:178300}
  ];
  var history=[
    {id:'H-01',category:'closed',caseId:'CASE-018',occurredAt:'2026-12-07T15:52:00+08:00',title:'96 件终检报告完成验收',detail:'主管验收通过，终检任务闭环；放行记录仍待签收。'},
    {id:'H-02',category:'review',caseId:'CASE-025',occurredAt:'2026-12-07T15:38:00+08:00',title:'替代炉次方案提交人工审核',detail:'待生产与质量负责人复核 HT-03 试炉、资质和设备改派条件，当前未改派。'},
    {id:'H-03',category:'procurement',caseId:'CASE-021',occurredAt:'2026-12-07T15:57:00+08:00',title:'补料到货回执待补齐',detail:'采购负责人继续跟踪供应商到货承诺，未将预计到货标为已收料。'},
    {id:'H-04',category:'closed',caseId:'CASE-018',occurredAt:'2026-12-07T15:55:00+08:00',title:'终检成果回流履约智能体',detail:'检验成果和订单 HY-018 已关联，支持下一交付窗口核对。'},
    {id:'H-05',category:'review',caseId:'CASE-025',occurredAt:'2026-12-07T15:46:00+08:00',title:'试炉报告待质量验收',detail:'质量负责人核对试炉报告及批次放行要求，验收前不恢复放行。'},
    {id:'H-06',category:'procurement',caseId:'CASE-021',occurredAt:'2026-12-07T15:42:00+08:00',title:'供应商补料承诺核对中',detail:'关联成形工单坯料短缺，核对采购回执、收料和检验窗口。'},
    {id:'H-07',category:'closed',caseId:'CASE-018',occurredAt:'2026-12-07T15:59:00+08:00',title:'闭环事项后续签收跟踪',detail:'终检任务已闭环，放行记录仍待责任岗位签收。'},
    {id:'H-08',category:'review',caseId:'CASE-025',occurredAt:'2026-12-07T15:54:00+08:00',title:'生产与质量联合复核待确认',detail:'候选设备和交接清单已归集，等待责任岗位审核；批准前不执行改派。'},
    {id:'H-09',category:'procurement',caseId:'CASE-021',occurredAt:'2026-12-07T15:50:00+08:00',title:'配套工序影响已核验',detail:'缺料对后续配套的影响已关联，继续跟踪补料承诺，生产尚未恢复。'}
  ];
  var cadence={order:{first:2700,period:7300},schedule:{first:3900,period:5900},material:{first:1700,period:6700},equipment:{first:900,period:4700},quality:{first:5100,period:8300},collaboration:{first:6300,period:9700}};
  var systems=[{name:'设备采集',count:new Set((data.equipmentDesk?data.equipmentDesk.machines:data.equipment).map(function(item){return item.id;})).size,channel:'PLC / SCADA',detail:'开停机 · 温控 · 告警'},{name:'ERP',channel:'订单 / 采购',detail:'订单变更 · 到货承诺'},{name:'MES',channel:'工单 / 报工',detail:'生产进度 · 工序回执'},{name:'QMS',channel:'检验 / 质量',detail:'检验成果 · 放行条件'}];
  data.agentDesk={agents:agents,flows:flows,reviews:reviews,signals:signals,resources:resources,history:history,cadence:cadence,systems:systems,asOf:data.asOf,
    clockAt:Date.parse('2026-12-07T16:00:00+08:00'),interval:4500};
})();

/** 面板分析纯投影；按既有快照和固定业务规则生成多角度解读，不调用AI或修改生产事实。 */
(function(){
  'use strict';
  var data=window.HangyuOperating;
  function n(value){return Number(value).toLocaleString('zh-CN',{maximumFractionDigits:1});}
  function item(angle,fact,meaning,action){return {angle:angle,fact:fact,meaning:meaning,action:action};}
  function overview(context){var vm=data.executive.select(context.scope,context.ids);if(!vm)return null;
    return {scope:vm.name,summary:'收入兑现、成本偏差与交付保障需要同时管理，不能只用收入增长判断经营质量。',
      reads:['经营收入、年度目标与全年预测','往年同期、毛利及成本预算','未来三个月交付、回款与应收'],
      evidence:vm.plants.map(function(p){return p.name+'：收入 '+n(p.actual)+' 万元，负荷 '+p.load+'%，达交 '+p.delivery+'%';}),
      cards:{target:item('目标与同比','累计收入 '+n(vm.actual)+' 万元，完成 '+n(vm.actual/vm.target*100)+'%；全年预测 '+n(vm.forecast)+' 万元，缺口 '+n(vm.gap)+' 万元；累计同比 '+(vm.ytdComparison.rate===null?'无可比基数':n(vm.ytdComparison.rate)+'%')+'。','全年预测不是已实现收入；同比增长也可能同时存在年度目标缺口。','按客户验收与确认收入窗口拆解缺口，优先跟踪能在年内兑现的交付，避免用未签约机会填实绩。'),
        cost:item('成本与盈利','累计成本 '+n(vm.costActual)+' 万元，较同规模预算'+(vm.costVariance>0?'超出 ':'节约 ')+n(Math.abs(vm.costVariance))+' 万元；毛利率 '+n(vm.margin)+'%，目标 '+data.executive.marginTarget+'%。','成本偏差会侵蚀收入兑现带来的收益；返工 '+n(vm.rework)+' 万元已包含在营业成本中，不能再重复扣除。','分别追踪材料价差、设备／人工效率、外协与质量返工；先核对凭证和分摊，再形成纠偏方案。'),
        delivery:item('交付与产能','在手订单 '+n(vm.backlog)+' 万元，当月风险待交 '+n(vm.risk)+' 万元；'+vm.plants.map(function(p){return p.name+'负荷'+p.load+'% / 达交'+p.delivery+'%';}).join('；')+'。','高负荷不一定带来高达交；跨厂前序、质量放行和材料承诺可能将局部堵点传导至牵头厂。','优先复核风险批次的前序依赖和可用设备，跨厂支援需确认工艺、质量资格和交接时间，不直接按厂级余量改派。'),
        cash:item('现金与回款','累计回款 '+n(vm.cash)+' 万元，回款目标完成 '+n(vm.cash/vm.cashTarget*100)+'%；逾期应收 '+n(vm.overdue)+' 万元。','收入、毛利和现金是不同口径；不能将交付额等同已回款，逾期会增加资金占用。','财务与客户责任人按验收、开票、账期核对回款，优先闭环逾期争议；当前缺完整合同条款，不推算逐笔回款承诺。')},limitations:'财务结账至11月，12月为预测；年度产值与营业收入不混算。重点订单不是完整合同台账。'};
  }
  function factory(context){var vm=data.manufacturing.select(context.factoryId);if(!vm)return null;var p=vm.plant,profile=vm.profile,
    orders=data.orders.filter(function(o){return o.factories.includes(p.id);}),transfers=data.manufacturing.transfers.filter(function(t){return t.from===p.id||t.to===p.id;}),fin=data.executive.select(p.id);
    return {scope:p.name+'工厂',summary:profile.focus,reads:['年度产值、收入及当班计划','本厂重点订单、工单与设备排程','物料齐套、到岗、质量和跨厂交接'],evidence:orders.map(function(o){return o.id+' '+o.name+'：'+o.status+' / 完成 '+o.progress+'% / 交期 '+o.due;}),
      cards:{target:item('年度兑现','产值完成 '+n(p.actual)+' / '+n(p.target)+' 万元，预测 '+n(p.forecast)+' 万元；当班产出 '+vm.actual+' / '+profile.shiftPlan+' 件。','产值反映制造成果，收入取决于交付验收；当班计划是否兑现需要同时检查前序与齐套。','按剩余生产日、瓶颈工序和验收窗口复核全年预测，按班次跟踪产出差距；收入成本另按财务口径核对。'),
        delivery:item('订单与排程',orders.length+'笔重点订单；'+orders.map(function(o){return o.id+' '+o.status+'（'+o.progress+'%）';}).join('；')+'。','订单完成比例不能替代交付件数；计划窗口也不等于已满足开工条件。','优先保障临近交期和受阻工单，核对前后序、设备、人员与材料，重排前保留客户承诺和质量放行约束。'),
        resources:item('运行保障','当班到岗 '+profile.staffActual+'/'+profile.staffPlan+'，齐套 '+profile.kitReady+'/'+profile.kitTotal+'，巡检 '+profile.inspectionDone+'/'+profile.inspectionTotal+'。','人员到岗、材料到货和设备可用须同时满足，任一缺口都可能令排程成为无法执行的纸面计划。','班前逐项核对到岗资格、齐套批次、点检和安全闭环；未验收、待确认的条件不能按可开工计算。'),
        cooperation:item('跨厂交接',transfers.length?transfers.map(function(t){return t.orderId+'：'+t.content+' / '+t.state+' / '+t.due;}).join('；'):'当前快照未列出本厂跨厂交接事项。','跨厂协同收益需抵扣运输、等待与重复检验成本；资料未列出不代表现实中没有交接。','发出方确认完成与放行，接收方确认窗口及追溯资料；对有阻塞的订单建立双方责任和时间承诺。'),
        cost:item('工厂效益','经营口径收入 '+n(fin.actual)+' 万元，毛利率 '+n(fin.margin)+'%；成本预算偏差 '+n(fin.costVariance)+' 万元。','产能利用率提升不一定改善利润；赶工、换型和跨厂转运可能增加成本。','将年度兑现与单位产出成本联合看，优先核对返工及外协归集；当前缺逐单实际成本凭证，不生成虚构利润。')},limitations:'基于具名重点订单和当班场景；人员档案不代表全厂花名册，产值和财务收入分别统计。'};
  }
  function equipment(context){var vm=data.equipmentDesk.select(context.factoryId,context.equipmentId,context.filter||'all',context.range||'week',context.taskId);if(!vm)return null;var e=vm.selected;
    return {scope:vm.plant.name+' / '+(e?e.name:'设备范围'),summary:e?e.name+'当前'+e.status+'；排产、保障与产出需结合判断。':'当前筛选范围未选中设备。',reads:['本厂设备矩阵、状态与当前工单','所选时段生产排期及检修重叠','历史工作、历史产出、采集阈值与责任人'],evidence:e?[e.id+' / '+e.name+' / '+e.status,vm.work?vm.work.id+' '+vm.work.name:'当前无关联工单',vm.order?vm.order.id+' '+vm.order.name+' / '+vm.order.status:'当前无关联重点订单']:[],
      cards:{resources:item('设备状态',vm.counts.total+'台设备：运行'+vm.counts.running+'，等待'+vm.counts.waiting+'，故障'+vm.counts.fault+'，检修'+vm.counts.maintenance+'，待命'+vm.counts.ready+'。','待料、前序等待和换型不能全部归为设备故障；状态分布用于找到产能损失来源。','先区分技术停机与生产组织等待，再分配设备、计划、物料责任；待命设备仍需校验能力与资质。'),
        delivery:item('排程与冲突','当前范围 '+vm.tasks.length+' 项排期，生产与检修重叠 '+vm.conflicts.length+' 组；'+(vm.task?vm.task.label+' / '+vm.task.state+' / '+vm.task.start+' 至 '+vm.task.end:'当前设备无所选排期')+'。','占用窗口不是连续运行承诺，冲突也不能仅通过移动甘特条解决。','生产与设备负责人联合复核冲突；优先确认检修刚性、安全条件、工单交期和前序放行，再决定调整方案。'),
        history:item('工时与产出',e?'今日运行 '+e.hours+'h / 计划 '+e.plannedHours+'h，产出 '+e.output+' 件；七日归集 '+n(vm.outputTotal)+' 件。':'请先选中设备。','今日数据截至16:00，不能直接与整日计划当作最终达成率；检测设备的件数代表完成检测。','结合历史工时、产出及产品组合识别效率变化；缺标准节拍、良品和停机分类时，不计算或宣称OEE。'),
        maintenance:item('维保与质量',e?vm.maintenance.map(function(m){return m.title+' / '+m.start+' 至 '+m.end+' / '+m.state;}).join('；')||'所选设备未列出检修明细。':'当前无所选设备。','采集超阈值与维保计划分别表示实时风险和预定保障，不能把计划维护当作已经执行。','执行前核对备件、资格和停机窗口；异常恢复需点检、试运行及质量放行，未经确认不自动替换设备。'),
        current:item('实时信息与责任',e?e.metric.label+' '+e.metric.value+' '+e.metric.unit+'，参考区间 '+e.metric.min+'—'+e.metric.max+'；'+(vm.telemetryAlert?'当前超出参考区间':'当前处于参考区间')+'。':'当前没有采集值。','单次采样不能代表连续稳定，更不能直接证明设备具备替代工艺资格。','由'+(vm.person?vm.person.name:'设备责任人')+'结合趋势、点检和工单要求复核，必要时暂停放行并通知质量与计划岗位。')},limitations:'快照截至12-07 16:00；排期按当前日期范围和状态筛选。缺完整节拍及良品台账，不推算OEE或真实设备收益。'};
  }
  /** 面板主题决定分析重点，所有数字取自打开时的范围快照。 */
  window.HangyuPanelAnalysisModel=function(context){var report=context.page==='overview'?overview(context):context.page==='factory'?factory(context):equipment(context);if(!report)return null;
    var topic=context.title,keys=context.page==='overview'?(/成本|毛利|利润/.test(topic)?['cost','target','cash']: /交付|在手/.test(topic)?['delivery','target','cash']:/回款|应收/.test(topic)?['cash','cost','delivery']:['target','cost','delivery','cash']):context.page==='factory'?(/保障|岗位|质量|安全/.test(topic)?['resources','delivery','cooperation']:/协同|交接/.test(topic)?['cooperation','delivery','cost']:/订单|工单|排程|任务/.test(topic)?['delivery','resources','cooperation']:['target','cost','resources','cooperation']):(/检修|维护/.test(topic)?['maintenance','delivery','current']:/排期|排程/.test(topic)?['delivery','maintenance','resources']:/曲线|产出|时长/.test(topic)?['history','current','delivery']:/采集|当前设备/.test(topic)?['current','history','maintenance']:['resources','delivery','history','maintenance']);
    return Object.assign({},report,{title:topic,charts:window.HangyuPanelAnalysisCharts?window.HangyuPanelAnalysisCharts(context):[],cards:keys.map(function(k){return report.cards[k];}),asOf:context.page==='overview'?'经营截至2026-12-07 / 财务结账至11月':'2026-12-07 16:00（北京时间）'});
  };
})();

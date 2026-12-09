/** 分析图表纯投影；复用驾驶舱数据和ChartSpec，不绘图、不请求接口、不混合金额与数量口径。 */
(function(){
  'use strict';
  var data=window.HangyuOperating;
  function chart(spec,note){return {spec:spec,note:note};}
  function bar(title,unit,labels,series){return {kind:'bar',title:title,unit:unit,stacked:false,compact:true,data:{labels:labels,series:series}};}
  /** 随面板重点选择两幅图，缺所选设备时仅展示本厂状态分布。 */
  window.HangyuPanelAnalysisCharts=function(context){
    if(context.page==='overview'){
      var vm=data.executive.select(context.scope,context.ids);if(!vm)return [];
      var revenue=chart(vm.charts.revenue,'财务结账至11月；12月为预测，同比使用同一收入范围。'),
        cost=chart(vm.charts.cost,'同收入规模预算与实际成本对照，金额单位为万元。'),
        delivery=chart(vm.charts.delivery,'按牵头工厂归属；已交付、正常待交与风险待交分列。'),
        cash=chart(bar('回款与逾期应收','万元',vm.plants.map(function(p){return p.name;}),[
          {name:'累计回款',values:vm.plants.map(function(p){return p.cash;})},
          {name:'逾期应收',values:vm.plants.map(function(p){return p.overdue;})}]),'回款为累计流量，逾期应收为余额，两者不相加。');
      return /成本|毛利|利润/.test(context.title)?[cost,revenue]:/回款|应收/.test(context.title)?[cash,delivery]:/交付/.test(context.title)?[delivery,revenue]:[revenue,cost];
    }
    if(context.page==='factory'){
      var f=data.manufacturing.select(context.factoryId);if(!f)return [];var p=f.profile,fin=data.executive.select(context.factoryId);
      var safeguards=chart(bar('当班运行保障','%', ['人员到岗','物料齐套','安全巡检'],[{name:'完成比例',values:[p.staffPlan?p.staffActual/p.staffPlan*100:0,p.kitTotal?p.kitReady/p.kitTotal*100:0,p.inspectionTotal?p.inspectionDone/p.inspectionTotal*100:0]}]),'按应到、应齐套、应巡检各自基数计算，比例不能合计。'),
        orders=data.orders.filter(function(o){return o.factories.includes(context.factoryId);}),
        progress=chart(bar('重点订单完成度','%',orders.map(function(o){return o.id;}),[{name:'订单完成度',values:orders.map(function(o){return o.progress;})}]),'重点订单范围；完成度不等于已交付数量比例。');
      return /保障|订单|工单|排程|协同|交接/.test(context.title)?[safeguards,progress]:[chart(fin.charts.revenue,'本厂营业收入，产值与收入分别统计。'),safeguards];
    }
    var e=data.equipmentDesk.select(context.factoryId,context.equipmentId,context.filter||'all',context.range||'week',context.taskId);if(!e)return [];
    var status=chart({kind:'donut',title:'本厂设备状态分布',unit:'台',items:[{name:'运行',value:e.counts.running},{name:'等待',value:e.counts.waiting},{name:'故障',value:e.counts.fault},{name:'检修',value:e.counts.maintenance},{name:'待命',value:e.counts.ready}]},'本厂全部设备状态，等待与技术故障分别统计。');
    if(!e.selected)return [status];
    var history=chart(e.history,'实际工时与计划工时；末日实际值截至16:00。'),output=chart(e.outputHistory,'设备归集产出；检测设备按完成检测件数统计。');
    if(/产出/.test(context.title))return [output,history].filter(function(c){return c.spec;});
    if(/曲线|时长/.test(context.title))return [history,output].filter(function(c){return c.spec;});
    if(/排期|排程|检修/.test(context.title)&&e.chart)return [chart(e.chart,'仅当前日期和筛选范围；高亮设备对应本次分析对象。'),history];
    return [status,history];
  };
})();

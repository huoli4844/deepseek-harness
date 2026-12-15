/** 厂长运营的纯投影：连接年度经营、排程、保障和跨厂交接；不依赖DOM或执行排产。 */
(function () {
  "use strict";
  var data=window.HangyuOperating,source=data.manufacturing;
  /** 风险仅依据明确业务状态，不从进度推断延期。 */
  function risk(value){return /受阻|缺料|待前序|故障|待验收|待人工|待恢复|待到货/.test(value);}
  /** 工厂视角范围固定，协同订单按参与关系去重。 */
  function select(id){
    var plant=data.factories.find(function(item){return item.id===id;}),profile=source.profiles[id];if(!plant||!profile)return null;
    var finance=data.executive.select(id),orders=data.orders.filter(function(item){return item.factories.includes(id);});
    var machines=data.equipment.filter(function(item){return item.factoryId===id;});
    var actual=machines.reduce(function(total,item){return total+item.output;},0);
    var tasks=profile.tasks.map(function(item){var work=data.workOrders.find(function(work){return work.id===item.workOrderId;});return Object.assign({},item,{work:work||null,risk:risk(item.state)});});
    var available=machines.filter(function(item){return !risk(item.status);}).length;
    var works=data.workOrders.filter(function(item){return item.factoryId===id;});
    var resources=[
      {id:"material",name:"物料齐套",value:profile.kitReady+" / "+profile.kitTotal,caption:"重点工单齐套",risk:profile.kitReady<profile.kitTotal,detail:profile.material,owner:"供应链 / 计划部"},
      {id:"equipment",name:"设备保障",value:available+" / "+machines.length,caption:"场景设备可开工",risk:available<machines.length,detail:machines.map(function(item){return item.name+"："+item.status;}).join("；"),owner:"设备部 / 生产部"},
      {id:"people",name:"岗位到岗",value:profile.staffActual+" / "+profile.staffPlan,caption:"当班应到岗位",risk:profile.staffActual<profile.staffPlan,detail:profile.people,owner:"班组长 / 人力保障"},
      {id:"quality",name:"质量与安全",value:profile.inspectionDone+" / "+profile.inspectionTotal,caption:"安全巡检完成",risk:profile.inspectionDone<profile.inspectionTotal,detail:profile.quality+"；"+profile.safety,owner:"质量部 / 安环负责人"},
    ];
    return {plant:plant,profile:profile,finance:finance,orders:orders,tasks:tasks,machines:machines,resources:resources,actual:actual,ops:profile.ops||null,works:works,shiftCompletion:actual/profile.shiftPlan*100,available:available,annualCompletion:plant.actual/plant.target*100,annualGap:Math.max(0,plant.target-plant.forecast),quality:data.executive.plants.find(function(item){return item.id===id;}).quality,
      transfers:source.transfers.filter(function(item){return item.from===id||item.to===id;}).map(function(item){return Object.assign({},item,{direction:item.from===id?"发往":"来自",peer:data.factories.find(function(plant){return plant.id===(item.from===id?item.to:item.from);}).name});}),
      gantt:{kind:"gantt",title:plant.name+"未来七天生产排程",tasks:tasks.map(function(item){return {name:item.label,start:item.start,end:item.end,group:item.state,tone:item.risk?'warning':/计划|支援/.test(item.state)?'planned':'normal'};})},
      revenue:finance.charts.revenue};
  }
  /** 仅比较相邻完整日，按用电量变化的绝对值定位需要核对产量的日期。 */
  function energyReview(id){
    var peers=data.factories.map(function(plant){
      var ops=source.profiles[plant.id].ops,values=ops.equipment.energy;
      return {plant:plant,values:values,production:ops.production,value:values.reduce(function(a,b){return a+b;},0)};
    });
    var largest=null,local=null;
    peers.forEach(function(item){
      var output=item.production.actual;
      for(var i=1;i<item.values.length-1;i++){
        var change={plant:item.plant,index:i,power:item.values[i]-item.values[i-1],output:output[i]-output[i-1]};
        if(!largest||Math.abs(change.power)>Math.abs(largest.power))largest=change;
        if(item.plant.id===id&&(!local||Math.abs(change.power)>Math.abs(local.power)))local=change;
      }
    });
    return {peers:peers,largest:largest,local:local};
  }
  source.energyReview=energyReview;
  source.select=select;
})();

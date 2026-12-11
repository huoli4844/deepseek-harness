/** CEO 总览的纯投影：汇总收入、订单、现金、交付、质量、组织与风险；不依赖 DOM、接口或其他页面统计。 */
(function () {
  "use strict";
  var source = window.HangyuOperating.executive;
  var days = Math.round(source.closedMonth * 365 / 12);
  /** 金额按相同范围求和，不把协同参与次数当作收入。 */
  function sum(plants, key) { return plants.reduce(function(total, plant) { return total + plant[key]; }, 0); }
  /** 比率按业务量加权，避免小厂与集团简单平均后失真。 */
  function weighted(plants, key, basis) { var total=sum(plants,basis); return total?plants.reduce(function(value,plant){return value+plant[key]*plant[basis];},0)/total:0; }
  /** 成本保留十分之一万元精度，避免浮点尾差。 */
  function money(value) { return Math.round(value*10)/10; }
  /** 同比必须比较相同月份，全年预测只与上一完整年度比较。 */
  function compare(current,previous) { return {previous:previous,delta:money(current-previous),rate:previous>0?(current-previous)/previous*100:null}; }
  /** 成本只统计已结转营业成本，不另加已含的返工损失。 */
  function cost(plant,key) { return money(plant.costs[key].reduce(function(total,value){return total+value;},0)); }
  /** 成本事项标明最大的偏差来源及管理责任。 */
  function costDecision(plants,variance) {
    var ranked=plants.slice().sort(function(a,b){return cost(b,"actual")-cost(b,"budget")-cost(a,"actual")+cost(a,"budget");});
    var plant=ranked[0],index=0;
    plant.costs.actual.forEach(function(value,i){if(value-plant.costs.budget[i]>plant.costs.actual[index]-plant.costs.budget[index])index=i;});
    return {id:"cost",tag:"成本管控",status:variance>0?"待纠偏方案":"持续跟踪",title:variance>0?"成本偏差正在压缩毛利空间":"成本低于预算，持续检查交付质量",impact:"同收入规模预算偏差 "+(variance>0?"超支 ":"节约 ")+Math.abs(variance).toLocaleString("zh-CN")+" 万元；"+plant.name+"重点关注"+source.costLabels[index],action:"复核材料价差、外协与返工归集，明确成本纠偏措施；返工已含成本，不重复扣减",owner:plant.name+"厂长 / 财务与采购负责人",deadline:"12 月 09 日"};
  }
  /** 整数分配保留最后一期尾差，使月度合计严格等于累计收入。 */
  function monthly(plant) {
    var denominator=plant.weights.reduce(function(total,value){return total+value;},0), allocated=0;
    return plant.weights.map(function(value,index){var result=index===plant.weights.length-1?plant.actual-allocated:Math.round(plant.actual*value/denominator);allocated+=result;return result;});
  }
  /** 健康度统一折算为 0—100，避免单项异常被平均值掩盖。 */
  function clamp(value) { return Math.max(0, Math.min(100, value)); }
  /** 风险评分与等级口径只在此处定义，界面和筛选复用同一规则。 */
  function riskLevel(score) { return score>=15?"high":score>=8?"mid":"low"; }
  /** 所选范围生成四幅受控图表、经营指标和管理关注。 */
  function select(id,visibleIds) {
    var included=source.plants.filter(function(plant){return !visibleIds||visibleIds.includes(plant.id);});
    var plants=id==="all"?included:included.filter(function(plant){return plant.id===id;});
    if(!plants.length)return null;
    var target=sum(plants,"target"),actual=sum(plants,"actual"),forecast=sum(plants,"forecast");
    var costActual=money(plants.reduce(function(total,plant){return total+cost(plant,"actual");},0));
    var costBudget=money(plants.reduce(function(total,plant){return total+cost(plant,"budget");},0));
    var variance=money(costActual-costBudget),gross=money(actual-costActual);
    var months=Array.from({length:12},function(_,index){return (index+1)+"月";});
    var history=months.map(function(_,index){return index<11?plants.reduce(function(total,plant){return total+monthly(plant)[index];},0):0;});
    var budget=months.map(function(_,index){return index<11?Math.round(target/12):target-Math.round(target/12)*11;});
    var prior=months.map(function(_,index){return plants.reduce(function(total,plant){return total+plant.priorRevenue[index];},0);});
    var priorYtd=prior.slice(0,source.closedMonth).reduce(function(total,value){return total+value;},0);
    var priorYear=prior.reduce(function(total,value){return total+value;},0);
    var due=[0,1,2].map(function(index){return plants.reduce(function(total,plant){return total+plant.deliveryPlan[index];},0);});
    var done=[0,1,2].map(function(index){return plants.reduce(function(total,plant){return total+plant.deliveryDone[index];},0);});
    var risk=[0,1,2].map(function(index){return plants.reduce(function(total,plant){return total+plant.deliveryRisk[index];},0);});
    var intake=sum(plants,"intake"),receivable=sum(plants,"receivable"),inventory=sum(plants,"inventory"),payables=sum(plants,"payables");
    var inventoryTurns=inventory?costActual/inventory:0;
    var cashCycle=actual&&costActual?receivable/actual*days+inventory/costActual*days-payables/costActual*days:0;
    return {id:id,name:id==="all"?"全局":plants[0].name+"工厂",plants:plants,target:target,actual:actual,forecast:forecast,gap:Math.max(0,target-forecast),costActual:costActual,costBudget:costBudget,costVariance:variance,gross:gross,margin:gross/actual*100,cash:sum(plants,"cash"),cashTarget:sum(plants,"cashTarget"),overdue:sum(plants,"overdue"),backlog:sum(plants,"backlog"),rework:sum(plants,"rework"),risk:risk[0],
      intake:intake,bookToBill:actual?intake/actual:0,otd:weighted(plants,"delivery","actual"),supplierOtd:weighted(plants,"supplierOtd","intake"),quality:weighted(plants,"quality","actual"),attrition:weighted(plants,"attrition","headcount"),receivable:receivable,inventory:inventory,payables:payables,headcount:sum(plants,"headcount"),keyGap:sum(plants,"keyGap"),safety:sum(plants,"safety"),top2Share:id==="all"?source.customers[0].share+source.customers[1].share:plants[0].top2Share,inventoryTurns:inventoryTurns,cashCycle:cashCycle,overdueRate:receivable?sum(plants,"overdue")/receivable*100:0,cashRate:sum(plants,"cash")/sum(plants,"cashTarget")*100,
      ytdComparison:compare(actual,priorYtd),forecastComparison:compare(forecast,priorYear),
      costDetails:id==="all"?plants.map(function(plant){return {name:plant.name,variance:money(cost(plant,"actual")-cost(plant,"budget"))};}):source.costLabels.map(function(name,index){return {name:name,share:plants[0].costs.actual[index]/costActual*100};}),
      decisions:source.decisions.filter(function(item){return item.id!=="cash"&&item.plants.every(function(key){return included.some(function(plant){return plant.id===key;});})&&(id==="all"||item.plants.includes(id));}).concat([costDecision(plants,variance)]),
      charts:{
        revenue:{kind:"combo",compact:true,title:"营业收入往年趋势与全年预测",unit:"万元",lineSeries:["月度预算","2025年同期"],data:{labels:months,series:[{name:"已结账收入",values:history},{name:"12月预测",values:months.map(function(_,index){return index===11?forecast-actual:0;})},{name:"月度预算",values:budget},{name:"2025年同期",values:prior}]}},
        contribution:{kind:"bar",compact:true,title:id==="all"?"工厂收入与毛利贡献":"本厂收入与毛利贡献",unit:"万元",stacked:false,data:{labels:plants.map(function(plant){return plant.name;}),series:[{name:"营业收入",values:plants.map(function(plant){return plant.actual;})},{name:"毛利额",values:plants.map(function(plant){return money(plant.actual-cost(plant,"actual"));})}]}},
        delivery:{kind:"bar",compact:true,title:"未来三个月交付压力",unit:"万元",stacked:true,data:{labels:["2026年12月","2027年1月","2027年2月"],series:[{name:"已交付",values:done},{name:"正常待交",values:due.map(function(value,index){return value-done[index]-risk[index];})},{name:"风险待交",values:risk}]}},
        cost:{kind:"bar",compact:true,title:id==="all"?"工厂营业成本与预算":"本厂营业成本结构与预算",unit:"万元",stacked:false,data:{labels:id==="all"?plants.map(function(plant){return plant.name;}):source.costLabels,series:[{name:"同收入规模预算",values:id==="all"?plants.map(function(plant){return cost(plant,"budget");}):plants[0].costs.budget},{name:"实际营业成本",values:id==="all"?plants.map(function(plant){return cost(plant,"actual");}):plants[0].costs.actual}]}}
      }};
  }
  /** 风险只按所选工厂范围过滤，集团级风险始终纳入；评分与健康度复用经营投影。 */
  function riskView(id,visibleIds) {
    var vm=select(id,visibleIds);if(!vm)return null;
    var scope=vm.plants.map(function(plant){return plant.id;});
    var risks=source.risks.filter(function(item){return !item.plants.length||item.plants.some(function(key){return scope.includes(key);});}).map(function(item){return Object.assign({},item,{score:item.probability*item.impact,level:riskLevel(item.probability*item.impact)});}).sort(function(a,b){return b.score-a.score||b.exposure-a.exposure;});
    var counts={total:risks.length,high:0,mid:0,low:0,pending:0,active:0,mitigated:0,tracking:0,monthNew:0,exposure:0};
    risks.forEach(function(item){counts[item.level]++;counts[item.status==="待处置"?"pending":item.status==="处置中"?"active":item.status==="已缓解"?"mitigated":"tracking"]++;if(item.created===source.asOf.slice(0,7))counts.monthNew++;counts.exposure+=item.exposure;});
    var matrix=[];
    for(var probability=5;probability>=1;probability--){for(var impact=1;impact<=5;impact++){var score=probability*impact;matrix.push({probability:probability,impact:impact,score:score,level:riskLevel(score),count:risks.filter(function(item){return item.probability===probability&&item.impact===impact;}).length});}}
    var health=[
      {key:"growth",name:"增长",score:clamp(vm.forecast/vm.target*100),note:"全年预测 / 年度目标"},
      {key:"profit",name:"盈利",score:clamp(vm.margin/source.marginTarget*100),note:"毛利率 / 目标 "+source.marginTarget+"%"},
      {key:"delivery",name:"交付",score:clamp(vm.otd/source.deliveryTarget*100),note:"准时交付 / 目标 "+source.deliveryTarget+"%"},
      {key:"cash",name:"现金",score:clamp(vm.cashRate),note:"回款 / 回款目标"},
      {key:"quality",name:"质量",score:clamp(vm.quality/source.qualityTarget*100),note:"合格率 / 目标 "+source.qualityTarget+"%"},
      {key:"org",name:"组织",score:clamp(100-vm.attrition*4-vm.keyGap*1.5-vm.safety*2.5),note:"流失率 · 关键岗位 · 安全"}
    ];
    var healthScore=health.reduce(function(total,item){return total+item.score;},0)/health.length;
    return {id:id,name:vm.name,scope:scope,plants:vm.plants,risks:risks,counts:counts,matrix:matrix,trend:source.riskTrend,health:health,healthScore:Math.round(healthScore),weakest:health.slice().sort(function(a,b){return a.score-b.score;})[0],customers:id==="all"?source.customers:null,asOf:source.asOf};
  }
  source.riskLevel=riskLevel;
  source.select=select;
  source.riskView=riskView;
})();

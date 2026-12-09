/** CEO 经营驾驶舱的独立仿真财务场景；不复用产值作为收入，不请求生产系统。 */
(function () {
  "use strict";
  var plants = [
    {id:"hefei",name:"合肥",target:42000,actual:33200,forecast:40200,margin:18.2,load:86,delivery:94.2,quality:98.4,rework:86,receivable:2400,overdue:360,cashTarget:31000,cash:28400,backlog:20000,deliveryPlan:[7200,5800,4600],deliveryDone:[900,0,0],deliveryRisk:[1200,400,200],weights:[7,7,9,8,10,9,10,9,9,10,12]},
    {id:"tianjin",name:"天津",target:30000,actual:25100,forecast:30600,margin:21.5,load:78,delivery:97.8,quality:99.1,rework:34,receivable:1600,overdue:120,cashTarget:24000,cash:23200,backlog:14500,deliveryPlan:[5400,4200,3500],deliveryDone:[600,0,0],deliveryRisk:[300,200,100],weights:[8,8,9,8,9,9,9,10,9,10,11]},
    {id:"nanchang",name:"南昌",target:26000,actual:20900,forecast:24800,margin:16.8,load:82,delivery:91.6,quality:97.9,rework:112,receivable:1900,overdue:420,cashTarget:20000,cash:17400,backlog:12800,deliveryPlan:[4600,3900,2900],deliveryDone:[400,0,0],deliveryRisk:[900,600,300],weights:[8,7,8,9,9,10,9,10,9,10,11]},
    {id:"luan",name:"六安",target:22000,actual:16400,forecast:20100,margin:14.2,load:94,delivery:88.5,quality:96.8,rework:168,receivable:1700,overdue:510,cashTarget:16000,cash:13100,backlog:11000,deliveryPlan:[3800,3300,2500],deliveryDone:[300,0,0],deliveryRisk:[1400,700,400],weights:[9,8,8,9,9,9,10,9,10,10,9]},
  ];
  var costPlans = {
    hefei:{actual:[18500,3400,3257.6,2000],budget:[18200,3300,3260,1800]},
    tianjin:{actual:[12900,2800,2703.5,1300],budget:[13000,2900,2780,1400]},
    nanchang:{actual:[11800,2300,2088.8,1200],budget:[11300,2300,2120,1000]},
    luan:{actual:[9200,1850,1921.2,1100],budget:[8700,1800,1820,800]},
  };
  var priorRevenue = {
    hefei:[2400,2200,2700,2600,2800,2900,3000,2900,3100,3200,3200,7000],
    tianjin:[1800,1600,2000,2000,2100,2200,2200,2300,2400,2400,2500,5000],
    nanchang:[1700,1600,1800,1800,1900,2000,2000,2100,2100,2200,2300,4500],
    luan:[1500,1300,1500,1500,1600,1700,1700,1700,1800,1800,1900,4000],
  };
  plants.forEach(function(plant){plant.costs=costPlans[plant.id];plant.priorRevenue=priorRevenue[plant.id];});
  var decisions = [
    {id:"capacity",plants:["hefei","luan","tianjin"],tag:"交付保障",title:"六安瓶颈正在传导到合肥后序",impact:"12 月风险交付额 1,400 万元；影响跨厂批次衔接",action:"复核替代炉次与质量放行条件，锁定协同交接窗口",owner:"六安厂长 / 合肥生产负责人",deadline:"12 月 08 日",status:"待方案确认"},
    {id:"material",plants:["nanchang","tianjin"],tag:"物料保障",title:"南昌补料窗口决定本月交付兑现",impact:"12 月风险交付额 900 万元；成形与配套计划受阻",action:"确认供应商到货承诺，按客户交期重排保障顺序",owner:"南昌厂长 / 供应链负责人",deadline:"12 月 09 日",status:"待到货承诺"},
    {id:"cash",plants:["hefei","tianjin","nanchang","luan"],tag:"现金回收",title:"逾期应收需要逐厂明确回收承诺",impact:"四厂逾期应收 1,410 万元；六安、南昌合计 930 万元",action:"财务与销售核对客户付款节点，形成逐笔回收安排",owner:"财务负责人 / 各厂经营负责人",deadline:"12 月 10 日",status:"待回收安排"},
  ];
  window.HangyuOperating.executive = {kind:"simulation",year:2026,asOf:"2026-12-07",closedMonth:11,financialDate:"2026-11-30",marginTarget:20,deliveryTarget:96,qualityTarget:98.5,costLabels:["直接材料","直接人工","制造费用","外协成本"],plants:plants,decisions:decisions};
})();

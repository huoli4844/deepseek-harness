/** 设备台纯投影：设备状态、计划占用、采集与检修相互关联；不访问DOM或执行调度。 */
(function(){
  'use strict';
  var data=window.HangyuOperating,source=data.equipmentDesk;
  /** 待料/前序归入生产等待，不等同于设备故障。 */
  function category(status){return /故障/.test(status)?'fault':/保养|检修/.test(status)?'maintenance':/待前序|缺料|换型/.test(status)?'waiting':/运行/.test(status)?'running':'ready';}
  function overlap(a,b){return Date.parse(a.start)<Date.parse(b.end)&&Date.parse(b.start)<Date.parse(a.end);}
  function hour(value){return (Math.round(value*10)/10).toFixed(1);}
  /** 工厂、状态与当前选中设备共同决定矩阵范围；检修和排程保留独立时点。 */
  source.select=function(factoryId,selectedId,filter,range,taskId){
    var plant=data.factories.find(function(item){return item.id===factoryId;});if(!plant)return null;
    var all=source.machines.filter(function(item){return item.factoryId===factoryId;}).map(function(item){return Object.assign({},item,{category:category(item.status)});});
    var machines=all.filter(function(item){return !filter||filter==='all'||item.category===filter;});
    var selected=machines.find(function(item){return item.id===selectedId;})||machines[0]||null;
    var left='2026-12-07T00:00:00+08:00',right=range==='today'?'2026-12-08T00:00:00+08:00':'2026-12-14T00:00:00+08:00';
    var tasks=source.tasks.filter(function(item){return machines.some(function(machine){return machine.id===item.equipmentId;})&&Date.parse(item.start)<Date.parse(right)&&Date.parse(item.end)>Date.parse(left);});
    var conflicts=[];
    tasks.filter(function(item){return item.kind==='maintenance';}).forEach(function(item){tasks.filter(function(task){return task.kind==='production'&&task.equipmentId===item.equipmentId&&overlap(task,item);}).forEach(function(task){conflicts.push({equipmentId:item.equipmentId,maintenanceId:item.id,taskId:task.id});});});
    var work=selected&&data.workOrders.find(function(item){return item.id===selected.workOrderId;});
    var order=work&&data.orders.find(function(item){return item.id===work.orderId;});
    var person=selected&&data.people.find(function(item){return item.id===selected.personId;});
    var maintenance=source.maintenance.filter(function(item){return selected&&item.equipmentId===selected.id;}).map(function(item){return Object.assign({},item,{duration:hour((Date.parse(item.end)-Date.parse(item.start))/3600000),overlap:conflicts.some(function(conflict){return conflict.maintenanceId===item.id;})});});
    var selectedTasks=tasks.filter(function(item){return selected&&item.equipmentId===selected.id;});
    var task=selectedTasks.find(function(item){return item.id===taskId;})||selectedTasks[0]||null;
    var alternatives=selected&&selected.id==='EQ-LA-01'?all.filter(function(item){return item.id==='EQ-LA-02';}):[];
    var groups=Array.from(new Set(all.map(function(item){return item.zone;}))).map(function(zone){return {name:zone,items:all.filter(function(item){return item.zone===zone;}).map(function(item,index){return Object.assign({},item,{number:String(index+1).padStart(2,'0'),visible:machines.some(function(machine){return machine.id===item.id;})});})};});
    return {plant:plant,plants:data.factories,groups:groups,all:all,machines:machines,selected:selected,task:task,tasks:tasks,selectedTasks:selectedTasks,maintenance:maintenance,person:person||null,order:order||null,work:work||null,alternatives:alternatives,conflicts:conflicts,
      counts:{total:all.length,running:all.filter(function(item){return item.category==='running';}).length,fault:all.filter(function(item){return item.category==='fault';}).length,maintenance:all.filter(function(item){return item.category==='maintenance';}).length,waiting:all.filter(function(item){return item.category==='waiting';}).length,ready:all.filter(function(item){return item.category==='ready';}).length},
      telemetryAlert:!!selected&&(selected.metric.value<selected.metric.min||selected.metric.value>selected.metric.max),
      outputTotal:selected?selected.outputHistory.reduce(function(sum,item){return sum+item.output;},0):null,
      outputHistory:selected&&selected.outputHistory.length?{kind:'combo',compact:true,lineSeries:['当日产出'],title:selected.name+'历史产出曲线',unit:'件',data:{labels:selected.outputHistory.map(function(item){return item.date.slice(5);}),series:[{name:'当日产出',values:selected.outputHistory.map(function(item){return item.output;})}]}}:null,
      history:selected?{kind:'combo',compact:true,lineSeries:['实际运行','计划工时'],title:selected.name+'历史工作曲线',unit:'小时',data:{labels:selected.history.map(function(item){return item.date.slice(5);}),series:[{name:'实际运行',values:selected.history.map(function(item){return item.actual;})},{name:'计划工时',values:selected.history.map(function(item){return item.planned;})}]}}:null,
      chart:tasks.length?{kind:'gantt',title:plant.name+(range==='today'?'当日设备排期':'七天设备排期'),tasks:tasks.map(function(item){var machine=all.find(function(entry){return entry.id===item.equipmentId;});return {name:item.label,lane:machine.code,focused:!!selected&&item.equipmentId===selected.id,selected:!!task&&item.id===task.id,group:item.state+' / '+item.reason,start:Date.parse(item.start)<Date.parse(left)?left:item.start,end:Date.parse(item.end)>Date.parse(right)?right:item.end,tone:item.kind==='maintenance'?'planned':/受阻|待前序|缺料|待人工|待完工/.test(item.state)?'warning':'normal'};})}:null,
      trend:selected?{kind:'combo',compact:true,lineSeries:[selected.metric.label],title:selected.name+'采集趋势',unit:selected.metric.unit,data:{labels:['15:50','15:55','16:00'],series:[{name:selected.metric.label,values:selected.metric.samples}]}}:null};
  };
})();

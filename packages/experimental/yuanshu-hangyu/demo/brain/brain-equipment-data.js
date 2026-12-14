/** 设备运行台的独立原型数据源；补充采集、维保和辅助资源，不改写共享订单或生产状态。 */
(function(){
  'use strict';
  var data=window.HangyuOperating;
  var extras={
    hefei:[['MC-018','立式加工中心','精加工二单元','运行',6.4,156],['TC-006','数控车削单元','精加工二单元','换型',5.8,92],['GR-003','精密磨削单元','精加工二单元','保养中',3.1,64],['AGV-02','线边配送单元','物流保障','待命',4.6,0]],
    tianjin:[['CNC-08','数控加工单元','配套加工','运行',6.9,132],['CMM-02','精密测量单元','质量检测','运行',6.5,88],['CL-02','零件清洗单元','配套加工','保养中',3.5,76],['AGV-03','线边配送单元','物流保障','待命',4.2,0]],
    nanchang:[['PR-006','精密冲压单元','成形二单元','运行',6.1,140],['TR-003','切边修整单元','成形二单元','换型',5.2,80],['AC-02','压空保障单元','动力保障','保养中',3.8,0],['AGV-04','线边配送单元','物流保障','待命',3.2,0]],
    luan:[['HT-04','批次回火单元','热处理二单元','运行',6.3,108],['WT-02','工件清洗单元','热处理二单元','运行',6.1,92],['CL-03','冷却循环单元','动力保障','保养中',3.4,0],['AGV-05','炉区转运单元','物流保障','待命',3.6,0]]
  };
  var settings={
    'EQ-HF-01':['精加工一单元','主轴负载','%',0,[12,6,0],0,85,'主轴空闲，等待前序批次','2026-12-12','润滑与几何精度点检'],
    'EQ-HF-02':['终检单元','测量室温度','℃',20.3,[20.1,20.2,20.3],19,21,'恒温条件满足终检要求','2026-12-11','测头校准与导轨清洁'],
    'EQ-TJ-01':['配套加工','主轴负载','%',71,[66,68,71],0,85,'按配套工单加工','2026-12-12','润滑与刀库检查'],
    'EQ-TJ-02':['质量检测','检测节拍','秒',43,[45,44,43],35,50,'配套检测按期执行','2026-12-11','检测工装校准'],
    'EQ-NC-01':['成形一单元','液压压力','MPa',0,[3,1,0],0,18,'缺料待机，不属于设备故障','2026-12-13','液压回路与防护点检'],
    'EQ-NC-02':['支援加工','主轴负载','%',0,[10,5,0],0,85,'设备可调配，尚未分配生产工单','2026-12-11','支援前精度复核'],
    'EQ-LA-01':['热处理一单元','炉温','℃',808,[807,809,808],795,805,'温控偏差，试炉报告待验收','2026-12-07','温控校准与试炉验收'],
    'EQ-LA-02':['热处理一单元','炉温','℃',28,[30,29,28],0,40,'备用冷炉，替代窗口待人工确认','2026-12-11','备用炉热电偶检查']
  };
  var machines=[],maintenance=[];
  var codes={'EQ-HF-02':'CMM-01','EQ-TJ-01':'MC-TJ-01','EQ-TJ-02':'QC-TJ-02','EQ-NC-01':'PR-NC-01','EQ-NC-02':'MC-NC-02'};
  function time(day,hour){return day+'T'+hour+':00+08:00';}
  data.factories.forEach(function(plant){
    data.equipment.filter(function(item){return item.factoryId===plant.id;}).forEach(function(item){
      var s=settings[item.id];
      machines.push(Object.assign({},item,{code:codes[item.id]||item.name.split(' ')[0],zone:s[0],metric:{label:s[1],unit:s[2],value:s[3],samples:s[4],min:s[5],max:s[6],note:s[7]},ownerId:item.personId}));
      maintenance.push({id:'MT-'+item.id,equipmentId:item.id,title:s[9],start:time(s[8],item.id==='EQ-LA-01'?'14:00':'12:00'),end:time(s[8],item.id==='EQ-LA-01'?'17:00':'13:00'),state:item.id==='EQ-LA-01'?'待质量验收':'计划待复核',kind:item.id==='EQ-LA-01'?'故障恢复':'日常检修',owner:item.id==='EQ-LA-01'?'孙强 / 质量负责人':plant.name+'设备工程师',condition:item.id==='EQ-LA-01'?'试炉合格且质量签收后恢复；当前未放行':'核对工单窗口、备件与岗位资质后执行'});
    });
    extras[plant.id].forEach(function(row,index){
      var id='EQ-'+plant.id.toUpperCase()+'-A'+index;
      var value=index===0?68:index===1?32:index===2?0:24;
      machines.push({id:id,code:row[0],name:row[0]+' '+row[1],factoryId:plant.id,zone:row[2],status:row[3],hours:row[4],plannedHours:8,output:row[5],workOrderId:null,personId:null,ownerId:null,reason:index===2?'日常检修进行中，待完工点检':index===3?'等待线边配送任务':index===1?'核对首件与工装后接续生产':'按本单元批次计划运行',metric:{label:index===3?'电池电量':'设备负载',unit:'%',value:value,samples:[Math.max(0,value-5),Math.max(0,value-2),value],min:0,max:85,note:index===2?'保养期间动力隔离':'采集值处于当前工况范围'}});
      maintenance.push({id:'MT-'+id,equipmentId:id,title:index===3?'电池与制动检查':index===2?'润滑清洁与安全点检':'例行精度与防护点检',start:time(index===2?'2026-12-07':'2026-12-09',index===2?'15:00':'12:00'),end:time(index===2?'2026-12-07':'2026-12-09',index===2?'17:00':'13:00'),state:index===2?'检修中':'计划待复核',kind:'日常检修',owner:plant.name+'设备保障班组',condition:'点检记录完整、质量和安全复核后交回生产'});
    });
  });
  var tasks=[];
  Object.keys(data.manufacturing.profiles).forEach(function(id){
    data.manufacturing.profiles[id].tasks.forEach(function(item){
      if(item.state==='计划保养'||item.id==='LA-02')return;
      tasks.push({id:item.id,equipmentId:item.equipmentId,workOrderId:item.workOrderId||null,label:item.label,start:time(item.start,'08:00'),end:time(item.end,'20:00'),state:item.state,reason:item.reason,kind:'production',confirmed:item.state!=='待人工确认'});
    });
    machines.filter(function(item){return item.factoryId===id&&item.id.includes('-A');}).forEach(function(machine,index){
      tasks.push({id:'PLAN-'+machine.id,equipmentId:machine.id,workOrderId:null,label:index===2?'检修后待排确认':index===3?'线边周转保障':'本单元批次计划',start:time(index===2?'2026-12-08':'2026-12-07','08:00'),end:time('2026-12-13','20:00'),state:index===2?'待完工复核':'计划占用',reason:machine.reason,kind:'production',confirmed:index!==2});
    });
  });
  maintenance.forEach(function(item){tasks.push({id:item.id,equipmentId:item.equipmentId,workOrderId:null,label:item.title,start:item.start,end:item.end,state:item.state,reason:item.condition,kind:'maintenance',confirmed:false});});
  var historyPatterns={hefei:[7.1,7.4,6.9,7.2,6.6,7.0],tianjin:[7.2,7.6,7.5,7.1,7.4,7.3],nanchang:[6.8,7.0,6.7,6.1,5.8,5.2],luan:[7.2,6.9,6.4,5.8,5.1,4.6]};
  machines.forEach(function(machine,index){
    machine.history=historyPatterns[machine.factoryId].map(function(value,day){return {date:'2026-12-0'+(day+1),planned:machine.plannedHours,actual:Math.round(Math.max(0,value-(index%6)*.3)*10)/10};});
    machine.history.push({date:'2026-12-07',planned:machine.plannedHours,actual:machine.hours});
    var outputPattern=machine.factoryId==='luan'?[1.32,1.25,1.18,1.1,.96,.88]:machine.factoryId==='nanchang'?[1.28,1.2,1.15,1.08,.92,.85]:[1.05,1.12,.98,1.08,1.02,1.1];
    machine.outputHistory=machine.output>0?outputPattern.map(function(ratio,day){return {date:'2026-12-0'+(day+1),output:Math.round(machine.output*ratio)};}).concat([{date:'2026-12-07',output:machine.output}]):[];
  });
  data.equipmentDesk={kind:'simulation',asOf:'2026-12-07 16:00',maintenanceAsOf:'2026-12-07 15:45',machines:machines,maintenance:maintenance,tasks:tasks};
})();

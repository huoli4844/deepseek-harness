/** 老板运营演示的统一事实集：年度、订单、资源与成果相互引用；全部为独立仿真数据。 */
(function () {
  "use strict";
  var factories=[
    {id:"hefei",name:"合肥",target:4200,actual:3460,forecast:4080,load:86},
    {id:"tianjin",name:"天津",target:3000,actual:2490,forecast:3020,load:78},
    {id:"nanchang",name:"南昌",target:2600,actual:2130,forecast:2480,load:82},
    {id:"luan",name:"六安",target:2200,actual:1720,forecast:2020,load:94},
  ];
  var orders=[
    {id:"HY-025",name:"新能源壳体协同订单",amount:480,progress:76,status:"交付风险",due:"2026-12-12",lead:"hefei",factories:["hefei","luan","tianjin"],workOrders:["WO-025-A","WO-025-B","WO-025-C"],customer:"华东整车客户",quantity:1200,delivered:720},
    {id:"HY-018",name:"精密支承组件",amount:320,progress:92,status:"正常",due:"2026-12-10",lead:"hefei",factories:["hefei"],workOrders:["WO-018-A"],customer:"动力系统客户",quantity:800,delivered:640},
    {id:"HY-021",name:"电驱结构件",amount:260,progress:58,status:"物料受阻",due:"2026-12-16",lead:"nanchang",factories:["nanchang","tianjin"],workOrders:["WO-021-A","WO-021-B"],customer:"华南整车客户",quantity:1600,delivered:0},
    {id:"HY-023",name:"转向连接组件",amount:180,progress:84,status:"正常",due:"2026-12-14",lead:"tianjin",factories:["tianjin"],workOrders:["WO-023-A"],customer:"底盘系统客户",quantity:600,delivered:300},
  ];
  var workOrders=[
    {id:"WO-025-A",orderId:"HY-025",factoryId:"luan",departmentId:"luan-production",lineId:"LN-LA-01",equipmentId:"EQ-LA-01",personId:"P-LA-01",name:"壳体热处理",progress:68,status:"设备受阻",result:"完成 816 / 1,200 件，待恢复炉次"},
    {id:"WO-025-B",orderId:"HY-025",factoryId:"hefei",departmentId:"hefei-production",lineId:"LN-HF-01",equipmentId:"EQ-HF-01",personId:"P-HF-01",name:"壳体精加工",progress:81,status:"待前序交接",result:"已加工 972 件，等待六安后续批次"},
    {id:"WO-025-C",orderId:"HY-025",factoryId:"tianjin",departmentId:"tianjin-quality",lineId:"LN-TJ-02",equipmentId:"EQ-TJ-02",personId:"P-TJ-02",name:"配套检测",progress:88,status:"正常",result:"检验完成 1,056 件，记录已复核"},
    {id:"WO-018-A",orderId:"HY-018",factoryId:"hefei",departmentId:"hefei-quality",lineId:"LN-HF-02",equipmentId:"EQ-HF-02",personId:"P-HF-02",name:"终检与放行",progress:92,status:"正常",result:"736 件检验通过，放行记录待签收"},
    {id:"WO-021-A",orderId:"HY-021",factoryId:"nanchang",departmentId:"nanchang-production",lineId:"LN-NC-01",equipmentId:"EQ-NC-01",personId:"P-NC-01",name:"结构件成形",progress:58,status:"缺料等待",result:"完成 928 件，后续坯料待到货"},
    {id:"WO-021-B",orderId:"HY-021",factoryId:"tianjin",departmentId:"tianjin-production",lineId:"LN-TJ-01",equipmentId:"EQ-TJ-01",personId:"P-TJ-01",name:"配套件加工",progress:74,status:"正常",result:"完成 1,184 件，等待协同总成"},
    {id:"WO-023-A",orderId:"HY-023",factoryId:"tianjin",departmentId:"tianjin-production",lineId:"LN-TJ-01",equipmentId:"EQ-TJ-01",personId:"P-TJ-01",name:"连接件精整",progress:84,status:"正常",result:"完成 504 件，按班次交接"},
  ];
  var equipment=[
    {id:"EQ-HF-01",name:"MC-017 五轴加工中心",factoryId:"hefei",lineId:"LN-HF-01",personId:"P-HF-01",workOrderId:"WO-025-B",status:"待前序",hours:6.8,plannedHours:8,output:184,reason:"等待六安热处理批次"},
    {id:"EQ-HF-02",name:"三坐标检测单元",factoryId:"hefei",lineId:"LN-HF-02",personId:"P-HF-02",workOrderId:"WO-018-A",status:"运行",hours:7.2,plannedHours:8,output:96,reason:"按计划完成终检"},
    {id:"EQ-TJ-01",name:"精整加工中心",factoryId:"tianjin",lineId:"LN-TJ-01",personId:"P-TJ-01",workOrderId:"WO-021-B",status:"运行",hours:7.1,plannedHours:8,output:168,reason:"配套任务执行中"},
    {id:"EQ-TJ-02",name:"配套检测台",factoryId:"tianjin",lineId:"LN-TJ-02",personId:"P-TJ-02",workOrderId:"WO-025-C",status:"运行",hours:7.4,plannedHours:8,output:120,reason:"协同检验按期"},
    {id:"EQ-NC-01",name:"结构件成形机",factoryId:"nanchang",lineId:"LN-NC-01",personId:"P-NC-01",workOrderId:"WO-021-A",status:"缺料待机",hours:4.5,plannedHours:8,output:112,reason:"坯料供应延迟，待采购回执"},
    {id:"EQ-NC-02",name:"备用加工单元",factoryId:"nanchang",lineId:"LN-NC-02",personId:"P-NC-02",workOrderId:null,status:"可调配",hours:2,plannedHours:8,output:40,reason:"可承接已完成资质匹配的加工任务"},
    {id:"EQ-LA-01",name:"HT-02 热处理炉",factoryId:"luan",lineId:"LN-LA-01",personId:"P-LA-01",workOrderId:"WO-025-A",status:"故障检查",hours:4.2,plannedHours:8,output:144,reason:"温控偏差，等待校准验收"},
    {id:"EQ-LA-02",name:"HT-03 备用热处理炉",factoryId:"luan",lineId:"LN-LA-02",personId:"P-LA-02",workOrderId:null,status:"可调配",hours:1.5,plannedHours:8,output:60,reason:"替代炉次窗口已核对，改派待确认"},
  ];
  var people=[
    {id:"P-HF-01",name:"陈明",factoryId:"hefei",department:"生产部",role:"精加工班组长",task:"WO-025-B 批次加工与交接",orderId:"HY-025",workOrderId:"WO-025-B",result:"184 件加工记录；批次交接单已提交",acceptance:"质量复核中",status:"待前序"},
    {id:"P-HF-02",name:"李颖",factoryId:"hefei",department:"质量部",role:"检验员",task:"HY-018 终检与放行",orderId:"HY-018",workOrderId:"WO-018-A",result:"96 件检验报告；不合格项已复核",acceptance:"主管已验收",status:"已完成"},
    {id:"P-TJ-01",name:"王磊",factoryId:"tianjin",department:"生产部",role:"加工操作员",task:"配套件加工与精整",orderId:"HY-021",workOrderId:"WO-021-B",result:"168 件加工记录；设备点检表已签收",acceptance:"班组长已验收",status:"执行中"},
    {id:"P-TJ-02",name:"赵静",factoryId:"tianjin",department:"质量部",role:"质量工程师",task:"HY-025 配套检测",orderId:"HY-025",workOrderId:"WO-025-C",result:"120 件检测报告及追溯批号",acceptance:"主管已验收",status:"执行中"},
    {id:"P-NC-01",name:"刘洋",factoryId:"nanchang",department:"生产部",role:"成形班组长",task:"HY-021 结构件成形",orderId:"HY-021",workOrderId:"WO-021-A",result:"112 件成形记录；缺料情况已登记",acceptance:"已登记阻塞",status:"缺料等待"},
    {id:"P-NC-02",name:"周敏",factoryId:"nanchang",department:"生产部",role:"支援操作员",task:"备用单元点检与支援准备",orderId:null,workOrderId:null,result:"设备点检完成，支援技能已核对",acceptance:"班组长已确认",status:"可支援"},
    {id:"P-LA-01",name:"孙强",factoryId:"luan",department:"设备部",role:"设备工程师",task:"HT-02 温控校准与试炉",orderId:"HY-025",workOrderId:"WO-025-A",result:"故障诊断记录已完成，试炉报告待验收",acceptance:"待质量验收",status:"处理中"},
    {id:"P-LA-02",name:"吴芳",factoryId:"luan",department:"生产部",role:"热处理班组长",task:"HT-03 替代炉次窗口核对",orderId:"HY-025",workOrderId:null,result:"替代设备资质与班次窗口已核对",acceptance:"改派待负责人确认",status:"待确认"},
  ];
  factories.forEach(function(factory){
    factory.departments=["production","quality","equipment"].map(function(kind){
      var name=kind==="production"?"生产部":kind==="quality"?"质量部":"设备部";
      var matching=equipment.filter(function(item){return item.factoryId===factory.id&&(kind==="quality"?item.id.endsWith("02")&&factory.id!=="luan"&&factory.id!=="nanchang":kind==="equipment"?false:!item.name.includes("检测"));});
      return {id:factory.id+"-"+kind,name:name,lines:matching.map(function(item){var work=workOrders.find(function(w){return w.id===item.workOrderId;});return {id:item.lineId,name:item.name.includes("热处理")?"热处理产线":item.name.includes("检测")?"质量检测线":"加工执行线",equipment:item.id,person:item.personId,workOrder:item.workOrderId,status:item.status,progress:work?work.progress:0};})};
    });
  });
  var cases=[
    {id:"CASE-025",title:"六安热处理阻塞影响协同交付",orderId:"HY-025",state:"待人工确认",owner:"六安生产负责人",impact:"480 万元订单存在延期风险，合肥后序批次受阻",steps:[{name:"发现",state:"完成",result:"设备智能体捕获 HT-02 温控偏差"},{name:"分析",state:"完成",result:"关联 WO-025-A 与合肥加工窗口"},{name:"建议",state:"完成",result:"HT-03 替代炉次，预计可追回一个班次"},{name:"确认",state:"待确认",result:"生产负责人复核设备改派及质量要求"},{name:"执行",state:"未开始",result:"批准后由班组执行，当前未改派"},{name:"验证",state:"未开始",result:"凭试炉报告、批次交接和工单回执验证"}]},
    {id:"CASE-021",title:"南昌缺料导致计划工时损失",orderId:"HY-021",state:"采购跟踪中",owner:"南昌采购负责人",impact:"260 万元协同订单受影响，设备待机 3.5 小时",steps:[{name:"发现",state:"完成",result:"班组登记坯料短缺"},{name:"分析",state:"完成",result:"关联成形工单与天津配套任务"},{name:"建议",state:"进行中",result:"采购核对供应商到货回执"},{name:"确认",state:"未开始",result:"等待补料安排"},{name:"执行",state:"未开始",result:"尚未恢复生产"},{name:"验证",state:"未开始",result:"凭收料与开工记录确认恢复"}]},
    {id:"CASE-018",title:"合肥终检任务完成并验收",orderId:"HY-018",state:"已闭环",owner:"合肥质量负责人",impact:"终检成果已验收，支持下一交付窗口",steps:[{name:"发现",state:"完成",result:"订单进入终检阶段"},{name:"分析",state:"完成",result:"质量智能体核对批次与检验要求"},{name:"建议",state:"完成",result:"按批次执行检验"},{name:"确认",state:"完成",result:"检验任务确认"},{name:"执行",state:"完成",result:"李颖提交 96 件检验报告"},{name:"验证",state:"完成",result:"主管验收，放行记录待签收"}]},
  ];
  window.HangyuOperating={kind:"simulation",year:2026,asOf:"2026-12-07 16:00",annual:{target:12000,actual:9800,forecast:11600,year:2026,timeProgress:93.4,asOf:"2026-12-07"},factories:factories,orders:orders,workOrders:workOrders,equipment:equipment,people:people,cases:cases};
})();

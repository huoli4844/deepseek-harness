/** 智能工厂运行分页：生产执行、设备与能耗、质量追溯、物料齐套；只读仿真场景，不生成调度或改派指令。 */
(function () {
  "use strict";
  var data=window.HangyuOperating,source=data.manufacturing;
  var days=(source.opsMeta&&source.opsMeta.days)||[],months=(source.opsMeta&&source.opsMeta.months)||[];
  /** 分页只做纯算术，不读接口。 */
  function sum(list){return (list||[]).reduce(function(total,value){return total+value;},0);}
  function pct(done,plan){return plan?done/plan*100:0;}
  function fixed(value,digits){return Number(value||0).toFixed(digits===undefined?1:digits);}
  /** 待前序、缺料、故障等状态一律视为尚未形成产出。 */
  function blocked(status){return /待|缺料|受阻|故障|停线|复核/.test(String(status||""));}
  /** 设备状态归并为五个可解释分组，避免把等待算成故障。 */
  function machineGroup(status){if(/故障|受阻/.test(status))return "故障待修";if(/缺料/.test(status))return "缺料待机";if(/待前序/.test(status))return "待前序交接";if(/可调配/.test(status))return "可调配";return "运行中";}
  function statusItems(machines){var order=["运行中","待前序交接","缺料待机","故障待修","可调配"],counts={};machines.forEach(function(item){var key=machineGroup(item.status);counts[key]=(counts[key]||0)+1;});return order.filter(function(key){return counts[key];}).map(function(key){return {name:key,value:counts[key]};});}
  /** 指标行沿用运营总览的六列骨架，仅替换业务口径。 */
  function metrics(api,rows){return '<div class="fc-metrics">'+rows.map(function(row){return '<div><span>'+api.esc(row[0])+'</span><b>'+api.esc(row[1])+(row[2]?'<small>'+api.esc(row[2])+'</small>':'')+'</b><p>'+api.esc(row[3])+'</p></div>';}).join('')+'</div>';}
  /** 面板与运营总览保持同一标题骨架。 */
  function panel(api,title,note,body){return '<section class="fc-panel">'+api.head(api.esc(title),api.esc(note))+body+'</section>';}
  /** 清单行：名称、补充说明与状态，不做可点击操作。 */
  function list(rows){return '<div class="fc-scroll fc-ops-list">'+(rows.length?rows.map(function(row){return '<div class="fc-ops-row"><div><b>'+row[0]+'</b><span>'+row[1]+'</span></div><em class="'+(row[3]?'is-warning':'')+'">'+row[2]+'</em></div>';}).join(''):'<p class="fc-empty">当前没有需要列出的记录。</p>')+'</div>';}
  /** 横条只表达比例，数值同时以文本给出。 */
  function bars(rows,labelWidth){return '<div class="fc-ops-bars"'+(labelWidth?' style="--fc-bar-label:'+labelWidth+'px"':'')+'>'+rows.map(function(row){return '<div class="fc-ops-bar'+(row[3]?' is-warning':'')+'"><span>'+row[0]+'</span><i><b style="width:'+Math.max(2,Math.min(100,row[1]))+'%"></b></i><em>'+row[2]+'</em></div>';}).join('')+'</div>';}
  /** 洞察统一收在一个面板内分行描述，不再拆成三张独立卡片。 */
  function insights(api,rows){return '<section class="fc-panel fc-ops-insight">'+api.head('运行洞察','判断 / 影响 / 口径')+'<div class="fc-ops-insight-list">'+rows.map(function(row){return '<div class="fc-ops-insight-row '+(row[3]||'')+'"><span>'+row[0]+'</span><b>'+row[1]+'</b><p>'+row[2]+'</p><em>'+row[4]+'</em></div>';}).join('')+'</div></section>';}
  function page(api,headerRows,panels,notes){return '<div class="fc-ops">'+metrics(api,headerRows)+'<div class="fc-ops-grid">'+panels.join('')+'</div>'+insights(api,notes)+'</div>';}

  /** 生产执行：当班与七日产出、瓶颈工序、工单与班组兑现。 */
  function production(vm,api){
    var o=(vm.ops&&vm.ops.production)||{},plan=o.plan||[],actual=o.actual||[],processes=o.processes||[],teams=o.teams||[];
    var weekPlan=sum(plan),weekDone=sum(actual),works=vm.works||[];
    var onTime=works.filter(function(work){return !blocked(work.status);}).length;
    var headers=[
      ["当班产出",api.num(vm.actual),"件","计划 "+vm.profile.shiftPlan+" / 完成 "+fixed(vm.shiftCompletion)+"%"],
      ["七日累计",api.num(weekDone),"件","计划 "+api.num(weekPlan)+" / 达成 "+fixed(pct(weekDone,weekPlan))+"%"],
      ["在制品",String(o.wip||0),"件",processes.length+" 个工序在制"],
      ["瓶颈负荷",(o.bottleneckLoad||0)+"%","","瓶颈工序 "+(o.bottleneck||"待识别")],
      ["工单按期",onTime+" / "+works.length,"笔","本厂在制工单"],
      ["人均产出",fixed(o.perCapita),"件/人","当班到岗 "+vm.profile.staffActual+" / "+vm.profile.staffPlan]
    ];
    var chartPlan=api.chart("production-plan",{kind:"line",compact:true,title:vm.plant.name+"近七日产出（计划 / 实际）",data:{labels:days,series:[{name:"计划",values:plan},{name:"实际",values:actual}]}});
    var chartProcess=api.chart("production-process",{kind:"bar",compact:true,title:"工序进度（计划 / 完成）",stacked:false,data:{labels:processes.map(function(item){return item.name;}),series:[{name:"计划",values:processes.map(function(item){return item.plan;})},{name:"完成",values:processes.map(function(item){return item.done;})}]}});
    var workRows=works.map(function(work){var machine=data.equipment.filter(function(item){return item.id===work.equipmentId;})[0];return [api.esc(work.id+" · "+work.name),api.esc((machine?machine.name+" / ":"")+"订单 "+work.orderId+" / 进度 "+work.progress+"%"),api.esc(work.status),blocked(work.status)];});
    var teamRows=teams.map(function(team){return [api.esc(team.name),pct(team.done,team.plan),api.num(team.done)+" / "+api.num(team.plan),team.done<team.plan];});
    var gap=processes.filter(function(item){return item.done<item.plan;}).sort(function(a,b){return pct(a.done,a.plan)-pct(b.done,b.plan);})[0];
    var risky=vm.tasks.filter(function(item){return item.risk;})[0];
    var notes=[
      ["瓶颈工序",api.esc((o.bottleneck||"待识别")+" 负荷 "+(o.bottleneckLoad||0)+"%"),api.esc(gap?gap.name+" 完成 "+gap.done+" / "+gap.plan+" 件；瓶颈未解前补产计划不成立":"工序进度与当班计划一致"),gap?"is-warn":"is-good",api.esc("七日达成 "+fixed(pct(weekDone,weekPlan))+"%")],
      ["交付衔接",api.esc(risky?risky.label:"排程条件齐备"),api.esc(risky?risky.reason:"本厂排程任务均满足开工条件"),risky?"is-warn":"is-good",api.esc(risky?risky.state:"窗口 12-07—12-13")],
      ["班次保障",api.esc("到岗 "+vm.profile.staffActual+" / "+vm.profile.staffPlan),api.esc(vm.profile.people),vm.profile.staffActual<vm.profile.staffPlan?"is-warn":"is-good",api.esc("在制 "+String(o.wip||0)+" 件")]
    ];
    return page(api,headers,[
      panel(api,"七日产出","计划 / 实际 / 件",chartPlan),
      panel(api,"工序进度","计划 / 完成 / 件",chartProcess),
      panel(api,"工单执行","本厂在制工单",list(workRows)),
      panel(api,"班组当班兑现","完成 / 计划",bars(teamRows))
    ],notes);
  }

  /** 设备与能耗：状态分布、停机原因、能耗趋势与设备清单。 */
  function equipment(vm,api){
    var o=(vm.ops&&vm.ops.equipment)||{},machines=vm.machines||[],downtime=o.downtime||[],energy=o.energy||[];
    var total=machines.length,available=vm.available||0,hours=sum(downtime.map(function(item){return item.hours;}));
    var blockedMachines=machines.filter(function(item){return blocked(item.status);});
    var headers=[
      ["设备可开工",available+" / "+total,"台","场景设备可开工"],
      ["近七日 OEE",fixed(o.oee)+"%","","含停机与质量损失"],
      ["今日产出",api.num(vm.actual),"件",total+" 台设备合计"],
      ["当班停机",fixed(hours),"小时",downtime.length+" 类停机原因"],
      ["单位能耗",fixed(o.energyUnit),"kWh/件","热处理与加工分别计量"],
      ["待恢复设备",String(total-available),"台","影响开工与接续"]
    ];
    var chartStatus=api.chart("equipment-status",{kind:"donut",title:"设备状态分布",unit:"台",items:statusItems(machines)});
    var chartDown=api.chart("equipment-downtime",{kind:"bar",compact:true,title:"停机原因（当班小时）",stacked:false,data:{labels:downtime.map(function(item){return item.name;}),series:[{name:"停机时长",values:downtime.map(function(item){return item.hours;})}]}});
    var machineRows=machines.map(function(item){return [api.esc(item.name),api.esc("计划 "+item.plannedHours+" 小时 / 运行 "+item.hours+" 小时 / 产出 "+item.output+" 件"),api.esc(item.status),blocked(item.status)];});
    var top=blockedMachines[0];
    var notes=[
      ["可开工能力",api.esc(available+" / "+total+" 台可开工"),api.esc(top?top.name+"："+top.reason:"全部设备满足开工条件"),top?"is-warn":"is-good",api.esc("场景设备 "+total+" 台")],
      ["能耗与单耗",api.esc("单位能耗 "+fixed(o.energyUnit)+" kWh/件"),api.esc("近七日能耗 "+api.num(sum(energy))+" kWh；离散程度反映复产与换型节奏"),"is-good",api.esc("今日 "+api.num(energy[energy.length-1]||0)+" kWh")],
      ["检修与复产",api.esc("巡检 "+vm.profile.inspectionDone+" / "+vm.profile.inspectionTotal+" 项"),api.esc(o.maintenance||vm.profile.safety),vm.profile.inspectionDone<vm.profile.inspectionTotal?"is-warn":"is-good",api.esc("停机合计 "+fixed(hours)+" 小时")]
    ];
    return page(api,headers,[
      panel(api,"设备状态","运行 / 等待 / 故障",chartStatus),
      panel(api,"停机原因","当班小时",chartDown),
      energyTrend(vm,api),
      panel(api,"设备清单","计划 / 运行 / 产出",list(machineRows))
    ],notes);
  }

  /** 设备页保留单厂能耗曲线。 */
  function energyTrend(vm,api){
    var values=vm.ops.equipment.energy;
    var chart=api.chart('equipment-energy',{kind:'line',compact:true,title:vm.plant.name+'近七日能耗',
      data:{labels:days,series:[{name:'综合能耗',values:values}]}});
    return panel(api,'能耗趋势','近七日 / kWh',chart);
  }

  /** 各厂按同一统计区间比较，横条以最高用电量为基准。 */
  function energyPeers(vm,api,peers,total){
    var rows=peers.map(function(item){
      var plant=item.plant;
      return '<button type="button" data-fc-peer="'+api.esc(plant.id)+'" aria-pressed="'+(plant.id===vm.plant.id)+'">'+
        '<span>'+api.esc(plant.name)+'</span><i><b style="width:'+pct(item.value,peers[0].value)+'%"></b></i>'+
        '<span>'+api.num(item.value)+'</span><span>'+(total?fixed(pct(item.value,total))+'%':'—')+'</span></button>';
    }).join('');
    return panel(api,'各厂用电占比','合计 '+api.num(total)+' kWh',
      '<div class="fc-energy-peers"><div><span>工厂</span><span></span><span>用电量 (kWh)</span><span>占比</span></div>'+rows+'</div>');
  }

  /** 设备用量曲线：厂级日用电量按设备类型权重与当班运行时长分摊，末日合计与厂级口径一致。 */
  function energyMachines(vm,api){
    var machines=vm.machines||[],values=vm.ops.equipment.energy;
    if(machines.length===0)return '';
    function weight(item){
      var name=String(item.name||""),kind=/炉|热处理/.test(name)?2.6:/五轴|加工中心|成形|锻/.test(name)?1.4:/检测|检验|三坐标/.test(name)?0.5:1;
      return kind*(0.55+0.9*item.hours/(item.plannedHours||1));
    }
    var weights=machines.map(weight),totalW=sum(weights)||1;
    var series=machines.map(function(item,index){
      return {name:item.name,values:values.map(function(value){
        if(index===machines.length-1){
          var rest=0;
          for(var i=0;i<machines.length-1;i++)rest+=Math.round(value*weights[i]/totalW);
          return Math.max(0,Math.round(value-rest));
        }
        return Math.round(value*weights[index]/totalW);
      })};
    });
    var chart=api.chart('energy-machines',{kind:'line',compact:true,title:vm.plant.name+'设备用量曲线',unit:'kWh',
      data:{labels:days,series:series}});
    return panel(api,'设备用量曲线','近七日 · 按设备运行分摊 · kWh',chart);
  }

  /** 快照末日只统计至截点，日均值和日变化仅比较完整日期。 */
  function energy(vm,api){
    var values=vm.ops.equipment.energy,actual=vm.ops.production.actual;
    var review=source.energyReview(vm.plant.id);
    var peers=review.peers.slice().sort(function(a,b){return b.value-a.value;});
    var total=sum(peers.map(function(item){return item.value;})),usage=sum(values),output=sum(actual);
    var last=days.length-1,time=source.asOf.slice(11),average=sum(values.slice(0,last))/last;
    var peak=Math.max.apply(null,values.slice(0,last)),peakIndex=values.indexOf(peak);
    var summary=metrics(api,[
      ['累计用电量',api.num(usage),'kWh',days[0]+' 至 '+days[last]+' '+time],
      ['日均用电量',api.num(average),'kWh',days[0]+' 至 '+days[last-1]],
      ['平均单件用电',output?fixed(usage/output,2):'—','kWh/件','累计产量 '+api.num(output)+' 件'],
      ['本厂用电占比',total?fixed(pct(usage,total)):'—','%','四厂合计 '+api.num(total)+' kWh']
    ]);
    var labels=days.map(function(day,index){return index===last?day+'*':day;});
    var trend=api.chart('energy-daily',{kind:'combo',compact:true,title:vm.plant.name+'每日用电量',unit:'kWh',
      lineSeries:['完整日均值'],data:{labels:labels,series:[
        {name:'用电量',values:values},{name:'完整日均值',values:days.map(function(){return Number(fixed(average));})}
      ]}});
    var compare=api.chart('energy-plants',{kind:'line',compact:true,title:'四厂每日用电量',unit:'kWh',
      data:{labels:labels,series:review.peers.map(function(item){return {name:item.plant.name,values:item.values};})}});
    var production=api.chart('energy-output',{kind:'line',compact:true,title:vm.plant.name+'产量与计划',unit:'件',
      data:{labels:labels,series:[{name:'实际产量',values:actual},{name:'计划产量',values:vm.ops.production.plan}]}});
    function movement(change){
      function signed(value){return (value>0?'+':'')+api.num(value);}
      return api.esc(change.plant.name)+' '+days[change.index]+' 较前日用电 '+signed(change.power)+' kWh，产量 '+signed(change.output)+' 件';
    }
    var focus='<div class="fc-energy-focus"><span>四厂最大日变动</span><button type="button" data-fc-peer="'+api.esc(review.largest.plant.id)+'">'+
      movement(review.largest)+' ›</button><small>* '+days[last]+' 截至 '+time+'，仅比较完整日</small></div>';
    var rows=days.map(function(day,index){
      var previous=values[index-1],change=previous&&index!==last?pct(values[index]-previous,previous):null;
      var delta=change===null?'—':(change>0?'+':'')+fixed(change)+'%';
      return '<tr><th scope="row">'+api.esc(day)+(index===last?'*':'')+'</th><td>'+api.num(values[index])+'</td><td>'+delta+'</td><td>'+
        api.num(actual[index])+'</td><td>'+(actual[index]?fixed(values[index]/actual[index],2):'—')+'</td></tr>';
    }).reverse().join('');
    var table='<table class="fc-energy-table"><thead><tr><th>日期</th><th>用电量 <small>kWh</small></th><th>较前日</th><th>产量 <small>件</small></th><th>单件用电 <small>kWh/件</small></th></tr></thead><tbody>'+rows+'</tbody></table>';
    return '<div class="fc-energy">'+summary+focus+'<div class="fc-energy-grid">'+
      panel(api,'四厂用电曲线','每日用电量 · kWh',compare)+energyPeers(vm,api,peers,total)+
      panel(api,vm.plant.name+'用电趋势',days[peakIndex]+' 最高 '+api.num(peak)+' kWh',trend)+
      panel(api,vm.plant.name+'产量与计划','每日产量 · 件',production)+energyMachines(vm,api)+'</div>'+
      panel(api,'每日用电明细','本厂最大日变动 · '+movement(review.local),table)+'</div>';
  }

  /** 质量追溯：合格率趋势、缺陷分布、批次放行与质量成本。 */
  function quality(vm,api){
    var o=(vm.ops&&vm.ops.quality)||{},batches=o.batches||[],cost=o.cost||{},defects=o.defects||[],reworkTrend=o.reworkTrend||[];
    var total=(cost.rework||0)+(cost.scrap||0)+(cost.screening||0),released=batches.filter(function(item){return item.state==="已放行";}).length;
    var top=defects.slice().sort(function(a,b){return b.value-a.value;})[0];
    var headers=[
      ["一次合格率",String(vm.quality),"%","目标 ≥ "+data.executive.qualityTarget+"%"],
      ["返修率",fixed(o.rework)+"%","","含返工与挑选"],
      ["报废率",fixed(o.scrap)+"%","","按批次登记"],
      ["批次放行",released+" / "+batches.length,"批","本厂当周批次"],
      ["质量成本",api.num(total),"万元","返修 "+api.num(cost.rework||0)+" / 报废 "+api.num(cost.scrap||0)],
      ["客户投诉",String(o.complaints||0),"起",o.complaints?"跟踪处置中":"本月无新增"]
    ];
    var chartTrend=api.chart("quality-trend",{kind:"line",compact:true,title:"返修率趋势（近六个月）",data:{labels:months,series:[{name:"返修率",values:reworkTrend},{name:"控制线",values:reworkTrend.map(function(){return 1.5;})}]}});
    var chartDefect=api.chart("quality-defect",{kind:"bar",compact:true,title:"缺陷类型（近 30 天）",stacked:false,data:{labels:defects.map(function(item){return item.name;}),series:[{name:"缺陷件数",values:defects.map(function(item){return item.value;})}]}});
    var batchRows=batches.map(function(item){return [api.esc(item.id+" · "+item.orderId),api.esc("批量 "+item.qty+" 件 / "+item.note),api.esc(item.state),item.state!=="已放行"];});
    var costRows=[["返修",pct(cost.rework||0,total),api.num(cost.rework||0)+" 万元",false],["报废",pct(cost.scrap||0,total),api.num(cost.scrap||0)+" 万元",true],["筛选复检",pct(cost.screening||0,total),api.num(cost.screening||0)+" 万元",false]];
    var notes=[
      ["主要缺陷",api.esc(top?top.name+" "+top.value+" 件":"无登记缺陷"),api.esc(top?"近 30 天缺陷合计 "+sum(defects.map(function(item){return item.value;}))+" 件，集中在单一类别优先处置":"当前没有缺陷记录"),top?"is-warn":"is-good",api.esc("合格率 "+vm.quality+"%")],
      ["返修损失",api.esc(api.num(cost.rework||0)+" 万元返修成本"),api.esc("占质量成本 "+fixed(pct(cost.rework||0,total))+"%；含返工工时与复检"),"is-warn",api.esc("返修率 "+fixed(o.rework)+"%")],
      ["追溯要求",api.esc("批次 "+released+" / "+batches.length+" 已放行"),api.esc(o.note||"批次放行以质量验收记录为准"),released<batches.length?"is-warn":"is-good",api.esc("质量成本 "+api.num(total)+" 万元")]
    ];
    return page(api,headers,[
      panel(api,"返修率趋势","近六个月 / % / 控制线 1.5%",chartTrend),
      panel(api,"缺陷分布","近 30 天 / 件",chartDefect),
      panel(api,"批次放行","放行须凭检验记录",list(batchRows)),
      panel(api,"质量成本","返修 / 报废 / 筛选",bars(costRows,72))
    ],notes);
  }

  /** 物料齐套：齐套率趋势、缺料清单、供应商达交与在途到货。 */
  function material(vm,api){
    var o=(vm.ops&&vm.ops.material)||{},shortages=o.shortages||[],suppliers=o.suppliers||[],arrivals=o.arrivals||[];
    var kit=vm.profile.kitReady,kitTotal=vm.profile.kitTotal,trend=o.trend||[];
    var weakest=suppliers.slice().sort(function(a,b){return a.otd-b.otd;})[0];
    var headers=[
      ["重点齐套",kit+" / "+kitTotal,"项","齐套率 "+fixed(pct(kit,kitTotal))+"%"],
      ["缺料项",String(shortages.length),"项",shortages.length?"影响开工窗口":"当前无缺料"],
      ["库存周转",fixed(o.turns),"次","1—11 月累计"],
      ["供应商达交",fixed(vm.finance?vm.finance.supplierOtd:0)+"%","","目标 ≥ 95%"],
      ["在途到货",String(arrivals.length),"批",arrivals.length?"最近 "+arrivals[0].date:"暂无在途"],
      ["库存金额",api.num(o.inventory||0),"万元","原材料与在制"]
    ];
    var chartKit=api.chart("material-kit",{kind:"line",compact:true,title:vm.plant.name+"近七日齐套率",data:{labels:days,series:[{name:"齐套率",values:trend}]}});
    var chartSupplier=api.chart("material-supplier",{kind:"bar",compact:true,title:"供应商达交（近三月）",stacked:false,data:{labels:suppliers.map(function(item){return item.name;}),series:[{name:"达交率",values:suppliers.map(function(item){return item.otd;})}]}});
    var shortageRows=shortages.map(function(item){return [api.esc(item.item),api.esc("需求 "+item.need+" / "+item.eta+" / "+item.owner),api.esc(item.state),true];});
    var arrivalRows=arrivals.map(function(item){return [api.esc(item.name),api.esc("数量 "+item.qty+" / 预计 "+item.date),api.esc(item.state),item.state==="待回执"||item.state==="待交接"];});
    var notes=[
      ["缺料影响",api.esc(shortages.length?shortages[0].item:"重点工单齐套"),api.esc(shortages.length?shortages[0].need+" 需求未到 / "+shortages[0].state+" / 预计 "+shortages[0].eta:"关键工单物料已齐套，按计划开工"),shortages.length?"is-warn":"is-good",api.esc("齐套 "+kit+" / "+kitTotal)],
      ["供应商达交",api.esc(weakest?weakest.name+" "+fixed(weakest.otd)+"%":"暂无供应商记录"),api.esc(weakest?"为当前最低达交，按到货承诺复核交接窗口":"供应商达交正常"),weakest&&weakest.otd<95?"is-warn":"is-good",api.esc("本厂达交 "+fixed(vm.finance?vm.finance.supplierOtd:0)+"%")],
      ["库存与周转",api.esc("周转 "+fixed(o.turns)+" 次"),api.esc("库存 "+api.num(o.inventory||0)+" 万元；补料前不重复下单"),"is-good",api.esc("缺料 "+shortages.length+" 项")]
    ];
    return page(api,headers,[
      panel(api,"齐套趋势","近七日 / %",chartKit),
      panel(api,"缺料清单","需求 / 承诺 / 责任",list(shortageRows)),
      panel(api,"供应商达交","近三月 / %",chartSupplier),
      panel(api,"在途到货","批次 / 预计日期",list(arrivalRows))
    ],notes);
  }

  /** 模式栏口径：每个分页给出当前工厂最关键的一行事实。 */
  function note(mode,vm,api){
    var ops=vm.ops||{},p=ops.production||{},e=ops.equipment||{},q=ops.quality||{},m=ops.material||{};
    if(mode==="production")return "当班产出 "+api.num(vm.actual)+" / "+vm.profile.shiftPlan+" 件 · 达成 "+fixed(vm.shiftCompletion)+"% · 瓶颈 "+(p.bottleneck||"待识别");
    if(mode==="equipment")return "设备可开工 "+vm.available+" / "+vm.machines.length+" 台 · OEE "+fixed(e.oee)+"% · 当班停机 "+fixed(sum((e.downtime||[]).map(function(item){return item.hours;})))+" 小时";
    if(mode==="quality")return "一次合格率 "+vm.quality+"% · 返修率 "+fixed(q.rework)+"% · 质量成本 "+api.num((q.cost?q.cost.rework:0)+(q.cost?q.cost.scrap:0)+(q.cost?q.cost.screening:0))+" 万元";
    if(mode==="material")return "重点齐套 "+vm.profile.kitReady+" / "+vm.profile.kitTotal+" · 缺料 "+(m.shortages||[]).length+" 项 · 供应商达交 "+fixed(vm.finance?vm.finance.supplierOtd:0)+"%";
    return "";
  }

  window.HangyuFactoryPages={production:production,equipment:equipment,energy:energy,quality:quality,material:material,note:note};
})();

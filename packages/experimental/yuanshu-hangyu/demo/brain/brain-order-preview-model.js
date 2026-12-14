/** 订单预演纯计算：候选工艺路线、成本勾稽与日粒度余量排程；不读取DOM或时间，不执行生产动作。 */
(function(){
  'use strict';
  var api=window.HangyuOrderPreview,t=api.templates,dayMs=86400000;
  function stamp(date){return Date.parse(date+'T00:00:00+08:00');}
  function date(at){return new Date(at+8*3600000).toISOString().slice(0,10);}
  function sum(rows){return rows.reduce(function(a,b){return a+b;},0);}
  function costing(input,product,route){var r=t.regional,g=t.global,p=t.rates,items={},draw=product.net/r.material_yield;
    var mat='mat_'+product.mat.replace(/-/g,'_');
    items.material=draw*r[mat+'_price']-(draw-product.net)*r[mat+'_scrap'];
    items.energy=0;items.labor=0;items.equipment=0;items.consumable=0;
    t.steps[product.id].forEach(function(step){items.energy+=step.kwh*r.elec_price*(1+g.line_loss);items.labor+=step.labor*r.labor_rate*g.labor_factor;items.equipment+=step.eqH*p[step.eq];items.consumable+=(step.gas||0)*(1+g.line_loss);});
    items.tooling=p.tooling_cost*product.toolScale/g.tooling_life;
    items.quality=r.scrap_rate*(items.material+items.energy+items.labor+items.equipment)+r.rework_rate*(items.labor*1.2+items.equipment*.15)+g.inspect_fee+input.price*g.warranty_rate;
    items.packaging=product.pack*p.pack_factor;
    var outbound=input.distance+(route.stages[route.stages.length-1][0]==='hefei'?0:input.transferKm);
    items.logistics=r.truck_rate*outbound/g.truck_load*(1+r.empty_return)+r.handling_fee+route.transfers*input.transferKm*g.interplant_rate/g.interplant_load*(1+r.empty_return);
    items.capital=sum(Object.values(items))*r.inventory_days/365*g.capital_rate;
    items.overhead=sum(Object.values(items))*g.overhead_rate;
    return t.items.map(function(item){return {name:item.name,value:items[item.key]*input.quantity};});
  }
  function routes(){return [
    {id:'local',name:'合肥集中生产',plants:['hefei'],stages:[['hefei','全流程生产',1]],transfers:0,note:'不增加跨厂运输；全套热气胀工艺及模具能力待核实'},
    {id:'four',name:'四厂工序协同',plants:['nanchang','luan','hefei','tianjin'],stages:[['nanchang','成形与备料',.6],['luan','热处理',.12],['hefei','机加切孔',.2],['tianjin','检测与交付',.08]],transfers:3,note:'前序批次整批交接后再开始后序；补料与炉次验收是前提'},
    {id:'balanced',name:'三厂均衡协同',plants:['hefei','luan','tianjin'],stages:[['hefei','备料与成形',.6],['luan','热处理',.12],['tianjin','机加检测与交付',.28]],transfers:2,note:'利用天津相对低负荷；新增工艺及模具适配需复核'}
  ];}
  function availability(plant,input,snapshot,start){var tasks=snapshot.tasks.filter(function(task){return task.kind==='production'&&snapshot.equipment.some(function(eq){return eq.id===task.equipmentId&&eq.factoryId===plant.id;});});
    var release=Math.max(start,stamp(input.release)),conditions=[];
    if(plant.id==='nanchang'){release=Math.max(release,stamp(input.materialDate));conditions.push('采购确认补料并完成来料检验');}
    if(plant.id==='luan'){release=Math.max(release,stamp(input.recoveryDate));conditions.push('HT-02试炉验收或HT-03资质与改派获批');}
    conditions.push('工艺、模具及人员资质复核');
    return {release:release,tasks:tasks,conditions:conditions};
  }
  function dailyFree(plant,input,snapshot,tasks,at){var weekday=new Date(at+8*3600000).getUTCDay();if(weekday===0||weekday===6)return 0;
    var active=tasks.filter(function(task){return at<Date.parse(task.end)&&at+dayMs>Date.parse(task.start);}).length;
    var maintenance=snapshot.maintenance.some(function(mt){return snapshot.equipment.some(function(eq){return eq.id===mt.equipmentId&&eq.factoryId===plant.id;})&&at<Date.parse(mt.end)&&at+dayMs>Date.parse(mt.start);});
    return input.dailyCapacity*(1-plant.load/100)/(1+active*.15)*(maintenance?.75:1);
  }
  function weekRows(input,snapshot,daily){return snapshot.plants.map(function(plant){var tasks=availability(plant,input,snapshot,stamp(input.release)).tasks,baseline=Array(6).fill(0),inserted=Array(6).fill(0),start=stamp(input.release);
    for(var d=0;d<42;d++){var at=start+d*dayMs,weekday=new Date(at+8*3600000).getUTCDay(),w=Math.floor(d/7);if(weekday!==0&&weekday!==6)baseline[w]+=input.dailyCapacity-dailyFree(plant,input,snapshot,tasks,at);}
    daily.filter(function(item){return item.plantId===plant.id;}).forEach(function(item){var w=Math.floor((item.at-start)/dayMs/7);if(w>=0&&w<6)inserted[w]+=item.quantity;});
    return {name:plant.name,capacity:input.dailyCapacity*5,baseline:baseline,inserted:inserted};
  });}
  function schedule(route,input,snapshot,product){var cursor=stamp(input.release),tasks=[],conditions=[],allocations=[],daily=[],limit=stamp(input.release)+180*dayMs;
    route.stages.forEach(function(stage){var plant=snapshot.plants.find(function(p){return p.id===stage[0];}),available=availability(plant,input,snapshot,cursor),remaining=input.quantity/product.capFactor*stage[2],first=null,last=null;
      var base=input.dailyCapacity*(1-plant.load/100),at=available.release,usedDays=0;
      while(remaining>0&&at<limit){var weekday=new Date(at+8*3600000).getUTCDay();if(weekday!==0&&weekday!==6){
        var free=dailyFree(plant,input,snapshot,available.tasks,at),take=Math.min(remaining,free);remaining-=take;first=first===null?at:first;last=at;usedDays++;
        daily.push({plantId:plant.id,at:at,quantity:take});
      }at+=dayMs;}
      cursor=(last===null?at:last+dayMs)+((stage===route.stages[route.stages.length-1])?0:dayMs);
      tasks.push({name:stage[1],lane:plant.name,group:plant.name,start:date(first===null?available.release:first),end:date(last===null?at:last+dayMs),tone:'planned'});
      allocations.push({plant:plant.name,load:plant.load,days:usedDays,residual:Math.round(base),taskCount:available.tasks.length,staff:snapshot.profiles[plant.id].staffActual+'/'+snapshot.profiles[plant.id].staffPlan});
      conditions=conditions.concat(available.conditions.map(function(text){return plant.name+'：'+text;}));
    });
    var rows=weekRows(input,snapshot,daily),finishWeek=Math.max(1,Math.ceil((cursor-stamp(input.release))/dayMs/7));
    return {tasks:tasks,allocations:allocations,conditions:Array.from(new Set(conditions)),productionFinish:date(cursor),finish:date(cursor+input.shippingDays*dayMs),truncated:cursor>=limit,
      weeks:rows,finishWeek:finishWeek,dueWeek:Math.max(1,Math.ceil((stamp(input.due)-stamp(input.release))/dayMs/7)),
      tightWeeks:rows.reduce(function(n,row){return n+row.inserted.filter(function(v,i){return v>0&&row.baseline[i]/row.capacity>=.92;}).length;},0)};
  }
  /** 输入校验、受限范围、计算结果及推荐使用同一纯投影，避免财务和排期口径分离。 */
  api.evaluate=function(input,snapshot){var product=t.products.find(function(p){return p.id===input.productId;}),errors=[];
    ['quantity','price','dailyCapacity'].forEach(function(k){if(!Number.isFinite(input[k])||input[k]<=0)errors.push('数量、单价和标准日产能须大于0');});
    ['distance','transferKm','shippingDays'].forEach(function(k){if(!Number.isFinite(input[k])||input[k]<0)errors.push('运距和运输天数不得为负');});
    if(!product||!Number.isInteger(input.quantity)||input.quantity>1000000)errors.push('请选择产品并输入有效整数数量（不超过100万件）');
    if(product&&product.hmgfPlant!=='HF')errors.push('该产品模具在原许昌档案，当前四厂尚未补齐模具方案');
    if(['release','due','materialDate','recoveryDate'].some(function(k){return !/^\d{4}-\d{2}-\d{2}$/.test(input[k])||!Number.isFinite(stamp(input[k]));}))errors.push('请填写完整的业务日期');
    if(stamp(input.due)<stamp(input.release))errors.push('交付日期不得早于最早投产日期');
    if(errors.length)return {errors:Array.from(new Set(errors)),plans:[]};
    var plans=routes().filter(function(route){return route.plants.every(function(id){return snapshot.plants.some(function(p){return p.id===id;});});}).map(function(route){var costs=costing(input,product,route),total=sum(costs.map(function(c){return c.value;})),revenue=input.quantity*input.price,s=schedule(route,input,snapshot,product),late=Math.max(0,Math.ceil((stamp(s.finish)-stamp(input.due))/dayMs));
      return Object.assign({},route,s,{costs:costs,total:total,unit:total/input.quantity,revenue:revenue,gross:revenue-total,margin:(revenue-total)/revenue*100,late:late,profit:revenue>total,onTime:!late&&!s.truncated,oneOff:0,splitQuantity:route.transfers?input.quantity:0});});
    var feasible=plans.filter(function(p){return p.onTime&&p.profit;}),pool=feasible.length?feasible:plans;
    var ranked=pool.slice().sort(function(a,b){return feasible.length?b.gross-a.gross:a.late-b.late||b.gross-a.gross;});
    return {errors:[],product:product,plans:plans,recommended:ranked[0]||null,feasible:feasible.length>0,input:input,targetMargin:snapshot.marginTarget,
      factoryContext:snapshot.plants.map(function(plant){return {name:plant.name,load:plant.load,focus:snapshot.profiles[plant.id].focus};}),baseline:weekRows(input,snapshot,[]),
      assumptions:['成本沿用原页面华东/合肥参考参数，未将其当作四厂实际结算价；每段调拨采用统一预算距离，非线路实测。非合肥发货的末端运距按合肥客户距离加一段调拨预算估算，需物流核价。','日产能默认720标准当量件，来自原合肥参考产能；乘四厂剩余负荷，现有生产排期每项折减15%，检修日另折减25%，周末不排产，未扣法定节假日。','四厂路线、工时占比和工艺可用性为待复核候选；按整批串行和每次交接1天测算，不执行现有工单抢占。','材料和设备恢复日期是输入假设，预计完工含末端运输；所有建议须经工艺、质量、生产与采购确认。']};
  };
})();

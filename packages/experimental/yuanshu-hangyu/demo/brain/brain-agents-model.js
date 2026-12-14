/** 智能体网络纯投影；聚合订单、独立消息时序和波形窗口，不读取设备时间、不执行生产写入。 */
(function(){
  'use strict';
  var data=window.HangyuOperating,source=data.agentDesk;
  var clockFormat=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
  function duration(seconds){var h=Math.floor(seconds/3600),m=Math.floor(seconds%3600/60),s=seconds%60;return (h?h+'时 ':'')+String(m).padStart(2,'0')+'分 '+String(s).padStart(2,'0')+'秒';}
  function time(value){return clockFormat.format(new Date(value));}
  function reviewState(cases,elapsed){return source.reviews.filter(function(review){return cases.some(function(item){return item.id===review.caseId;});}).map(function(review){var seconds=Math.max(0,Math.floor((source.clockAt-Date.parse(review.requestedAt)+elapsed)/1000));return Object.assign({},review,{waitSeconds:seconds,waitText:duration(seconds)});});}
  function signalFor(cases,agentId,sequence){var list=source.signals.filter(function(signal){return (signal.from===agentId||signal.to===agentId)&&cases.some(function(item){return item.id===signal.caseId;});});return sequence>0&&list.length?list[(sequence-1)%list.length]:null;}
  function activity(cases,selected,session){return source.agents.map(function(agent){
    var tasks=cases.filter(function(item){return source.flows[item.id].agents.includes(agent.id);});
    var sequence=session.ticks[agent.id]||0,signal=signalFor(cases,agent.id,sequence),events=session.events.filter(function(event){return event.agentId===agent.id;}),last=events[events.length-1];
    var task=tasks.find(function(item){return signal&&item.id===signal.caseId;})||tasks.find(function(item){return item.id===selected.id;})||tasks[0];
    return {id:agent.id,name:agent.name+'智能体',role:agent.role,tasks:tasks.length,busy:!!signal,sequence:sequence,
      orderId:task?task.orderId:'',detail:signal?signal.label:task?source.flows[task.id].work[agent.id]:agent.role+'，等待相关任务接入。',
      state:last?time(source.clockAt+last.at)+' 更新':tasks.length?'持续监控':'待命'};
  });}
  function network(cases,selectedAgent,motion){
    var external=source.agents.map(function(agent){return {key:agent.id,label:agent.name+'智能体',caption:agent.role,x:agent.x,y:agent.y,selected:agent.id===selectedAgent.id,active:true,waiting:false};});
    external=external.concat([{key:'monitor',label:'订单监控',caption:'订单任务与完成度',x:10,y:85},{key:'info',label:'消息归集',caption:'业务数据分类',x:90,y:85},{key:'resources',label:'实时负载',caption:'智慧脑与智能体活跃度',x:10,y:15},{key:'department',label:'部门协同',caption:'生产与质量责任岗位',x:90,y:48},{key:'systems',label:'异构系统接入',caption:'设备采集与ERP、MES、QMS',x:90,y:10}].map(function(node){return Object.assign(node,{selected:false,active:true,waiting:false});}));
    var brain={key:'brain',label:'元枢智慧脑',caption:'共享推理与上下文',x:50,y:50,selected:false,active:true,waiting:false};
    var ports=external.map(function(node){var dx=node.x-50,dy=node.y-50,k=1/Math.hypot(dx/12,dy/29);return {key:'port-'+node.key,label:node.label+'接入端口',caption:'智慧脑外侧端口',x:50+dx*k,y:50+dy*k,selected:false,active:true,waiting:false};});
    var targets={'CASE-025':['equipment','schedule'],'CASE-021':['material','collaboration'],'CASE-018':['quality','order']};
    var labels={'CASE-025':['HT-02 温控诊断','替代炉次排程复核'],'CASE-021':['补料到货承诺','跨厂交接影响核对'],'CASE-018':['96 件终检成果','放行记录待签收']};
    var routes=cases.map(function(entry){return {key:entry.id,source:targets[entry.id][0],target:targets[entry.id][1],inboundLabel:labels[entry.id][0],outboundLabel:labels[entry.id][1]};});
    routes.push({key:'summary',source:'monitor',target:'info',inboundLabel:'订单任务与完成度',outboundLabel:'订单监控分类归集'},
      {key:'handoff',source:'equipment',target:'department',inboundLabel:'设备恢复条件',outboundLabel:'生产与质量联合复核'},
      {key:'telemetry',source:'systems',target:'equipment',inboundLabel:'设备状态与告警',outboundLabel:'温控异常核验'},
      {key:'erp-order',source:'systems',target:'order',inboundLabel:'ERP 订单变更',outboundLabel:'订单履约影响核对'});
    return {kind:'agent-network',title:'智慧脑汇入与定向分发网络',motion:motion,nodes:[brain].concat(external,ports),edges:external.map(function(node){return {source:node.key,target:'port-'+node.key,label:node.caption,active:true};}),routes:routes};
  }
  function waveform(session,motion){var profiles=[{id:'brain',name:'元枢智慧脑',load:[64,66,63,65]}].concat(source.resources.map(function(item){return Object.assign({},item,{name:source.agents.find(function(agent){return agent.id===item.id;}).name+'智能体'});}));
    return {kind:'waveform',title:'智慧脑与智能体实时负载',motion:motion,channels:profiles.map(function(profile,index){var load=profile.load[(session.ticks[profile.id]||0)%profile.load.length],amplitude=0.3+load/140;
      return {key:profile.id,label:profile.name,load:load,values:Array.from({length:56},function(_,sample){var t=sample+(session.waveTick||0),pulse=Math.sin(t*(0.55+index*0.023)+index*1.7)*Math.sin(t*(1.23+index*0.017)+index*0.71);return Number((pulse*amplitude).toFixed(3));})};
    })};
  }
  /** 波形采样独立投影，不必为采样刷新重新聚合订单与历史消息。 */
  source.waveform=waveform;
  function inbox(cases,session,tab,reviews){var categories=[{id:'all',name:'全部'},{id:'closed',name:'已闭环'},{id:'review',name:'人工审核'},{id:'procurement',name:'采购跟踪'}];
    var types={'CASE-025':'review','CASE-021':'procurement','CASE-018':'closed'},records=source.history.filter(function(record){return cases.some(function(item){return item.id===record.caseId;});});
    session.events.forEach(function(event){var signal=signalFor(cases,event.agentId,event.sequence);if(!signal)return;records.push({id:'M-'+event.agentId+'-'+event.sequence,category:types[signal.caseId],caseId:signal.caseId,occurredAt:new Date(source.clockAt+event.at).toISOString(),title:signal.label,detail:source.flows[signal.caseId].work[signal.from==='brain'?signal.to:signal.from]});});
    records.sort(function(a,b){return Date.parse(b.occurredAt)-Date.parse(a.occurredAt)||b.id.localeCompare(a.id);});records=records.slice(0,60);
    var active=categories.some(function(item){return item.id===tab;})?tab:'all';
    return {active:active,total:records.length,tabs:categories.map(function(item){return {id:item.id,name:item.name,count:records.filter(function(record){return item.id==='all'||record.category===item.id;}).length};}),records:records.filter(function(record){return active==='all'||record.category===active;}).map(function(record){return Object.assign({},record,{orderId:cases.find(function(item){return item.id===record.caseId;}).orderId,time:time(record.occurredAt),review:reviews.find(function(review){return review.caseId===record.caseId;})||null});})};
  }
  function orders(cases){return cases.map(function(item){var order=data.orders.find(function(order){return order.id===item.orderId;}),task=data.workOrders.find(function(task){return task.id===order.workOrders[0];});return {caseId:item.id,id:order.id,name:order.name,status:order.status,progress:order.progress,taskId:task.id,taskName:task.name,issue:item.title,issueState:item.state};});}
  function logs(cases,session){var records=source.agents.map(function(agent){return {id:'start-'+agent.id,agentId:agent.id,agent:agent.name,at:0,content:'监控启动 · '+agent.role,status:'监控中',tone:'monitor'};});
    session.events.forEach(function(event){var signal=signalFor(cases,event.agentId,event.sequence);if(!signal)return;var agent=source.agents.find(function(item){return item.id===event.agentId;}),entry=cases.find(function(item){return item.id===signal.caseId;}),inbound=signal.from!=='brain';
      records.push({id:'log-'+event.agentId+'-'+event.sequence,agentId:agent.id,agent:agent.name,at:event.at,content:(inbound?'回传归集':'接收监控')+' · '+entry.orderId+' · '+signal.label,status:inbound?'已归集':'监控中',tone:inbound?'received':'monitor'});
    });
    return records.sort(function(a,b){return b.at-a.at||b.id.localeCompare(a.id);}).slice(0,60).map(function(record){return Object.assign({},record,{time:time(source.clockAt+record.at),occurredAt:new Date(source.clockAt+record.at).toISOString()});});
  }
  /** 阶段有业务上限；异步消息只表达监控与回传，不能改变审批或订单完成度。 */
  source.select=function(factoryId,caseId,agentId,tick,motion,elapsedMs,signalTick,messageTab,session){
    session=session||{ticks:{},events:[],waveTick:0};
    var cases=data.cases.filter(function(item){var order=data.orders.find(function(order){return order.id===item.orderId;});return factoryId==='all'||order&&order.factories.includes(factoryId);});
    var item=cases.find(function(item){return item.id===caseId;})||cases[0];if(!item)return null;
    var flow=source.flows[item.id],index=Math.min(tick,flow.stages.length-1),stage=flow.stages[index];
    var selectedAgent=source.agents.find(function(item){return item.id===agentId;})||source.agents.find(function(item){return item.id===flow.agents[0];});
    var involved=flow.agents.includes(selectedAgent.id),waiting=item.state!=='已闭环'&&index===flow.stages.length-1,reviews=reviewState(cases,elapsedMs||0);
    var graph=network(cases,selectedAgent,motion),activities=activity(cases,item,session);
    return {factoryId:factoryId,plants:data.factories,cases:cases,item:item,flow:flow,index:index,stage:stage,waiting:waiting,selectedAgent:selectedAgent,involved:involved,nodes:graph.nodes,graph:graph,reviews:reviews,
      activities:activities,signals:session.events.map(function(event){return signalFor(cases,event.agentId,event.sequence);}).filter(Boolean),order:data.orders.find(function(order){return order.id===item.orderId;}),orders:orders(cases),systems:source.systems,
      inbox:inbox(cases,session,messageTab,reviews),logs:logs(cases,session),waveform:waveform(session,motion),phaseText:index===flow.stages.length-1?item.state:stage.name,
      evidence:flow.stages.slice(0,index+1).map(function(entry){return entry.artifact;}),agentDetail:involved?flow.work[selectedAgent.id]:'当前任务未调用本智能体，可选择其他任务查看参与情况。',
      counts:{agents:source.agents.filter(function(agent){return cases.some(function(entry){return source.flows[entry.id].agents.includes(agent.id);});}).length,tasks:cases.length,pending:reviews.length,closed:cases.filter(function(entry){return entry.state==='已闭环';}).length}};
  };
})();

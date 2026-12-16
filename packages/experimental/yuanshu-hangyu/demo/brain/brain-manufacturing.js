/** 厂长运营驾驶舱展示与选择编排；只读仿真场景，不执行改派、排产或审批。 */
(function () {
  "use strict";
  var data=window.HangyuOperating,source=data.manufacturing,panel=document.querySelector('[data-brain-panel="factory"]');
  var embeddedModes=new Map([['capacity','production'],['quality','quality'],['equipment','equipment'],['energy','energy']]);
  var factoryBusiness=new URLSearchParams(window.location.search).get('business'),host=document.querySelector(".brain-alt-views");
  if(!source||!host||!embeddedModes.has(factoryBusiness))return;
  if(!panel){panel=document.createElement("section");panel.className="brain-view factory-view";panel.dataset.brainPanel="factory";panel.setAttribute("aria-label","智能工厂");host.appendChild(panel);}
  var factoryId="hefei",selection={kind:"task",id:"HF-01"},orderFilter="all",attentionPinned=false;
  var factoryMode=embeddedModes.get(factoryBusiness);
  var attentionTab='business';
  panel.className="brain-view executive-view factory-director";
  /** 场景文字只作文本展示。 */
  function esc(value){return String(value===undefined||value===null?'—':value).replace(/[&<>"']/g,function(char){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char];});}
  /** 金额统一万元，产出单独使用件。 */
  function num(value){return value.toLocaleString('zh-CN',{maximumFractionDigits:1});}
  /** 区块标题保留必要业务口径。 */
  function head(title,note){return '<header class="fc-section-head"><h2>'+title+'</h2><span>'+note+'</span></header>';}
  /** 只交给共享图表容器绘制业务数据。 */
  function chart(key,spec){return '<div class="fc-chart" data-factory-chart="'+key+'" data-chart-spec="'+esc(JSON.stringify(spec))+'">正在绘制运行图表…</div>';}
  /** 顶部范围切换固定为四个工厂，不再先经过公司层级。 */
  function header(vm){return '<header class="fc-header"><h1>航宇智造<span>厂长运营台</span></h1><div class="fc-plants" role="group" aria-label="工厂范围">'+data.factories.map(function(plant){return '<button type="button" data-fc-plant="'+plant.id+'" aria-pressed="'+(plant.id===factoryId)+'">'+plant.name+'</button>';}).join('')+'</div><span class="fc-asof">2026 年度 <i></i> 运营截至 12-07 16:00</span><button type="button" class="fc-equipment-button" data-fc-equipment-desk title="查看本厂设备矩阵、排期与检修"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 5h16v12H4zM8 21h8m-4-4v4M8 9h3v4H8zm6 0h2m-2 4h2"/></svg>设备资源实态</button><button type="button" class="brain-sync-button" data-sync-status aria-label="数据同步状态" title="数据同步状态"><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 8a8 8 0 0 0-14-3L3 8m0-5v5h5M4 16a8 8 0 0 0 14 3l3-3m0 5v-5h-5"/></svg></button></header><div class="fc-status"><span class="fc-status-dot"></span><b>'+esc(vm.plant.name)+'运行关注</b><span>'+esc(vm.profile.focus)+'</span></div>';}
  /** 年度、当班与运营质量分列，避免不同口径合计。 */
  function metrics(vm){var p=vm.plant;return '<div class="fc-metrics">'+[
    ['年度产值完成',num(p.actual),'万元','目标 '+num(p.target)+' / 完成 '+vm.annualCompletion.toFixed(1)+'%'],
    ['全年产值预测',num(p.forecast),'万元',vm.annualGap?'预测缺口 '+num(vm.annualGap)+' 万元':'预计可达年度目标'],
    ['当班场景产出',num(vm.actual),'件','计划 '+vm.profile.shiftPlan+' / 完成 '+vm.shiftCompletion.toFixed(1)+'%'],
    ['重点订单任务',String(vm.orders.length),'笔',vm.orders.filter(function(item){return item.lead===factoryId;}).length+' 笔牵头 / '+vm.orders.filter(function(item){return item.lead!==factoryId;}).length+' 笔协同参与'],
    ['当前产能负荷',String(p.load),'%','关注瓶颈工序与接续窗口'],
    ['一次合格率',String(vm.quality),'%','目标 ≥ '+data.executive.qualityTarget+'%']
  ].map(function(item){return '<div><span>'+item[0]+'</span><b>'+item[1]+'<small>'+item[2]+'</small></b><p>'+item[3]+'</p></div>';}).join('')+'</div>';}
  /** 年度收入使用与CEO总览一致的财务口径。 */
  function annual(vm){var f=vm.finance;return '<section class="fc-panel fc-annual">'+head('全年经营兑现','营业收入 / 万元')+chart('annual',vm.revenue)+'<div class="fc-finance"><span>年度目标<b>'+num(f.target)+'</b></span><span>预计全年<b>'+num(f.forecast)+'</b></span><span>累计毛利<b>'+num(f.gross)+'</b></span></div><div class="fc-footnote">财务结账至 11 月，12 月为预测；产值与收入分别统计</div></section>';}
  /** 排程显示计划窗口及开工条件，不把受阻工单画为正在执行。 */
  function schedule(vm){return '<section class="fc-panel fc-schedule">'+head('未来七天生产排程','12 月 07—13 日 / 点击排程查看保障条件')+'<div class="fc-legend"><span><i></i>正常执行</span><span><i class="is-warning"></i>条件受阻 / 待确认</span><span><i class="is-planned"></i>计划 / 支援</span></div>'+chart('schedule',vm.gantt)+'<div class="fc-task-switch" role="group" aria-label="排程任务">'+vm.tasks.map(function(task){return '<button type="button" data-fc-task="'+task.id+'" aria-pressed="'+(selection.kind==='task'&&selection.id===task.id)+'"><span>'+esc(task.label)+'</span><em class="'+(task.risk?'is-warning':'')+'">'+esc(task.state)+'</em></button>';}).join('')+'</div></section>';}
  /** 重点订单比较独立承接与跨厂协同，明示当前工厂责任。 */
  function orders(vm){var orders=vm.orders.filter(function(order){return orderFilter==='all'||orderFilter==='lead'&&order.lead===factoryId||orderFilter==='cooperation'&&order.factories.length>1;});return '<section class="fc-panel fc-orders">'+head('订单与工单任务','重点订单')+'<div class="fc-order-filters">'+[['all','全部'],['lead','本厂牵头'],['cooperation','跨厂协同']].map(function(item){return '<button type="button" data-fc-filter="'+item[0]+'" aria-pressed="'+(orderFilter===item[0])+'">'+item[1]+'</button>';}).join('')+'</div><div class="fc-scroll">'+orders.map(function(order){var works=data.workOrders.filter(function(work){return work.factoryId===factoryId&&work.orderId===order.id;});return '<button type="button" class="fc-order" data-fc-order="'+order.id+'"><div><span>'+order.id+' / '+(order.lead===factoryId?'本厂牵头':'协同参与')+'</span><em class="'+(/风险|受阻/.test(order.status)?'is-warning':'')+'">'+order.status+'</em></div><h3>'+esc(order.name)+'</h3><p>'+works.map(function(work){return work.id+' '+work.name;}).join('、')+'</p><footer><span>交付 '+order.due.slice(5)+'</span><span>订单进度 '+order.progress+'%</span><span>'+num(order.amount)+' 万元</span></footer></button>';}).join('')+(orders.length?'':'<p class="fc-empty">当前工厂没有符合该范围的重点订单。</p>')+'</div></section>';}
  /** 保障按物料、设备、岗位、质量安全组织，点击后给出具体责任。 */
  function resources(vm){return '<section class="fc-panel fc-resources">'+head('运行保障','开工条件与当班责任')+'<div class="fc-resource-grid">'+vm.resources.map(function(item){return '<button type="button" data-fc-resource="'+item.id+'" class="'+(selection.kind==='resource'&&selection.id===item.id?'is-selected':'')+'"><span>'+item.name+'<i class="'+(item.risk?'is-warning':'')+'"></i></span><b>'+item.value+'</b><small>'+item.caption+'</small></button>';}).join('')+'</div><div class="fc-safety-note">'+esc(vm.profile.safety)+'</div></section>';}
  /** 跨厂按交接方向列出承诺，待确认不等于已完成。 */
  function cooperation(vm){return '<section class="fc-panel fc-cooperation">'+head('跨厂协同与交接','发出 / 接收 / 承诺回执')+'<div class="fc-scroll">'+vm.transfers.map(function(item){return '<button type="button" class="fc-transfer" data-fc-transfer="'+item.id+'"><div><b>'+item.direction+' '+item.peer+'</b><em class="is-warning">'+item.state+'</em></div><h3>'+esc(item.content)+'</h3><p>'+item.orderId+' / 交接 '+item.due+'</p><footer>'+esc(item.impact)+'</footer></button>';}).join('')+(vm.transfers.length?'':'<p class="fc-empty">本场景未登记跨厂交接。</p>')+'</div></section>';}
  /** 当前关注区统一展示排程、资源或交接的原因、责任和下一步。 */
  function detail(vm){
    var title='',status='',body='',owner='',next='',links='';
    if(selection.kind==='resource'){
      var resource=vm.resources.find(function(item){return item.id===selection.id;});
      title=resource.name;status=resource.risk?'需要保障':'条件就绪';body=resource.detail;owner=resource.owner;next=resource.risk?'确认责任与恢复时间，复核后再调整开工计划':'持续检查当班执行与交接记录';
    }else if(selection.kind==='transfer'){
      var transfer=vm.transfers.find(function(item){return item.id===selection.id;});
      title=transfer.direction+' '+transfer.peer+' / '+transfer.content;status=transfer.state;body=transfer.impact;owner=transfer.owner;next=transfer.next;
      links='<button type="button" data-fc-peer="'+(transfer.from===factoryId?transfer.to:transfer.from)+'">查看协同工厂</button><button type="button" data-fc-order-detail="'+transfer.orderId+'">订单详情</button>';
    }else{
      var task=vm.tasks.find(function(item){return item.id===selection.id;})||vm.tasks[0];selection={kind:'task',id:task.id};
      var machine=data.equipment.find(function(item){return item.id===task.equipmentId;}),person=data.people.find(function(item){return item.id===machine.personId;});
      title=task.label+' / '+machine.name;status=task.state;body=task.reason;owner=person.name+' / '+person.role;next=person.result+'；'+person.acceptance;
      links='<button type="button" data-fc-equipment="'+machine.id+'">设备运行</button><button type="button" data-fc-person="'+person.id+'">人员成果</button>'+(task.work?'<button type="button" data-fc-order-detail="'+task.work.orderId+'">订单详情</button>':'');
    }
    return '<section class="fc-current" aria-live="polite"><div class="fc-current-title"><span>与我相关 · 当前角色：本厂厂长 / 当前选中事项</span><h3>'+esc(title)+'</h3><b>'+esc(status)+'</b></div><div class="fc-current-body"><p>'+esc(body)+'</p><span>'+esc(owner)+'</span></div><div class="fc-current-next"><p>'+esc(next)+'</p><div>'+links+'</div></div></section>';
  }
  /** 经营关注独立于选择，始终呈现年度目标和交付约束。 */
  function business(vm){return '<section class="fc-business"><h2>经营关注</h2><p>全年产值预测 <b>'+num(vm.plant.forecast)+' 万元</b> / '+(vm.annualGap?'距目标 '+num(vm.annualGap)+' 万元':'预计可达目标')+'</p><p>'+esc(vm.profile.focus)+'</p><p>当班计划兑现 '+vm.shiftCompletion.toFixed(1)+'% / 待保障 '+vm.resources.filter(function(item){return item.risk;}).length+' 类</p></section>';}
  /** 风控中心与运营总览共用工厂选择，但按交付、协同、保障、现金重新组织。 */
  function isRisk(value){return /风险|受阻|短缺|缺料|等待|待|异常|超|逾期|阻塞/.test(String(value||""));}
  function riskOrders(vm){return vm.orders.filter(function(order){return isRisk(order.status);});}
  function riskItems(vm){
    var items=[];
    vm.tasks.filter(function(task){return task.risk;}).forEach(function(task){items.push({kind:"交付",title:task.label,state:task.state,detail:task.reason,owner:"生产 / 设备",due:task.start+" → "+task.end,work:task.work?task.work.id:null,progress:task.work?task.work.progress:null});});
    riskOrders(vm).forEach(function(order){items.push({kind:"订单",title:order.id+" / "+order.name,state:order.status,detail:"交付 "+order.due.slice(5),owner:(order.lead===factoryId?"本厂牵头":"协同参与"),due:order.due.slice(5),order:order.id,progress:order.progress});});
    vm.transfers.forEach(function(item){items.push({kind:"协同",title:item.direction+" "+item.peer+" · "+item.content,state:item.state,detail:item.impact,owner:item.owner,due:item.due});});
    vm.resources.filter(function(item){return item.risk;}).forEach(function(item){items.push({kind:"保障",title:item.name+" "+item.value,state:"待补齐",detail:item.detail,owner:item.owner,due:item.caption});});
    if(vm.finance&&vm.finance.overdue)items.push({kind:"现金",title:"逾期应收 "+num(vm.finance.overdue)+" 万元",state:"待回收",detail:"回款达成 "+vm.finance.cashRate.toFixed(1)+"% · 毛利率 "+vm.finance.margin.toFixed(1)+"%",owner:"财务 / 销售",due:"本月"});
    return items;
  }
  function riskMetrics(vm,items){
    var delivery=riskOrders(vm).length, machines=Math.max(0,vm.machines.length-vm.available);
    var kitGap=Math.max(0,vm.profile.kitTotal-vm.profile.kitReady), inspectionGap=Math.max(0,vm.profile.inspectionTotal-vm.profile.inspectionDone);
    return '<div class="fc-metrics fc-risk-metrics">'+[
      ['风险事项',String(items.length),'项','交付 / 协同 / 保障 / 现金'],
      ['交付风险订单',String(delivery),'单','当前工厂重点订单'],
      ['设备异常',String(machines),'台','影响开工与接续'],
      ['物料缺口',String(kitGap),'项','齐套 '+vm.profile.kitReady+' / '+vm.profile.kitTotal],
      ['安全巡检缺口',String(inspectionGap),'项','复产与交接前置'],
      ['逾期应收',num(vm.finance?vm.finance.overdue:0),'万元','现金风险']
    ].map(function(item){return '<div><span>'+item[0]+'</span><b>'+item[1]+'<small>'+item[2]+'</small></b><p>'+item[3]+'</p></div>';}).join('')+'</div>';
  }
  function riskInsights(vm){
    var task=vm.tasks.filter(function(item){return /设备受阻|缺料等待|待前序/.test(item.state);})[0];
    var owners=vm.transfers.map(function(item){return item.direction+" "+item.peer;}).join("、");
    return '<div class="ceo-insights">'+
      '<article class="ceo-insight is-warn"><span>交付阻断</span><b>'+esc(task?task.label:"交付风险可控")+'</b><p>'+esc(task?task.reason:"当前没有设备或物料阻断的排程任务。")+'</p><em>'+esc(task?task.state+" · "+(task.workOrderId||"排程"):"")+'</em></article>'+
      '<article class="ceo-insight is-warn"><span>协同承诺</span><b>'+vm.transfers.length+' 项跨厂交接待回执</b><p>'+esc(owners||"本场景未登记跨厂交接。")+'</p><em>最早 '+esc(vm.transfers[0]?vm.transfers[0].due:"—")+'</em></article>'+
      '<article class="ceo-insight is-good"><span>保障口径</span><b>齐套 '+vm.profile.kitReady+' / '+vm.profile.kitTotal+' · 巡检 '+vm.profile.inspectionDone+' / '+vm.profile.inspectionTotal+'</b><p>'+esc(vm.profile.safety)+'</p><em>逾期应收 '+num(vm.finance?vm.finance.overdue:0)+' 万元</em></article>'+
      '</div>';
  }
  function riskPage(vm){    var items=riskItems(vm), kinds=["交付","订单","协同","保障","现金"];
    var counts=kinds.map(function(kind){return {name:kind,count:items.filter(function(item){return item.kind===kind;}).length};});
    var max=Math.max(1,...counts.map(function(item){return item.count;}));
    var rows=items.map(function(item){return '<article class="fc-risk-item"><div><span>'+item.kind+'</span><b>'+esc(item.state)+'</b></div><h3>'+esc(item.title)+'</h3><p>'+esc(item.detail)+(item.order?' · 订单进度 <b data-live-order="'+item.order+'">'+item.progress+'%</b>':item.work?' · 工单进度 <b data-live-work="'+item.work+'">'+item.progress+'%</b>':'')+'</p><footer><span>'+esc(item.owner)+'</span><time>'+esc(item.due)+'</time></footer></article>';}).join("");
    var structure=counts.map(function(item){return '<div class="fc-risk-bar"><span>'+item.name+'</span><i><b style="width:'+Math.max(4,item.count/max*100)+'%"></b></i><em>'+item.count+'</em></div>';}).join("");
    var f=vm.finance||{}, gap=Math.max(0,vm.profile.inspectionTotal-vm.profile.inspectionDone);
    var impact=items.filter(function(item){return item.kind==="订单"||item.kind==="交付";}).slice(0,4).map(function(item){return '<div class="fc-impact-row"><span>'+esc(item.title)+'</span><em>'+esc(item.state)+'</em>'+(item.order?'<b data-live-order="'+item.order+'">'+item.progress+'%</b>':item.work?'<b data-live-work="'+item.work+'">'+item.progress+'%</b>':'')+'</div>';}).join("");
    return riskMetrics(vm,items)+riskInsights(vm)+'<div class="fc-risk-layout"><section class="fc-panel fc-risk-list">'+head('风险清单','按交付影响排序 / 共 '+items.length+' 项')+'<div class="fc-scroll"><div class="fc-risk-grid">'+(rows||'<p class="fc-empty">当前工厂没有登记风险事项。</p>')+'</div></div></section><div class="fc-risk-lower"><section class="fc-panel fc-risk-structure">'+head('风险结构','交付 / 订单 / 协同 / 保障 / 现金')+'<div class="fc-risk-bars">'+structure+'</div></section><section class="fc-panel fc-risk-cash">'+head('现金与质量','工厂口径')+'<div class="fc-risk-facts"><span>逾期应收<b>'+num(f.overdue||0)+'</b> 万元</span><span>回款达成<b>'+(f.cashRate||0).toFixed(1)+'</b>%</span><span>毛利率<b>'+(f.margin||0).toFixed(1)+'</b>%</span><span>巡检缺口<b>'+gap+'</b> 项</span><span>一次合格率<b>'+vm.quality+'</b>%</span></div></section><section class="fc-panel fc-risk-impact">'+head('交付影响','订单 / 工单进度')+'<div class="fc-impact-list">'+(impact||'<p class="fc-empty">当前没有交付影响项。</p>')+'</div></section></div></div>';
  }
  /** 实时仿真只更新风险清单里的进度数字，不重绘整页。 */
  function refreshRisk(root){
    if(!root)return;
    var orders=window.HangyuOperating.orders||[],works=window.HangyuOperating.workOrders||[];
    root.querySelectorAll('[data-live-order]').forEach(function(node){var order=orders.filter(function(item){return item.id===node.dataset.liveOrder;})[0];if(order)node.textContent=order.progress+'%';});
    root.querySelectorAll('[data-live-work]').forEach(function(node){var work=works.filter(function(item){return item.id===node.dataset.liveWork;})[0];if(work)node.textContent=work.progress+'%';});
  }
  function modeBar(vm){
    var items=factoryMode==="risk"?riskItems(vm):null;
    var pages=window.HangyuFactoryPages,pageNote=pages&&pages.note?pages.note(factoryMode,vm,{num:num}):"";
    var note=factoryMode==="risk"?"风险事项 "+items.length+" 项 · 交付风险 "+riskOrders(vm).length+" 单 · 逾期应收 "+num(vm.finance?vm.finance.overdue:0)+" 万元":pageNote||("当班计划兑现 "+vm.shiftCompletion.toFixed(1)+"% · 待保障 "+vm.resources.filter(function(item){return item.risk;}).length+" 类");
    var live="";
    if(factoryMode==="risk"){var paused=window.HangyuLive&&window.HangyuLive.paused;live='<span class="ceo-live"><i></i>实时仿真 <b data-live-tick>'+(window.HangyuLive?window.HangyuLive.tick:0)+'</b><button type="button" data-live-toggle aria-pressed="'+paused+'">'+(paused?"继续":"暂停")+'</button></span>';}
    return '<div class="fc-mode-bar"><div class="fc-mode-tabs" role="tablist" aria-label="智能工厂视图">'+[["operation","运营总览"],["production","生产执行"],["equipment","设备与能耗"],["quality","质量追溯"],["material","物料齐套"],["risk","风控中心"]].map(function(item){return '<button type="button" role="tab" data-fc-mode="'+item[0]+'" aria-selected="'+(factoryMode===item[0])+'" aria-pressed="'+(factoryMode===item[0])+'">'+item[1]+'</button>';}).join('')+'</div><span class="fc-mode-note">'+esc(note)+'</span>'+live+'</div>';
  }
  function operationPage(vm){return metrics(vm)+'<div class="fc-main">'+annual(vm)+schedule(vm)+'</div><div class="fc-bottom">'+orders(vm)+resources(vm)+cooperation(vm)+'</div>';}
  /** 运营总览与风控中心保持原有骨架，其余分页交给运行分页模块绘制。 */
  function pageContent(vm){var pages=window.HangyuFactoryPages;if(factoryMode==="risk")return riskPage(vm);return pages&&pages[factoryMode]?pages[factoryMode](vm,{esc:esc,num:num,head:head,chart:chart}):operationPage(vm);}
  /** 经营关注与与我相关沿用全局总览的右侧栏和页签，不再占底部高度。 */
  function attentionRail(vm){
    if(factoryMode==='energy')return '<aside class="fc-rail fc-assistant-rail" aria-label="智能问答"><div class="attention-assistant-target" data-assistant-target></div></aside>';
    return '<aside class="fc-rail ceo-rail"><div class="ceo-rail-tabs" role="tablist" aria-label="经营关注、与我相关和智能问答">'+
      '<button type="button" role="tab" id="fc-attention-tab-business" aria-controls="fc-attention-business" data-attention-tab="business" aria-selected="'+(attentionTab==='business')+'">经营关注 <b data-attention-count="business">0</b></button>'+
      '<button type="button" role="tab" id="fc-attention-tab-personal" aria-controls="fc-attention-personal" data-attention-tab="personal" aria-selected="'+(attentionTab==='personal')+'">与我相关 <b data-attention-count="personal">0</b></button>'+
      '<button type="button" role="tab" id="fc-attention-tab-assistant" aria-controls="fc-attention-assistant" data-attention-tab="assistant" aria-selected="'+(attentionTab==='assistant')+'">智能问答</button>'+
      '</div><div class="fc-attention attention-host" data-attention-tabs="true">'+
      '<section id="fc-attention-business" aria-labelledby="fc-attention-tab-business" data-attention-pane="business"'+(attentionTab==='business'?'':' hidden')+'>'+business(vm)+'</section>'+
      '<section id="fc-attention-personal" aria-labelledby="fc-attention-tab-personal" data-attention-pane="personal"'+(attentionTab==='personal'?'':' hidden')+'>'+detail(vm)+'</section>'+
      '<section id="fc-attention-assistant" aria-labelledby="fc-attention-tab-assistant" data-attention-pane="assistant"'+(attentionTab==='assistant'?'':' hidden')+'><div class="attention-assistant-target" data-assistant-target></div></section>'+
      '</div></aside>';
  }
  /** 只重绘当前工厂，年度与排程图由共享适配器负责释放重建。 */
  function render(){var vm=source.select(factoryId);if(!vm)return;window.dispatchEvent(new CustomEvent('hangyu-factory-before-render'));panel.dataset.factoryId=factoryId;panel.innerHTML='<div class="fc-page">'+header(vm)+modeBar(vm)+'<div class="fc-layout"><div class="fc-content">'+pageContent(vm)+'</div>'+attentionRail(vm)+'</div>'+'<footer class="fc-footer"><span>开工、替代与改派均需复核</span><span>场景资源口径 / 北京时间</span></footer></div>';if(factoryMode==='energy'&&window.HangyuAssistantMountFixed)window.HangyuAssistantMountFixed(panel);else if(window.HangyuAttentionMount)window.HangyuAttentionMount(panel,'factory',[factoryId],attentionPinned);window.dispatchEvent(new CustomEvent('hangyu-factory-render'));}
  /** 工厂切换保留运营全貌，清空上一个工厂的选择。 */
  function openFactory(id){if(!source.profiles[id])return;factoryId=id;attentionPinned=false;selection={kind:'task',id:source.profiles[id].tasks[0].id};orderFilter='all';render();}
  panel.addEventListener('click',function(event){var button=event.target.closest('button');if(!button)return;
    if(button.dataset.fcMode){factoryMode=button.dataset.fcMode;render();return;}
    if(button.hasAttribute('data-live-toggle')){if(window.HangyuLive){window.HangyuLive.toggle();render();}return;}
    if(button.hasAttribute('data-fc-equipment-desk')){window.HangyuOperatingUI.navigate('equipment',{factoryId:factoryId});return;}
    if(button.dataset.fcPlant||button.dataset.fcPeer){openFactory(button.dataset.fcPlant||button.dataset.fcPeer);return;}
    if(button.dataset.fcFilter){orderFilter=button.dataset.fcFilter;render();return;}
    var kind=button.dataset.fcTask?'task':button.dataset.fcResource?'resource':button.dataset.fcTransfer?'transfer':null;
    if(kind){attentionPinned=true;selection={kind:kind,id:button.dataset.fcTask||button.dataset.fcResource||button.dataset.fcTransfer};render();return;}
    if(button.dataset.fcOrder||button.dataset.fcOrderDetail)window.HangyuOperatingUI.openOrder(button.dataset.fcOrder||button.dataset.fcOrderDetail);
    if(button.dataset.fcEquipment)window.HangyuOperatingUI.navigate('equipment',{equipmentId:button.dataset.fcEquipment});
    if(button.dataset.fcPerson)window.HangyuOperatingUI.navigate('people',{personId:button.dataset.fcPerson});
  });
  panel.addEventListener('hangyu-attention-tab',function(event){if(event.detail&&event.detail.channel)attentionTab=event.detail.channel;});
  window.addEventListener('hangyu-live-tick',function(){if(factoryMode!=='risk')return;refreshRisk(panel);var badge=panel.querySelector('[data-live-tick]');if(badge&&window.HangyuLive)badge.textContent=window.HangyuLive.tick;});
  window.addEventListener('hangyu-operating-navigate',function(event){
    if(event.detail.view!=='factory')return;
    var context=event.detail.context;
    if(embeddedModes.has(context.business))factoryMode=embeddedModes.get(context.business);
    openFactory(context.factoryId||factoryId);
  });
  window.addEventListener('hangyu-factory-chart-select',function(event){var task=source.profiles[factoryId].tasks[event.detail.index];if(task){attentionPinned=true;selection={kind:'task',id:task.id};render();}});
  window.HangyuManufacturing={openFactory:openFactory};
  render();
})();

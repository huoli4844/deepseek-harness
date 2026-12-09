/** 厂长运营驾驶舱展示与选择编排；只读仿真场景，不执行改派、排产或审批。 */
(function () {
  "use strict";
  var data=window.HangyuOperating,source=data.manufacturing,panel=document.querySelector('[data-brain-panel="factory"]');
  if(!source||!panel)return;
  var factoryId="hefei",selection={kind:"task",id:"HF-01"},orderFilter="all",attentionPinned=false;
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
  /** 只重绘当前工厂，年度与排程图由共享适配器负责释放重建。 */
  function render(){var vm=source.select(factoryId);if(!vm)return;window.dispatchEvent(new CustomEvent('hangyu-factory-before-render'));panel.dataset.factoryId=factoryId;panel.innerHTML='<div class="fc-page">'+header(vm)+metrics(vm)+'<div class="fc-main">'+annual(vm)+schedule(vm)+'</div><div class="fc-bottom">'+orders(vm)+resources(vm)+cooperation(vm)+'</div><div class="fc-attention">'+business(vm)+detail(vm)+'</div>'+'<footer class="fc-footer"><span>开工、替代与改派均需复核</span><span>场景资源口径 / 北京时间</span></footer></div>';if(window.HangyuAttentionMount)window.HangyuAttentionMount(panel,'factory',[factoryId],attentionPinned);window.dispatchEvent(new CustomEvent('hangyu-factory-render'));}
  /** 工厂切换保留运营全貌，清空上一个工厂的选择。 */
  function openFactory(id){if(!source.profiles[id])return;factoryId=id;attentionPinned=false;selection={kind:'task',id:source.profiles[id].tasks[0].id};orderFilter='all';render();}
  panel.addEventListener('click',function(event){var button=event.target.closest('button');if(!button)return;
    if(button.hasAttribute('data-fc-equipment-desk')){window.HangyuOperatingUI.navigate('equipment',{factoryId:factoryId});return;}
    if(button.dataset.fcPlant||button.dataset.fcPeer){openFactory(button.dataset.fcPlant||button.dataset.fcPeer);return;}
    if(button.dataset.fcFilter){orderFilter=button.dataset.fcFilter;render();return;}
    var kind=button.dataset.fcTask?'task':button.dataset.fcResource?'resource':button.dataset.fcTransfer?'transfer':null;
    if(kind){attentionPinned=true;selection={kind:kind,id:button.dataset.fcTask||button.dataset.fcResource||button.dataset.fcTransfer};render();return;}
    if(button.dataset.fcOrder||button.dataset.fcOrderDetail)window.HangyuOperatingUI.openOrder(button.dataset.fcOrder||button.dataset.fcOrderDetail);
    if(button.dataset.fcEquipment)window.HangyuOperatingUI.navigate('equipment',{equipmentId:button.dataset.fcEquipment});
    if(button.dataset.fcPerson)window.HangyuOperatingUI.navigate('people',{personId:button.dataset.fcPerson});
  });
  window.addEventListener('hangyu-operating-navigate',function(event){if(event.detail.view==='factory')openFactory(event.detail.context.factoryId||factoryId);});
  window.addEventListener('hangyu-factory-chart-select',function(event){var task=source.profiles[factoryId].tasks[event.detail.index];if(task){attentionPinned=true;selection={kind:'task',id:task.id};render();}});
  window.HangyuManufacturing={openFactory:openFactory};
  render();
})();

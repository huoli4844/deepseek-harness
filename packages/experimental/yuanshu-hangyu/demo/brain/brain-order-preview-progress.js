/** 预演过程的阶段投影与展示；只说明快照核对步骤，不调用模型或声称已连接实时业务系统。 */
(function(){
  'use strict';
  var api=window.HangyuOrderPreview;
  function esc(value){return String(value).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  /** 默认十秒完成阶段展示，记录数量由当前参与工厂的快照计算。 */
  api.progressView=function(snapshot,elapsed){
    if(elapsed===null)return '<section class="opv-waiting"><div class="opv-process-mark" aria-hidden="true">✧</div><h3>等待订单效益预演</h3><p>完善左侧订单与保障条件，点击「计算成本与排期方案」。</p><small>将核对在手订单、设备排期、检修与成本口径，比较可行路线及预计交付时间。</small></section>';
    var ids=snapshot.plants.map(function(p){return p.id;}),equipment=snapshot.equipment.filter(function(e){return ids.includes(e.factoryId);}),equipmentIds=equipment.map(function(e){return e.id;}),
      tasks=snapshot.tasks.filter(function(t){return equipmentIds.includes(t.equipmentId);}),maintenance=snapshot.maintenance.filter(function(m){return equipmentIds.includes(m.equipmentId);}),
      orders=snapshot.orders||[],percent=Math.min(100,Math.max(0,Math.floor(elapsed/100))),current=Math.min(4,Math.floor(elapsed/2000));
    var steps=[
      ['归集工厂与订单资料',snapshot.plants.map(function(p){return p.name;}).join(' / ')+' · '+orders.length+' 笔重点订单'+(orders.length?' · '+orders.map(function(o){return o.id;}).join('、'):'')],
      ['核对设备与已有排产',equipment.length+' 台设备 · '+tasks.length+' 项占用窗口 · '+maintenance.length+' 项检修计划'],
      ['分析开工条件与协同约束','核对补料日期、设备恢复假设、当班人员与跨厂交接条件'],
      ['测算成本与排期路线','归集十一项成本，比较单厂生产与跨厂协同的产能占用、毛利和交付时间'],
      ['汇总候选方案与风险','整理预计完工时间、交付余量、效益对比和需人工复核的前提']
    ];
    return '<section class="opv-processing"><header><span class="opv-process-mark" aria-hidden="true">✧</span><h3>订单效益推演中</h3><p role="status">'+steps[current][0]+'</p></header><div class="opv-progress-heading"><span>资料归集 → 约束核对 → 方案比较</span><b>'+percent+'%</b></div><div class="opv-progress-track" role="progressbar" aria-label="订单效益预演进度" aria-valuemin="0" aria-valuemax="100" aria-valuenow="'+percent+'"><i style="width:'+percent+'%"></i></div><ol>'+steps.map(function(step,i){return '<li class="'+(i<current?'is-complete':i===current?'is-current':'')+'"><span aria-hidden="true">'+(i<current?'✓':String(i+1).padStart(2,'0'))+'</span><div><b>'+step[0]+'</b><p>'+esc(step[1])+'</p></div><small>'+(i<current?'已核对':i===current?'进行中':'待处理')+'</small></li>';}).join('')+'</ol><footer>本次按运营快照与输入条件进行预演，结果供方案复核。</footer></section>';
  };
})();

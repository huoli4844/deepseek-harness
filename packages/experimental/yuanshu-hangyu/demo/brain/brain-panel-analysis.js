/** 面板分析弹窗容器；管理七秒阶段播放与关闭清理，不调用实时AI或执行业务写入。 */
(function(){
  'use strict';
  var dialog=null,timer=null,opener=null;
  function esc(v){return String(v).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  /** 仅对原文中的数字及明确风险词加视觉标记；不根据颜色另行推断业务结论。 */
  function highlight(value){return String(value).split(/(\d[\d,]*(?:\.\d+)?\s*(?:万元|万|%|小时|h|件|台|笔|组)|缺口|超出|逾期|受阻|故障|待前序|待确认|未验收|不能|未经确认|不重复扣除|不计算或宣称OEE)/g).map(function(part){
    if(/^\d/.test(part))return '<strong class="panel-ai-number">'+esc(part)+'</strong>';
    if(/^(缺口|超出|逾期|受阻|故障|待前序|待确认|未验收|不能|未经确认|不重复扣除|不计算或宣称OEE)$/.test(part))return '<strong class="panel-ai-risk">'+esc(part)+'</strong>';
    return esc(part);
  }).join('');}
  var icon='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" aria-hidden="true"><path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5Z"/><path d="m20 2 .7 2.3L23 5l-2.3.7L20 8l-.7-2.3L17 5l2.3-.7Z"/></svg>';
  function mount(){document.querySelectorAll('[data-brain-panel="overview"], [data-brain-panel="factory"], [data-brain-panel="equipment"]').forEach(function(panel){
    panel.querySelectorAll('.ceo-section-head h2,.fc-section-head h2,.ed-section-head h2,.ceo-metric>span,.fc-metrics>div>span,.ed-metrics>div>span').forEach(function(title){
      if(title.querySelector('[data-panel-ai]'))return;var button=document.createElement('button');button.type='button';button.className='panel-ai-button';button.dataset.panelAi=title.textContent.trim();button.title='AI分析 · '+button.dataset.panelAi;button.setAttribute('aria-label',button.title);button.innerHTML=icon;title.appendChild(button);
    });
  });}
  function context(panel,title){var chosen=panel.querySelector('[data-ed-machine][aria-pressed="true"]'),filter=panel.querySelector('[data-ed-filter][aria-pressed="true"]'),range=panel.querySelector('[data-ed-range][aria-pressed="true"]'),task=panel.querySelector('[data-ed-task][aria-pressed="true"]');
    return {page:panel.dataset.brainPanel,title:title,scope:panel.dataset.executiveScope||'all',ids:Array.from(panel.querySelectorAll('[data-exec-scope]')).map(function(b){return b.dataset.execScope;}).filter(function(id){return id!=='all';}),factoryId:panel.dataset.factoryId,equipmentId:chosen&&chosen.dataset.edMachine,filter:filter&&filter.dataset.edFilter,range:range&&range.dataset.edRange,taskId:task&&task.dataset.edTask};
  }
  function charts(report){return '<div class="panel-ai-charts">'+(report.charts||[]).map(function(chart){return '<section><h3>'+esc(chart.spec.title)+'</h3><div class="panel-ai-chart" data-analysis-chart data-chart-spec="'+esc(JSON.stringify(chart.spec))+'"></div><p>'+esc(chart.note)+'</p></section>';}).join('')+'</div>';}
  function close(){if(timer!==null)clearInterval(timer);timer=null;if(dialog){dialog.remove();dialog=null;window.dispatchEvent(new CustomEvent('hangyu-analysis-render'));}if(opener&&opener.isConnected)opener.focus({preventScroll:true});}
  function body(report,elapsed){var percent=Math.min(100,Math.floor(elapsed/70));if(elapsed<7000)return '<div class="panel-ai-process"><span>'+icon+'</span><h3>正在分析 '+esc(report.title)+'</h3><p role="status">'+['获取指标与关联资料','核对数据口径与异常','分析原因与业务影响','整理建议与关注优先级'][Math.min(3,Math.floor(elapsed/1750))]+'</p><progress max="100" value="'+percent+'" aria-label="AI分析进度"></progress><b>'+percent+'%</b><ul>'+report.reads.map(function(r,i){return '<li>'+ (elapsed>i*1750?'✓ ':'○ ')+esc(r)+'</li>';}).join('')+'</ul><small>分析范围：'+esc(report.scope)+'</small></div>';
    return '<p class="panel-ai-summary">'+highlight(report.summary)+'</p>'+charts(report)+'<div class="panel-ai-cards">'+report.cards.map(function(c){return '<article><h3>'+esc(c.angle)+'</h3><p class="panel-ai-facts"><span class="panel-ai-label">数据观察</span>'+highlight(c.fact)+'</p><p><span class="panel-ai-label">业务判断</span>'+highlight(c.meaning)+'</p><p class="panel-ai-action"><span class="panel-ai-label">建议行动</span>'+highlight(c.action)+'</p></article>';}).join('')+'</div><details><summary>查看依据与分析口径</summary><ul>'+report.evidence.map(function(e){return '<li>'+highlight(e)+'</li>';}).join('')+'</ul><p>'+esc(report.limitations)+'</p></details>';
  }
  document.addEventListener('click',function(event){var button=event.target.closest('[data-panel-ai]');if(!button)return;event.preventDefault();event.stopPropagation();close();opener=button;var panel=button.closest('[data-brain-panel]'),report=window.HangyuPanelAnalysisModel(context(panel,button.dataset.panelAi));if(!report)return;
    openReport(report,panel);
  });
  function openReport(report,panel) {
    dialog=document.createElement('dialog');dialog.className='panel-ai-dialog';dialog.setAttribute('aria-label',report.title+' · AI分析');dialog.innerHTML='<header><div>'+icon+'<h2>'+esc(report.title)+' · AI分析</h2></div><button type="button" data-panel-ai-close aria-label="关闭AI分析">×</button></header><div class="panel-ai-context">'+esc(report.scope)+' · '+esc(report.asOf)+'</div><div class="panel-ai-body">'+body(report,0)+'</div><footer>基于当前运营快照与预设分析规则，建议供管理复核。</footer>';panel.appendChild(dialog);
    dialog.querySelector('[data-panel-ai-close]').addEventListener('click',close);dialog.addEventListener('cancel',function(e){e.preventDefault();close();});dialog.showModal();var started=Date.now();timer=setInterval(function(){if(!dialog)return;var elapsed=Date.now()-started;dialog.querySelector('.panel-ai-body').innerHTML=body(report,elapsed);if(elapsed>=7000){clearInterval(timer);timer=null;window.dispatchEvent(new CustomEvent('hangyu-analysis-render'));}},100);
  }
  ['hangyu-executive-render','hangyu-factory-render','hangyu-equipment-render'].forEach(function(name){window.addEventListener(name,mount);});
  window.addEventListener('hangyu-operating-navigate',close);
  window.addEventListener('hangyu-panel-ai-report',function(event){var detail=event.detail;if(!detail||!detail.report)return;close();opener=detail.opener;openReport(detail.report,detail.panel);});
  mount();
})();

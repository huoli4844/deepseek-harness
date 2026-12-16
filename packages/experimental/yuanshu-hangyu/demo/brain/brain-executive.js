/** CEO 总览单屏展示与范围切换；消费经营投影，不导航业务流程或执行经营决策。 */
(function () {
  "use strict";
  var source=window.HangyuOperating.executive,host=document.querySelector(".brain-alt-views"),selected="all";
  if(!source||!host||new URLSearchParams(window.location.search).get("business")!=="delivery")return;
  var visibleIds=source.plants.map(function(plant){return plant.id;}),theme="light",settingsOpen=false;
  var mode="business";
  var riskLevel="all",riskCell=null,railTab="business";
  var panel=document.createElement("section");
  panel.className="brain-view executive-view";
  panel.dataset.brainPanel="overview";
  panel.setAttribute("aria-label","全局经营总览");
  host.appendChild(panel);
  /** 场景文字只作纯文本呈现。 */
  function esc(value){return String(value).replace(/[&<>"']/g,function(char){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char];});}
  /** 金额统一以万元显示。 */
  function amount(value){return value.toLocaleString("zh-CN",{maximumFractionDigits:1});}
  /** 文字与方向同时表达同比，颜色不作为唯一判断依据。 */
  function comparison(label,item){return '<span class="ceo-yoy '+(item.delta<0?'is-down':'is-up')+'">'+label+' <b>'+(item.rate===null?'暂无可比基数':(item.delta<0?'↓ 下降 ':item.delta>0?'↑ 增长 ':'持平 ')+Math.abs(item.rate).toFixed(1)+'%')+'</b><small>较上年'+(item.delta<0?'减少 ': '增加 ')+amount(Math.abs(item.delta))+' 万元</small></span>';}
  /** 图表占位携带受控规范，由共享 ChartView 挂载。 */
  function chart(key,spec){return '<div class="ceo-chart" data-executive-chart="'+key+'" data-chart-spec="'+esc(JSON.stringify(spec))+'"><span class="ceo-chart-loading">正在绘制经营图表…</span></div>';}
  /** 统一经营区块头，避免大标题抢占图表空间。 */
  function heading(title,note){return '<header class="ceo-section-head"><h2>'+title+'</h2><span>'+note+'</span></header>';}
  /** 设置仅作用于本总览；未显示的工厂也从所有经营投影排除。 */
  function settings(){return '<section class="ceo-settings" id="ceo-settings" role="dialog" aria-label="经营总览设置" '+(settingsOpen?'':'hidden')+'><header><b>显示设置</b><button type="button" data-settings-close aria-label="关闭设置">关闭</button></header><fieldset><legend>界面主题</legend><div class="ceo-theme-options">'+[['dark','深色'],['light','浅色']].map(function(item){return '<button type="button" data-exec-theme="'+item[0]+'" aria-pressed="'+(theme===item[0])+'">'+item[1]+'</button>';}).join('')+'</div></fieldset><fieldset><legend>显示及参与计算的工厂</legend>'+source.plants.map(function(plant){return '<label><input type="checkbox" data-factory-toggle="'+plant.id+'" '+(visibleIds.includes(plant.id)?'checked':'')+'><span>'+plant.name+'</span><small>'+(visibleIds.includes(plant.id)?'参与计算':'已排除')+'</small></label>';}).join('')+'<p>取消勾选后，该厂从切换栏及全局订单、收入、现金、交付与风险范围中排除。</p></fieldset><footer>经营时点 '+source.asOf+' / 财务结账至 11 月</footer></section>';}
  /** 品牌、范围与设置保持同一行，工厂过多时只滚动范围栏。 */
  function header(){return '<header class="ceo-header"><div class="ceo-brand"><span class="ceo-live-dot"></span><h1>航宇智造<span>经营驾驶舱</span></h1></div><div class="ceo-scope" role="group" aria-label="经营范围">'+[{id:'all',name:'全局'}].concat(source.plants.filter(function(plant){return visibleIds.includes(plant.id);})).map(function(plant){return '<button type="button" data-exec-scope="'+plant.id+'" aria-pressed="'+(selected===plant.id)+'">'+plant.name+'</button>';}).join('')+'</div><span class="ceo-period" title="2026 年度｜财务已结账至 11 月 / 运营截至 12 月 07 日">2026 年度 <i></i> 财务已结账至 11 月 / 运营截至 12 月 07 日</span><button type="button" class="ceo-preview-button" data-preview-open data-preview-factories="'+visibleIds.join(',')+'" title="订单成本、产能与排期方案比较"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" aria-hidden="true"><path d="M4 5h16v14H4zM8 9h8M8 13h3m3 0h2m-8 3h8"/></svg>订单效益预演</button><button type="button" class="brain-sync-button" data-sync-status aria-label="数据同步状态" title="数据同步状态"><svg aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M20 8a8 8 0 0 0-14-3L3 8m0-5v5h5M4 16a8 8 0 0 0 14 3l3-3m0 5v-5h-5"/></svg></button><button type="button" class="ceo-settings-button" aria-label="设置" title="设置" data-settings-toggle aria-expanded="'+settingsOpen+'" aria-controls="ceo-settings"><svg class="ceo-settings-icon" aria-hidden="true" focusable="false" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m9 3-.5 2.1-1.7 1L4.7 5.5 2 10l1.6 1.5v2L2 15l2.7 4.5 2.1-.6 1.7 1L9 22h6l.5-2.1 1.7-1 2.1.6L22 15l-1.6-1.5v-2L22 10l-2.7-4.5-2.1.6-1.7-1L15 3Z"/><circle cx="12" cy="12.5" r="3.5"/></svg></button>'+settings()+'</header>';}
  /** 模式页签置于指标上方，经营与风险共用同一工厂范围。 */
  function modeBar(vm,rv){
    var note="";
    if(rv)note="高风险 "+rv.counts.high+" 项 · 风险敞口 "+amount(rv.counts.exposure)+" 万元";
    else if(vm&&mode==="market")note="新签订单 "+amount(vm.intake)+" · 订单收入比 "+vm.bookToBill.toFixed(2)+" · 金额单位：万元";
    else if(vm&&mode==="project"){var projectOrders=(window.HangyuOperating.orders||[]).filter(function(order){return vm.id==="all"||order.factories.indexOf(vm.id)>=0;});note="重点项目 "+projectOrders.length+" 个 · 12 月风险待交 "+amount(vm.risk)+" 万元";}
    else if(vm&&mode==="finance")note="毛利率 "+vm.margin.toFixed(1)+" · 成本偏差 "+(vm.costVariance>0?"+":"")+amount(vm.costVariance)+" 万元 · 金额单位：万元";
    else if(vm)note="订单收入比 "+vm.bookToBill.toFixed(2)+" · 在手订单覆盖 "+(vm.actual?(vm.backlog/(vm.actual/source.closedMonth)).toFixed(1):"0.0")+" 个月 · 金额单位：万元";
    var live="";
    if(mode==="project"){var paused=window.HangyuLive&&window.HangyuLive.paused;live='<span class="ceo-live"><i></i>实时仿真 <b data-live-tick>'+(window.HangyuLive?window.HangyuLive.tick:0)+'</b><button type="button" data-live-toggle aria-pressed="'+paused+'">'+(paused?"继续":"暂停")+'</button></span>';}
    return '<div class="ceo-mode-bar"><div class="ceo-mode-tabs" role="tablist" aria-label="经营总览模式">'+[["business","经营全局"],["market","市场中心"],["project","项目中心"],["finance","财务中心"],["risk","风控中心"]].map(function(item){return '<button type="button" role="tab" data-exec-mode="'+item[0]+'" aria-selected="'+(mode===item[0])+'" aria-pressed="'+(mode===item[0])+'">'+item[1]+'</button>';}).join('')+'</div><span class="ceo-mode-note">'+esc(note)+'</span>'+live+'</div>';
  }
  /** 八项指标覆盖订单、收入、交付、现金与营运资金，避免只看收入成本。 */
  function metrics(vm){
    var monthly=vm.actual/source.closedMonth;
    var rows=[
      ["新签订单",amount(vm.intake),"","订单收入比 "+vm.bookToBill.toFixed(2)],
      ["营业收入",amount(vm.actual),"","年度目标完成 "+(vm.actual/vm.target*100).toFixed(1)+"%"],
      ["在手订单",amount(vm.backlog),"","覆盖 "+(monthly?(vm.backlog/monthly).toFixed(1):"0.0")+" 个月"],
      ["综合毛利率",vm.margin.toFixed(1),"%","目标 ≥ "+source.marginTarget+"%"],
      ["准时交付率",vm.otd.toFixed(1),"%","目标 ≥ "+source.deliveryTarget+"%"],
      ["累计回款",amount(vm.cash),"","回款目标达成 "+vm.cashRate.toFixed(1)+"%"],
      ["逾期应收",amount(vm.overdue),"","占应收 "+vm.overdueRate.toFixed(1)+"%"],
      ["库存周转",vm.inventoryTurns.toFixed(1),"次","1—11 月 · 现金周期 "+Math.round(vm.cashCycle)+" 天"]
    ];
    var warning=[false,false,false,vm.margin<source.marginTarget,vm.otd<source.deliveryTarget,false,vm.overdue>0,false];
    return '<div class="ceo-metrics" aria-label="'+esc(vm.name)+'经营指标">'+rows.map(function(row,index){return '<div class="ceo-metric '+(warning[index]?'is-warning':'')+'"><span>'+row[0]+'</span><strong>'+row[1]+(row[2]?'<small>'+row[2]+'</small>':'')+'</strong><p>'+row[3]+'</p></div>';}).join("")+'</div>';
  }
  /** 订单客户、营运资金、质量供应、组织安全四项补充图表之外的经营全局。 */
  function globalFacts(vm){
    var monthly=vm.actual/source.closedMonth;
    return '<div class="ceo-global-facts">'+
      '<section><h3>订单与客户</h3><p>新签订单 <b>'+amount(vm.intake)+'</b> 万元 · 订单收入比 <b>'+vm.bookToBill.toFixed(2)+'</b></p><p>前两大客户 <b>'+vm.top2Share.toFixed(0)+'%</b> · 在手订单覆盖 <b>'+(monthly?(vm.backlog/monthly).toFixed(1):"0.0")+'</b> 个月</p></section>'+
      '<section><h3>现金与营运资金</h3><p>应收 <b>'+amount(vm.receivable)+'</b> · 存货 <b>'+amount(vm.inventory)+'</b> · 应付 <b>'+amount(vm.payables)+'</b> 万元</p><p>逾期率 <b>'+vm.overdueRate.toFixed(1)+'%</b> · 现金周期 <b>'+Math.round(vm.cashCycle)+'</b> 天</p></section>'+
      '<section><h3>质量与供应</h3><p>一次合格率 <b>'+vm.quality.toFixed(1)+'%</b> · 返工 <b>'+amount(vm.rework)+'</b> 万元</p><p>供应商达交 <b>'+vm.supplierOtd.toFixed(1)+'%</b> · 质量目标 '+source.qualityTarget+'%</p></section>'+
      '<section><h3>组织与安全</h3><p>在册 <b>'+amount(vm.headcount)+'</b> 人 · 流失率 <b>'+vm.attrition.toFixed(1)+'%</b></p><p>关键岗位缺口 <b>'+vm.keyGap+'</b> 人 · 安全事件 <b>'+vm.safety+'</b> 起</p></section>'+
      '</div>';
  }
  /** 工厂对比行提供键盘可操作的原位切换。 */
  function plantFacts(vm){
    return '<div class="ceo-plant-facts">'+vm.plants.map(function(plant){return '<button type="button" data-exec-factory="'+plant.id+'" aria-label="切换到'+plant.name+'工厂"><span>'+plant.name+'</span><b class="'+(plant.margin<source.marginTarget?'ceo-warn':'')+'">'+plant.margin.toFixed(1)+'%<small>毛利率</small></b><em>'+ (plant.forecast<plant.target?'缺口 '+amount(plant.target-plant.forecast):'超目标 '+amount(plant.forecast-plant.target))+'</em></button>';}).join("")+'</div>';
  }
  /** 交付图旁保留工厂负荷、达交与供应商保障，不混用金额单位。 */
  function operatingFacts(vm){
    return '<div class="ceo-operating-facts"><span>负荷 / 达交 / 供应商达交</span>'+vm.plants.map(function(plant){return '<span>'+plant.name+' <b>'+plant.load+'% / '+plant.delivery+'% / '+plant.supplierOtd+'%</b></span>';}).join('')+'</div>';
  }
  /** 同期同收入规模预算用于解释成本偏差，不把年度预算与累计成本比较。 */
  function costFacts(vm){return '<div class="ceo-chart-caption"><span>预算 <b>'+amount(vm.costBudget)+'</b></span><span class="'+(vm.costVariance>0?'ceo-warn':'')+'">'+(vm.costVariance>0?'超支 ':'节约 ')+amount(Math.abs(vm.costVariance))+' 万元 / '+(Math.abs(vm.costVariance)/vm.costBudget*100).toFixed(1)+'%</span><span>含返工 '+amount(vm.rework)+' 万元</span></div><div class="ceo-operating-facts">'+vm.costDetails.map(function(item){return '<span>'+item.name+' <b class="'+(item.variance>0?'ceo-warn':'')+'">'+(vm.id==='all'?(item.variance>0?'+':'')+amount(item.variance):item.share.toFixed(1)+'%')+'</b></span>';}).join('')+'</div>';}
  /** 管理关注呈现影响与待决策事项，不执行操作。 */
  function decisions(vm,attrs){
    return '<section class="ceo-decisions" '+(attrs||'')+'>'+heading('经营关注','影响 · 责任')+'<div class="ceo-decision-grid">'+vm.decisions.slice(0,2).map(function(item){
      var impact=item.id==='cash'&&vm.id!=='all'?vm.name+'逾期应收 '+amount(vm.overdue)+' 万元；需要明确回款承诺':item.impact;
      return '<article class="ceo-decision"><div><span>'+item.tag+'</span><b>'+item.status+'</b></div><h3>'+item.title+'</h3><p>'+impact+'</p><p class="ceo-next">'+item.action+'</p><footer>'+item.owner+'<time>'+item.deadline+'</time></footer></article>';
    }).join("")+'</div></section>';
  }
  /** CEO角色待办复用当前经营事项，不代表真实个人待办。 */
  function personal(vm,attrs){var item=vm.decisions[2]||vm.decisions[0];return '<section class="ceo-decisions ceo-personal" '+(attrs||'')+'>'+heading('我的关注','当前角色：CEO / 待跟进')+'<div class="ceo-decision-grid"><article class="ceo-decision"><div><span>方案复核</span><b>'+esc(item.status)+'</b></div><h3>'+esc(item.title)+'</h3><p class="ceo-next">'+esc(item.action)+'</p><footer>'+esc(item.owner)+'<time>'+esc(item.deadline)+'</time></footer></article></div></section>';}
  /** 右侧关注栏把经营关注与我的关注收进同一区域，用页签切换，主区让给指标与图表。 */
  function attentionRail(vm,active){
    var personalActive=active==='personal',assistantActive=active==='assistant';
    return '<aside class="ceo-rail" aria-label="经营关注与我的关注">'+
      '<div class="ceo-rail-tabs" role="tablist" aria-label="关注视图">'+
        '<button type="button" role="tab" id="ceo-attention-tab-business" data-attention-tab="business" aria-selected="'+(!personalActive&&!assistantActive)+'" aria-controls="ceo-attention-business">经营关注<b data-attention-count="business">'+vm.decisions.length+'</b></button>'+
        '<button type="button" role="tab" id="ceo-attention-tab-personal" data-attention-tab="personal" aria-selected="'+personalActive+'" aria-controls="ceo-attention-personal">我的关注<b data-attention-count="personal">1</b></button>'+
        '<button type="button" role="tab" id="ceo-attention-tab-assistant" data-attention-tab="assistant" aria-selected="'+assistantActive+'" aria-controls="ceo-attention-assistant">智能问答</button>'+
      '</div>'+
      '<div class="ceo-attention" data-attention-tabs="true">'+
        decisions(vm,'id="ceo-attention-business" role="tabpanel" aria-labelledby="ceo-attention-tab-business" data-attention-pane="business"')+
        personal(vm,'id="ceo-attention-personal" role="tabpanel" aria-labelledby="ceo-attention-tab-personal" data-attention-pane="personal" hidden')+
        '<section id="ceo-attention-assistant" role="tabpanel" aria-labelledby="ceo-attention-tab-assistant" data-attention-pane="assistant" hidden><div class="attention-assistant-target" data-assistant-target></div></section>'+
      '</div>'+
    '</aside>';
  }
  /** 经营页保留四张受控图表，右侧关注栏与风险页保持一致。 */
  function businessPage(vm,active){
    return '<div class="ceo-layout"><div class="ceo-main">'+metrics(vm)+
      '<div class="ceo-chart-grid"><section class="ceo-chart-panel ceo-revenue">'+heading('往年趋势与收入预测','2025 同期对比 · 2026 年 12 月为预测 / 万元')+chart('revenue',vm.charts.revenue)+'<div class="ceo-yoy-row">'+comparison('1—11 月累计同比',vm.ytdComparison)+comparison('全年预测同比',vm.forecastComparison)+'</div><div class="ceo-chart-caption"><span>年度目标 <b>'+amount(vm.target)+'</b></span><span>全年预测 <b>'+amount(vm.forecast)+'</b></span><span>新签订单 '+amount(vm.intake)+' 万元</span></div></section>'+
      '<section class="ceo-chart-panel ceo-contribution">'+heading(selected==='all'?'工厂收入与利润贡献':'本厂收入与利润贡献','毛利口径 / 点击工厂原位切换')+chart('contribution',vm.charts.contribution)+plantFacts(vm)+'</section>'+
      '<section class="ceo-chart-panel ceo-delivery">'+heading('未来三个月交付压力','按牵头工厂归属 / 万元')+chart('delivery',vm.charts.delivery)+'<div class="ceo-chart-caption"><span>在手订单 <b>'+amount(vm.backlog)+'</b></span><span class="ceo-warn">12 月风险待交 '+amount(vm.risk)+'</span><span>准时交付 '+vm.otd.toFixed(1)+'%</span></div>'+operatingFacts(vm)+'</section>'+
      '<section class="ceo-chart-panel ceo-cost">'+heading(selected==='all'?'工厂成本预算与偏差':'成本结构与预算偏差','1—11 月 · 同收入规模预算 / 万元')+chart('cost',vm.charts.cost)+costFacts(vm)+'</section></div>'+
      globalFacts(vm)+'</div>'+attentionRail(vm,active)+'</div>';
  }
  /** 市场 / 项目 / 财务中心共用经营页骨架，右侧关注栏保持同一交互。 */
  function centerPage(main,vm,active){
    return '<div class="ceo-layout"><div class="ceo-main ceo-center-main">'+main+'</div>'+attentionRail(vm,active)+'</div>';
  }
  /** 风险页同样保留右侧关注栏，默认切到“我的关注”承接个人待办。 */
  function riskPage(vm,rv,active){
    return '<div class="ceo-layout"><div class="ceo-main ceo-risk-main">'+
      window.HangyuExecutiveRisk.metrics(rv)+
      window.HangyuExecutiveRisk.page(rv,{level:riskLevel,cell:riskCell})+
      '</div>'+attentionRail(vm,active)+'</div>';
  }
  /** 切换范围与模式只重绘当前面板，不进入工厂或订单页面。 */
  function render(){
    var vm=source.select(selected,visibleIds);
    window.dispatchEvent(new CustomEvent("hangyu-executive-before-render"));
    panel.dataset.executiveScope=selected;
    panel.dataset.executiveMode=mode;
    panel.dataset.theme=theme;
    if(!vm){panel.innerHTML='<div class="ceo-page">'+header()+modeBar(null,null)+'<div class="ceo-empty"><h2>尚未选择参与展示的工厂</h2><p>打开设置，勾选工厂后即可查看经营与风险数据。</p><button type="button" data-settings-toggle>选择工厂</button></div></div>';if(window.HangyuAttentionMount)window.HangyuAttentionMount(panel,"overview",[],false);return;}
    var rv=mode==='risk'?source.riskView(selected,visibleIds):null;
    var content=rv?riskPage(vm,rv,railTab):(mode==='market'||mode==='project'||mode==='finance')?centerPage(window.HangyuExecutiveCenters[mode](vm),vm,railTab):businessPage(vm,railTab);
    panel.innerHTML='<div class="ceo-page">'+header()+modeBar(vm,rv)+content+'</div>';
    if(window.HangyuAttentionMount)window.HangyuAttentionMount(panel,"overview",vm.plants.map(function(item){return item.id;}),false);
    window.dispatchEvent(new CustomEvent("hangyu-executive-render"));
  }
  panel.addEventListener('click',function(event){
    var button=event.target.closest('button');if(!button)return;
    if(button.hasAttribute('data-settings-toggle')||button.hasAttribute('data-settings-close')){settingsOpen=button.hasAttribute('data-settings-toggle')?!settingsOpen:false;panel.querySelector('.ceo-settings').hidden=!settingsOpen;panel.querySelector('.ceo-settings-button').setAttribute('aria-expanded',String(settingsOpen));if(!settingsOpen)panel.querySelector('.ceo-settings-button').focus();return;}
    if(button.dataset.execTheme){theme=button.dataset.execTheme;panel.dataset.theme=theme;panel.querySelectorAll('[data-exec-theme]').forEach(function(item){item.setAttribute('aria-pressed',String(item.dataset.execTheme===theme));});return;}
    if(button.dataset.execMode){mode=button.dataset.execMode;railTab=mode==='risk'?'personal':'business';riskCell=null;render();panel.querySelector('[data-exec-mode="'+mode+'"]').focus();return;}
    if(button.hasAttribute('data-live-toggle')){if(window.HangyuLive){window.HangyuLive.toggle();render();}return;}
    if(button.dataset.riskLevel){riskLevel=button.dataset.riskLevel;render();panel.querySelector('[data-risk-level="'+riskLevel+'"]').focus();return;}
    if(button.hasAttribute('data-risk-cell')){var cell=button.dataset.riskCell;riskCell=riskCell===cell?null:cell;render();var next=panel.querySelector('[data-risk-cell="'+cell+'"]');(next||panel.querySelector('[data-risk-level="all"]')).focus();return;}
    if(button.hasAttribute('data-risk-clear')){riskCell=null;render();panel.querySelector('[data-risk-level="all"]').focus();return;}
    if(!button.matches('[data-exec-scope], [data-exec-factory]'))return;
    selected=button.dataset.execScope||button.dataset.execFactory;settingsOpen=false;riskCell=null;render();panel.querySelector('[data-exec-scope="'+selected+'"]').focus({preventScroll:true});
  });
  panel.addEventListener('hangyu-attention-tab',function(event){if(event.detail&&event.detail.channel)railTab=event.detail.channel;});
  panel.addEventListener('change',function(event){var input=event.target;if(!input.matches('[data-factory-toggle]'))return;visibleIds=source.plants.filter(function(plant){return plant.id===input.dataset.factoryToggle?input.checked:visibleIds.includes(plant.id);}).map(function(plant){return plant.id;});if(selected!=='all'&&!visibleIds.includes(selected))selected='all';riskCell=null;render();panel.querySelector('[data-factory-toggle="'+input.dataset.factoryToggle+'"]').focus();});
  panel.addEventListener('keydown',function(event){if(event.key==='Escape'&&settingsOpen){settingsOpen=false;panel.querySelector('.ceo-settings').hidden=true;panel.querySelector('.ceo-settings-button').setAttribute('aria-expanded','false');panel.querySelector('.ceo-settings-button').focus();}});
  window.addEventListener('hangyu-live-tick',function(){if(mode!=='project')return;var gantt=panel.querySelector('.ceo-gantt');if(gantt&&window.HangyuExecutiveCenters)window.HangyuExecutiveCenters.refreshGantt(gantt);var badge=panel.querySelector('[data-live-tick]');if(badge&&window.HangyuLive)badge.textContent=window.HangyuLive.tick;});
  document.addEventListener('click',function(event){if(settingsOpen&&!event.target.closest('.ceo-settings, [data-settings-toggle]')){settingsOpen=false;panel.querySelector('.ceo-settings').hidden=true;panel.querySelector('.ceo-settings-button').setAttribute('aria-expanded','false');}});
  window.addEventListener('hangyu-operating-navigate',function(event){
    var context=event.detail.context;
    if(event.detail.view!=='overview'||!context||context.business!=='delivery')return;
    mode='business';settingsOpen=false;
    selected='all';
    render();
  });
  window.addEventListener('hangyu-executive-chart-select',function(event){var vm=source.select(selected,visibleIds),plant=vm&&vm.plants[event.detail.index];if(plant){selected=plant.id;settingsOpen=false;riskCell=null;render();}});
  render();
})();

/** 运营演示的导航与订单穿透：保持各页对象上下文一致；不改动原智能调度或执行后台写入。 */
(function () {
  "use strict";
  var data=window.HangyuOperating,previousFocus=null,drawer=null;
  /** 根据业务编号定位订单、工厂和工单。 */
  function factoryName(id) {var factory=data.factories.find(function(item){return item.id===id;});return factory?factory.name:id;}
  /** 切换内容视角并携带下钻上下文。 */
  function navigate(view,context) {
    if(view==='agents')view='dispatch';
    var valid=["dispatch","overview","factory","equipment","agents","people","analysis","geo"];
    if(!valid.includes(view))return;
    if(view==="geo"||view==="analysis")return;
    if(view!=="dispatch"&&!document.querySelector('[data-brain-panel="'+view+'"]'))return;
    document.body.dataset.brainView=view;
    document.body.classList.toggle("brain-alt-view",view!=="dispatch");
    document.querySelectorAll("[data-brain-panel]").forEach(function(panel){panel.classList.toggle("is-active",panel.dataset.brainPanel===view);});
    document.querySelectorAll("button[data-brain-view]").forEach(function(button){var selected=button.dataset.brainView===(view==='equipment'?'factory':view);button.classList.toggle("is-active",selected);if(selected)button.setAttribute("aria-current","page");else button.removeAttribute("aria-current");});
    document.body.classList.remove("brain-menu-open");
    window.dispatchEvent(new CustomEvent("hangyu-operating-navigate",{detail:{view:view,context:context||{}}}));
  }
  /** 关闭订单详情，并恢复键盘焦点。 */
  function closeOrder() {if(drawer){drawer.remove();drawer=null;}if(previousFocus&&previousFocus.isConnected)previousFocus.focus();}
  /** 从任何页面进入同一订单、工单、资源与成果链。 */
  function openOrder(id) {
    var order=data.orders.find(function(item){return item.id===id;});if(!order)return;
    closeOrder();previousFocus=document.activeElement;
    drawer=document.createElement("div");drawer.className="op-order-overlay";
    drawer.innerHTML='<section class="op-order-dialog" role="dialog" aria-modal="true" aria-label="订单 '+order.id+' 执行详情"><header><div><small>订单执行穿透</small><h2>'+order.id+'　'+order.name+'</h2></div><button type="button" data-close-order aria-label="关闭订单详情">关闭</button></header>'+
      '<div class="op-order-facts"><span>客户<b>'+order.customer+'</b></span><span>合同金额<b>'+order.amount+' 万元</b></span><span>交付窗口<b>'+order.due+'</b></span><span>订单进度<b>'+order.progress+'% / '+order.status+'</b></span><span>数量 / 已交付<b>'+order.quantity+' / '+order.delivered+' 件</b></span></div>'+
      '<div class="op-order-owner">牵头工厂 <button type="button" data-order-factory="'+order.lead+'">'+factoryName(order.lead)+'</button><span>'+ (order.factories.length>1?'跨厂协同 / '+order.factories.map(factoryName).join('、'):'单厂独立执行')+'</span></div>'+
      '<h3>协同工单与资源</h3><div class="op-work-chain">'+order.workOrders.map(function(id){var work=data.workOrders.find(function(item){return item.id===id;});var person=data.people.find(function(item){return item.id===work.personId;});return '<article><div><b>'+work.id+'</b><span>'+work.status+'</span></div><h4>'+factoryName(work.factoryId)+' / '+work.name+'</h4><div class="op-track"><i style="width:'+work.progress+'%"></i></div><p>'+work.progress+'%　'+work.result+'</p><footer><button type="button" data-order-factory="'+work.factoryId+'">部门与产线</button><button type="button" data-equipment="'+work.equipmentId+'">设备运行</button><button type="button" data-person="'+work.personId+'">'+person.name+'</button></footer></article>';}).join('')+'</div>'+
      '<h3>工作成果与验收</h3><div class="op-results">'+data.people.filter(function(person){return person.orderId===order.id;}).map(function(person){return '<button type="button" data-person="'+person.id+'"><b>'+person.name+' / '+person.role+'</b><span>'+person.result+'</span><em>'+person.acceptance+'</em></button>';}).join('')+'</div>'+
      '<div class="op-order-case">'+data.cases.filter(function(item){return item.orderId===order.id;}).map(function(item){return '<button type="button" data-case="'+item.id+'">问题闭环：'+item.title+'　'+item.state+'</button>';}).join('')+'</div><p class="op-honesty">金额属于订单合同额；订单进度、当日产出、年度产值分别统计，不能直接相加。数据截至：'+data.asOf+'</p></section>';
    document.body.appendChild(drawer);
    drawer.querySelector('[data-close-order]').addEventListener('click',closeOrder);
    drawer.addEventListener('click',function(event){if(event.target===drawer)closeOrder();});
    drawer.querySelectorAll('[data-order-factory]').forEach(function(button){button.addEventListener('click',function(){closeOrder();navigate('factory',{factoryId:button.dataset.orderFactory});});});
    [['data-equipment','equipment','equipmentId'],['data-person','people','personId'],['data-case','agents','caseId']].forEach(function(binding){drawer.querySelectorAll('['+binding[0]+']').forEach(function(button){button.addEventListener('click',function(){var context={};context[binding[2]]=button.getAttribute(binding[0]);closeOrder();navigate(binding[1],context);});});});
    drawer.querySelector('[data-close-order]').focus();
  }
  document.addEventListener('keydown',function(event){
    if(!drawer)return;if(event.key==='Escape'){closeOrder();return;}
    if(event.key==='Tab'){var nodes=drawer.querySelectorAll('button:not([disabled])'),first=nodes[0],last=nodes[nodes.length-1];if(event.shiftKey&&document.activeElement===first){event.preventDefault();last.focus();}else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first.focus();}}
  });
  window.HangyuOperatingUI={navigate:navigate,openOrder:openOrder,openFactory:function(id){navigate('factory',{factoryId:id});},closeOrder:closeOrder};
})();

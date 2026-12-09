/** 订单效益预演弹窗容器；管理会话输入、方案选择与焦点，不调用后台或发布生产计划。 */
(function(){
  'use strict';
  var api=window.HangyuOrderPreview,host=null,opener=null,state=null,timer=null;
  function defaults(){return {productId:'PA-02',customerId:'CUS-CHERY-HF',quantity:1200,price:112,release:'2026-12-08',due:'2027-01-15',materialDate:'2026-12-10',recoveryDate:'2026-12-10',dailyCapacity:api.templates.formingDaily,distance:26,transferKm:460,shippingDays:2};}
  function read(){var form=new FormData(host.querySelector('form')),input={};
    ['productId','customerId','release','due','materialDate','recoveryDate'].forEach(function(k){input[k]=String(form.get(k)||'');});
    ['quantity','price','dailyCapacity','distance','transferKm','shippingDays'].forEach(function(k){var value=form.get(k);input[k]=value===null||value===''?NaN:Number(value);});
    return input;
  }
  function render(preserveScroll){var results=host.querySelector('.opv-results'),input=host.querySelector('.opv-input'),top=preserveScroll&&results?results.scrollTop:0,inputTop=preserveScroll&&input?input.scrollTop:0;
    host.innerHTML=api.view(state.input,state.snapshot,state.result,state.selected,state.phase==='running'?0:null);var next=host.querySelector('.opv-results');if(next)next.scrollTop=top;host.querySelector('.opv-input').scrollTop=inputTop;
    host.querySelectorAll('.opv-input input,.opv-input select,.opv-input button').forEach(function(control){control.disabled=state.phase==='running';});window.dispatchEvent(new CustomEvent('hangyu-preview-render'));}
  function close(){if(timer!==null){clearInterval(timer);timer=null;}if(!host)return;host.remove();host=null;window.dispatchEvent(new CustomEvent('hangyu-preview-render'));if(opener&&opener.isConnected)opener.focus({preventScroll:true});}
  function calculate(){if(state.phase==='running')return;state.input=read();state.selected=null;state.result=api.evaluate(state.input,state.snapshot);
    if(state.result.errors.length){state.phase='ready';render();return;}
    var pending=state.result,started=Date.now();state.result=null;state.phase='running';render();
    timer=setInterval(function(){if(!host)return;var elapsed=Date.now()-started;
      if(elapsed>=10000){clearInterval(timer);timer=null;state.result=pending;state.phase='ready';render();return;}
      host.querySelector('.opv-output').innerHTML=api.progressView(state.snapshot,elapsed);
    },100);
  }
  document.addEventListener('click',function(event){var button=event.target.closest('[data-preview-open]');if(!button)return;
    if(host){host.querySelector('.opv-dialog').focus();return;}opener=button;
    var ids=(button.dataset.previewFactories||'').split(',').filter(Boolean),snapshot=api.snapshot(ids),input=defaults();
    snapshot.orders=window.HangyuOperating.orders.filter(function(order){return order.factories.some(function(id){return ids.includes(id);});});
    state={snapshot:snapshot,input:input,result:null,phase:'idle',selected:null};host=document.createElement('div');host.className='opv-host';button.closest('[data-brain-panel]').appendChild(host);
    host.addEventListener('click',function(e){if(e.target.closest('[data-preview-close]')){close();return;}if(e.target.closest('[data-preview-calculate]')){calculate();return;}var choice=e.target.closest('[data-preview-plan]');if(choice&&state.phase==='ready'){state.selected=choice.dataset.previewPlan;render(true);var selected=host.querySelector('[data-preview-plan="'+state.selected+'"]');if(selected)selected.focus({preventScroll:true});}});
    host.addEventListener('submit',function(e){if(!e.target.matches('#opv-form'))return;e.preventDefault();calculate();});
    host.addEventListener('input',function(){if(state.phase==='running')return;state.result=null;state.phase='idle';state.selected=null;host.querySelector('.opv-output').innerHTML=api.progressView(state.snapshot,null);window.dispatchEvent(new CustomEvent('hangyu-preview-render'));});
    host.addEventListener('change',function(e){var form=host.querySelector('form');if(e.target.name==='productId'){var product=api.templates.products.find(function(p){return p.id===e.target.value;});form.elements.price.value=product.listPrice;}
      if(e.target.name==='customerId')form.elements.distance.value=api.templates.customers.find(function(c){return c.id===e.target.value;}).distance;
      if(state.phase!=='running'){state.result=null;state.phase='idle';host.querySelector('.opv-output').innerHTML=api.progressView(state.snapshot,null);window.dispatchEvent(new CustomEvent('hangyu-preview-render'));}
    });
    host.addEventListener('toggle',function(e){if(e.target.matches('.opv-gantt-detail')&&e.target.open)window.dispatchEvent(new CustomEvent('hangyu-preview-render'));},true);
    host.addEventListener('keydown',function(e){if(e.key==='Enter'&&e.target.matches('.opv-input input')){e.preventDefault();calculate();return;}if(e.key==='Escape'){e.preventDefault();e.stopPropagation();close();return;}if(e.key!=='Tab')return;
      var controls=Array.from(host.querySelectorAll('button,input,select,summary,[tabindex="0"]')).filter(function(el){return !el.disabled&&el.getClientRects().length;}),first=controls[0],last=controls[controls.length-1];
      if(e.shiftKey&&(document.activeElement===first||document.activeElement.matches('.opv-dialog'))){e.preventDefault();last.focus();}else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
    });
    render();host.querySelector('.opv-dialog').focus();
  });
  window.addEventListener('hangyu-operating-navigate',function(){close();});
})();

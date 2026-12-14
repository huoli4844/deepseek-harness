/** 智能体指挥空间容器；驱动案例阶段、图谱选择和动效开关，不执行生产状态或审批写入。 */
(function(){
  'use strict';
  var source=window.HangyuOperating.agentDesk,panel=document.querySelector('[data-brain-panel="agents"]');if(!source||!panel)return;
  var reduced=window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var state={factoryId:'all',caseId:'CASE-025',agentId:'equipment',tick:0,signalTick:0,messageTab:'all',resourceTab:'log',waveExpanded:true,motion:!reduced,layout:{},session:{ticks:{},events:[],waveTick:0}};
  var startedAt=Date.now(),drag=null,suppressClickUntil=0,suppressedNode='';
  panel.className='brain-view executive-view agent-desk';
  function vm(){return source.select(state.factoryId,state.caseId,state.agentId,state.tick,state.motion,Date.now()-startedAt,state.signalTick,state.messageTab,state.session);}
  function updateGraph(){var view=vm();window.dispatchEvent(new CustomEvent('hangyu-agents-update',{detail:{graph:view.graph}}));}
  function render(preserve){var view=vm();if(!view)return;state.caseId=view.item.id;
    var focused=panel.contains(document.activeElement)&&document.activeElement.dataset.adDrag;
    var network=panel.querySelector('[data-agent-chart]'),wave=panel.querySelector('[data-agent-wave]'),keep=preserve!==false&&network&&network.querySelector('canvas')&&wave&&wave.querySelector('canvas');
    if(keep){network.remove();wave.remove();}else window.dispatchEvent(new CustomEvent('hangyu-agents-before-render'));
    panel.innerHTML=window.HangyuAgentsView(view,state);
    if(keep){panel.querySelector('[data-agent-chart]').replaceWith(network);panel.querySelector('[data-agent-wave]').replaceWith(wave);network.dataset.chartSpec=JSON.stringify(view.graph);updateGraph();window.dispatchEvent(new CustomEvent('hangyu-agents-wave',{detail:view.waveform}));}
    panel.dataset.caseId=view.item.id;panel.dataset.stage=String(view.index);window.dispatchEvent(new CustomEvent('hangyu-agents-render'));
    if(focused){var focusTarget=panel.querySelector('[data-ad-drag="'+focused+'"]');if(focusTarget)focusTarget.focus({preventScroll:true});}
  }
  panel.addEventListener('click',function(event){var button=event.target.closest('button');if(!button)return;
    if(Date.now()<suppressClickUntil&&button.dataset.adDrag===suppressedNode){event.preventDefault();return;}
    if(button.dataset.adResourceTab){selectResourceTab(button.dataset.adResourceTab);return;}
    if(button.hasAttribute('data-ad-wave-toggle')){toggleWave();return;}
    if(button.dataset.adTab){selectMessageTab(button.dataset.adTab);return;}
    if(button.dataset.adPlant){state.factoryId=button.dataset.adPlant;state.tick=0;render();}
    if(button.dataset.adCase){state.caseId=button.dataset.adCase;state.tick=0;state.agentId=null;render();}
    if(button.dataset.adAgent){state.agentId=button.dataset.adAgent;state.detail=true;render();}
    if(button.hasAttribute('data-ad-close')){state.detail=false;render();}
    if(button.hasAttribute('data-ad-motion')){state.motion=!state.motion;render(false);}
    if(button.hasAttribute('data-ad-layout-reset')){state.layout={};state.dialogPosition=null;render();}
    if(button.hasAttribute('data-ad-replay')){state.tick=0;render();}
    if(button.dataset.adOrder)window.HangyuOperatingUI.openOrder(button.dataset.adOrder);
  });
  window.addEventListener('hangyu-operating-navigate',function(event){if(event.detail.view!=='agents')return;var context=event.detail.context||{};
    if(context.caseId){state.caseId=context.caseId;state.factoryId='all';state.tick=0;}
    else if(context.factoryId){state.factoryId='all';state.tick=0;}
    render();
  });
  window.addEventListener('hangyu-agent-chart-select',function(event){var node=vm().nodes[event.detail.index];if(!node||node.key==='brain'||node.key.indexOf('port-')===0)return;
    if(node.key.indexOf('task-')===0){state.caseId=node.key.slice(5);state.tick=0;}
    else if(source.agents.some(function(agent){return agent.id===node.key;})){state.agentId=node.key;state.detail=true;}render();
  });
  function place(element,left,top){var dialog=element.dataset.adDrag==='inspector',arena=panel.querySelector(dialog?'.ad-page':'.ad-arena'),bounds=arena.getBoundingClientRect(),box=element.getBoundingClientRect();
    if(!bounds.width||!bounds.height)return;
    var point={left:Math.max(0,Math.min(left,bounds.width-box.width))/bounds.width*100,top:Math.max(0,Math.min(top,bounds.height-box.height))/bounds.height*100};
    if(dialog)state.dialogPosition=point;else state.layout[element.dataset.adDrag]=point;
    element.style.left=point.left+'%';element.style.top=point.top+'%';element.style.right='auto';
    if(!dialog)updateGraph();
  }
  panel.addEventListener('pointerdown',function(event){var element=event.target.closest('[data-ad-drag]');if(!element||event.button!==0)return;
    if(element.dataset.adDrag==='resources'&&!state.waveExpanded)return;
    if(['info','resources'].includes(element.dataset.adDrag)&&!event.target.closest('.ad-section-heading'))return;
    if(event.target.closest('button')!==element&&event.target.closest('button'))return;
    var dialog=element.dataset.adDrag==='inspector';if(dialog&&!event.target.closest('[data-ad-dialog-handle]'))return;
    var box=element.getBoundingClientRect(),arena=panel.querySelector(dialog?'.ad-page':'.ad-arena').getBoundingClientRect();
    drag={element:element,id:event.pointerId,x:event.clientX,y:event.clientY,left:box.left-arena.left,top:box.top-arena.top,moved:false};
    if(element.setPointerCapture)element.setPointerCapture(event.pointerId);
  });
  panel.addEventListener('pointermove',function(event){if(!drag||drag.id!==event.pointerId)return;
    var dx=event.clientX-drag.x,dy=event.clientY-drag.y;if(!drag.moved&&Math.hypot(dx,dy)<6)return;
    drag.moved=true;drag.element.classList.add('is-dragging');event.preventDefault();place(drag.element,drag.left+dx,drag.top+dy);
  });
  function endDrag(){if(!drag)return;if(drag.moved){suppressClickUntil=Date.now()+300;suppressedNode=drag.element.dataset.adDrag;}drag.element.classList.remove('is-dragging');drag=null;}
  panel.addEventListener('pointerup',endDrag);panel.addEventListener('pointercancel',endDrag);
  window.addEventListener('resize',function(){if(panel.classList.contains('is-active'))updateGraph();});
  panel.addEventListener('keydown',function(event){var element=event.target.closest('[data-ad-drag]'),keys={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]},delta=keys[event.key];
    var tab=event.target.closest('[data-ad-tab]');if(tab&&['ArrowLeft','ArrowRight','Home','End'].includes(event.key)){event.preventDefault();var tabs=vm().inbox.tabs,index=tabs.findIndex(function(item){return item.id===tab.dataset.adTab;}),next=event.key==='Home'?0:event.key==='End'?tabs.length-1:(index+(event.key==='ArrowLeft'?-1:1)+tabs.length)%tabs.length;selectMessageTab(tabs[next].id);return;}
    if(event.target!==element&&event.target.closest('button,[role="tabpanel"]'))return;
    if(!element||!delta)return;event.preventDefault();var box=element.getBoundingClientRect(),arena=panel.querySelector(element.dataset.adDrag==='inspector'?'.ad-page':'.ad-arena').getBoundingClientRect(),step=event.shiftKey?20:5;
    place(element,box.left-arena.left+delta[0]*step,box.top-arena.top+delta[1]*step);
  });
  function selectMessageTab(id){state.messageTab=id;refresh(vm());var list=panel.querySelector('.ad-message-list');if(list)list.scrollTop=0;var tab=panel.querySelector('[data-ad-tab="'+id+'"]');if(tab)tab.focus({preventScroll:true});}
  function selectResourceTab(id){state.resourceTab=id;var element=panel.querySelector('.ad-resources');element.classList.toggle('is-log',id==='log');
    element.querySelectorAll('[data-ad-resource-tab]').forEach(function(button){button.setAttribute('aria-selected',String(button.dataset.adResourceTab===id));});
    if(!state.waveExpanded)toggleWave();
  }
  panel.addEventListener('keydown',function(event){var tab=event.target.closest('[data-ad-resource-tab]');if(!tab||!['ArrowLeft','ArrowRight','Home','End'].includes(event.key))return;
    event.preventDefault();var id=event.key==='Home'?'log':event.key==='End'?'wave':tab.dataset.adResourceTab==='wave'?'log':'wave';selectResourceTab(id);panel.querySelector('[data-ad-resource-tab="'+id+'"]').focus({preventScroll:true});
  });
  function refreshLog(template){var list=panel.querySelector('.ad-agent-log-list'),fresh=template.content.querySelector('.ad-agent-log-list');if(!list||!fresh)return;
    var top=list.scrollTop,first=list.firstElementChild&&list.firstElementChild.dataset.logId;
    var anchor=top>0?Array.from(list.children).find(function(row){return row.getBoundingClientRect().bottom>list.getBoundingClientRect().top;}):null;
    var id=anchor&&anchor.dataset.logId,offset=anchor?anchor.getBoundingClientRect().top-list.getBoundingClientRect().top:0;
    list.innerHTML=fresh.innerHTML;
    var retained=id&&list.querySelector('[data-log-id="'+id+'"]');if(retained)list.scrollTop=retained.getBoundingClientRect().top-list.getBoundingClientRect().top-offset;
    else list.scrollTop=top;
    if(!top&&list.firstElementChild&&first!==list.firstElementChild.dataset.logId)list.firstElementChild.classList.add('is-new');
  }
  function refresh(vm){var root=panel,list=root.querySelector('.ad-message-list'),scrollTop=list?list.scrollTop:0,scrollHeight=list?list.scrollHeight:0,focused=document.activeElement&&document.activeElement.dataset.adTab;
    var anchor=list&&scrollTop>0?Array.from(list.querySelectorAll('.ad-message')).find(function(record){return record.getBoundingClientRect().bottom>list.getBoundingClientRect().top;}):null;
    var anchorId=anchor?anchor.dataset.messageId:null,anchorOffset=anchor?anchor.getBoundingClientRect().top-list.getBoundingClientRect().top:0;
    var template=document.createElement('template');template.innerHTML=window.HangyuAgentsView(vm,state);
    refreshLog(template);
    ['.ad-status-strip','.ad-info','.ad-arena-caption'].forEach(function(selector){var current=root.querySelector(selector),fresh=template.content.querySelector(selector);if(current&&fresh)current.innerHTML=fresh.innerHTML;});
    var updated=root.querySelector('.ad-message-list');if(updated&&scrollTop>0){var retained=anchorId?updated.querySelector('[data-message-id="'+anchorId+'"]'):null;updated.scrollTop=retained?retained.getBoundingClientRect().top-updated.getBoundingClientRect().top-anchorOffset:scrollTop+Math.max(0,updated.scrollHeight-scrollHeight);}
    if(focused){var tab=root.querySelector('[data-ad-tab="'+focused+'"]');if(tab)tab.focus({preventScroll:true});}
  }
  function toggleWave(){state.waveExpanded=!state.waveExpanded;var element=panel.querySelector('.ad-resources'),button=element.querySelector('[data-ad-wave-toggle]');
    element.classList.toggle('is-collapsed',!state.waveExpanded);element.querySelector('.ad-wave-content').setAttribute('aria-hidden',String(!state.waveExpanded));
    button.setAttribute('aria-expanded',String(state.waveExpanded));button.setAttribute('aria-label',state.waveExpanded?'收起实时负载':'展开实时负载');button.title=button.getAttribute('aria-label');
    button.querySelector('span').textContent=state.waveExpanded?'收起':'展开';button.querySelector('path').setAttribute('d',state.waveExpanded?'m5 7 5 5 5-5':'m5 12 5-5 5 5');
    if(!state.waveExpanded){delete state.layout.resources;element.removeAttribute('style');}
    updateGraph();
  }
  function allowed(){return panel.isConnected&&panel.classList.contains('is-active')&&state.motion&&!drag&&!document.hidden;}
  function refreshAgent(id,view){var card=panel.querySelector('[data-ad-agent="'+id+'"]'),template=document.createElement('template');template.innerHTML=window.HangyuAgentsView(view,state);var fresh=template.content.querySelector('[data-ad-agent="'+id+'"]');
    if(card&&fresh){card.innerHTML=fresh.innerHTML;card.dataset.sequence=fresh.dataset.sequence;card.classList.add('is-arrival');setTimeout(function(){if(card.isConnected)card.classList.remove('is-arrival');},1200);}
  }
  function scheduleAgent(agent,delay){setTimeout(function(){if(!panel.isConnected)return;if(allowed()){
    var sequence=(state.session.ticks[agent.id]||0)+1;state.session.ticks[agent.id]=sequence;
    state.session.events.push({agentId:agent.id,sequence:sequence,at:Date.now()-startedAt});state.session.events=state.session.events.slice(-60);
    var view=vm();refreshAgent(agent.id,view);refresh(view);
  }scheduleAgent(agent,source.cadence[agent.id].period);},delay);}
  source.agents.forEach(function(agent){scheduleAgent(agent,source.cadence[agent.id].first);});
  setInterval(function(){if(!allowed()||state.detail)return;
    var view=vm();if(state.tick<view.flow.stages.length-1){state.tick++;refresh(vm());panel.dataset.stage=String(state.tick);}
  },source.interval);
  setInterval(function(){if(!allowed())return;state.session.waveTick++;window.dispatchEvent(new CustomEvent('hangyu-agents-wave',{detail:source.waveform(state.session,state.motion)}));},500);
  setInterval(function(){if(!panel.isConnected||!panel.classList.contains('is-active')||document.hidden)return;vm().reviews.forEach(function(review){
    panel.querySelectorAll('[data-ad-wait="'+review.id+'"]').forEach(function(element){element.textContent=review.waitText;});
  });},1000);
  render();
})();

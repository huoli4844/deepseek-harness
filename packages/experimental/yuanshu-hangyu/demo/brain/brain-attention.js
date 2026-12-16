/** 经营动态分栏编排；标题、数量和按钮固定，只切换消息正文，不刷新经营图表。 */
(function(){
  'use strict';
  var sessions=new Map();
  function esc(value){return String(value).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function article(item){return '<article class="ceo-decision"><div><span>'+esc(item.tag)+'</span><b>'+esc(item.status)+'</b></div><h3>'+esc(item.title)+'</h3><p>'+esc(item.body)+'</p><p class="ceo-next">'+esc(item.action)+'</p><footer>'+esc(item.owner)+'<time>'+esc(item.due)+'</time></footer></article>';}
  /** 两个频道各有独立控制，内联方向图标不依赖外部加载。 */
  function header(channel,count){var label=channel==='business'?'经营关注':'与我相关';return '<header class="attention-heading"><h2>'+label+'<span class="attention-count" aria-label="'+label+'消息数量">'+count+'</span></h2><div>'+[-1,1].map(function(step){var name=step<0?'上一条':'下一条';return '<button type="button" data-attention-channel="'+channel+'" data-attention-step="'+step+'" aria-label="'+label+name+'" title="'+name+'"><svg viewBox="0 0 20 20" aria-hidden="true" focusable="false"><path d="'+(step<0?'m12 5-5 5 5 5':'m8 5 5 5-5 5')+'"/></svg></button>';}).join('')+'</div></header>';}
  function animate(body,direction){body.classList.remove('attention-news-up','attention-news-down');void body.offsetWidth;body.classList.add(direction<0?'attention-news-down':'attention-news-up');body.scrollTop=0;}
  function assistantMessage(state,action){
    if(!state.assistantFrame)return;
    var target=state.area.querySelector('[data-assistant-target]');
    if(action!=='open'||!target){state.lastAssistantRect=null;window.parent.postMessage({type:'yuanshu-hangyu-assistant-embed',action:'close'},window.location.origin);return;}
    var rect=target.getBoundingClientRect();
    if(rect.width<=0||rect.height<=0){state.lastAssistantRect=null;window.parent.postMessage({type:'yuanshu-hangyu-assistant-embed',action:'close'},window.location.origin);return;}
    var next={x:rect.left,y:rect.top,width:rect.width,height:rect.height},previous=state.lastAssistantRect;
    if(previous&&previous.x===next.x&&previous.y===next.y&&previous.width===next.width&&previous.height===next.height)return;
    state.lastAssistantRect=next;
    window.parent.postMessage({type:'yuanshu-hangyu-assistant-embed',action:'open',rect:next},window.location.origin);
  }
  /** 将固定问答栏定位到业务页中的专用区域，并随页面尺寸变化更新位置。 */
  window.HangyuAssistantMountFixed=function(panel){
    var previous=sessions.get(panel);if(previous&&previous.dispose)previous.dispose();
    var target=panel.querySelector('[data-assistant-target]');if(!target){sessions.delete(panel);return;}
    var state={area:panel,assistantFrame:window.frameElement,lastAssistantRect:null};
    var isPanelActive=function(){var host=panel.closest('[data-brain-panel]');return !host||host.classList.contains('is-active');};
    var sync=function(){assistantMessage(state,'open');};
    // 非当前视图的滚动不能关闭当前页面已打开的智能问答。
    var scrollSync=function(){if(!isPanelActive())return;assistantMessage(state,'open');};
    sync();window.addEventListener('resize',sync);window.addEventListener('scroll',scrollSync,true);
    if(typeof ResizeObserver==='function'){state.observer=new ResizeObserver(sync);state.observer.observe(target);}
    state.dispose=function(){window.removeEventListener('resize',sync);window.removeEventListener('scroll',scrollSync,true);if(state.observer)state.observer.disconnect();assistantMessage(state,'close');};
    sessions.set(panel,state);
  };
  /** 只替换指定频道正文，标题节点和按钮焦点保留。 */
  function paint(state,channel,direction,silent){
    state.positions[channel]+=direction;
    var vm=window.HangyuAttentionSelect(state.view,state.ids,state.positions[channel]);
    var body=state.bodies[channel],item=vm.personal,listMode=state.view==='overview'||state.area.dataset.attentionTabs==='true';
    if(channel==='business'){
      if(!vm.business.length)return;
      if(listMode){var businessList=vm.businessList&&vm.businessList.length?vm.businessList:vm.business;body.innerHTML='<div class="ceo-decision-grid">'+businessList.map(article).join('')+'</div>';}
      else {var business=vm.business[0];body.innerHTML='<p><b>'+esc(business.tag)+' · '+esc(business.status)+'</b></p><h3>'+esc(business.title)+'</h3><p>'+esc(business.body)+'</p>';}
    }else{
      if(listMode){
        var list=vm.personalList&&vm.personalList.length?vm.personalList:(item?[item]:[]);
        if(!list.length)return;
        body.innerHTML='<div class="ceo-decision-grid">'+list.map(article).join('')+'</div>';
      }else{
        if(!item)return;
        body.innerHTML='<div class="fc-current-title"><h3>'+esc(item.title)+'</h3><b>'+esc(item.status)+'</b></div><div class="fc-current-body"><p>'+esc(item.body)+'</p><span>'+esc(item.owner)+'</span></div><div class="fc-current-next"><p>'+esc(item.action)+'</p><span>'+esc(item.source)+' / '+esc(item.due)+'</span></div>';
      }
    }
    body.innerHTML='<div class="attention-slide '+(state.view==='factory'&&channel==='personal'?'fc-current-content':'')+'">'+body.innerHTML+'</div>';
    if(!silent){animate(body.querySelector('.attention-slide'),direction);body.scrollTop=0;}
  }
  /** 保留首次经营内容和手动任务详情，消息区装入固定标题下的独立滚动正文。 */
  window.HangyuAttentionMount=function(panel,view,ids,pinned){
    var previous=sessions.get(panel);if(previous&&previous.dispose)previous.dispose();
    var area=panel.querySelector(view==='overview'?'.ceo-attention':'.fc-attention');if(!area){sessions.delete(panel);return;}
    var vm=window.HangyuAttentionSelect(view,ids,0);
    var rail=area.closest('.ceo-rail'),tabbed=!!rail&&area.dataset.attentionTabs==='true';
    var state={area:area,view:view,ids:ids,positions:{business:-1,personal:-1},bodies:{},pinned:!!pinned,assistantFrame:area.closest('.safety-view')?null:window.frameElement};
    ['business','personal'].forEach(function(channel){
      var section=area.querySelector(view==='overview'?(channel==='business'?'.ceo-decisions':'.ceo-personal'):(channel==='business'?'.fc-business':'.fc-current'));
      if(view==='overview')section.querySelector('.ceo-section-head').remove();
      else if(channel==='business')section.querySelector('h2').remove();
      else section.querySelector('.fc-current-title>span').remove();
      var content=section.innerHTML,count=channel==='business'?vm.businessCount:vm.personalCount;
      section.innerHTML=(tabbed?'':header(channel,count))+'<div class="attention-body"><div class="attention-slide '+(view==='factory'&&channel==='personal'?'fc-current-content':'')+'">'+content+'</div></div>';
      state.bodies[channel]=section.querySelector('.attention-body');
      if(tabbed){
        var badge=rail.querySelector('[data-attention-count="'+channel+'"]');
        if(badge)badge.textContent=count;
      }
    });
    sessions.set(panel,state);area.classList.add('attention-host');
    if(tabbed){
      var tabs=Array.prototype.slice.call(rail.querySelectorAll('[data-attention-tab]'));
      var show=function(channel){
        tabs.forEach(function(tab){tab.setAttribute('aria-selected',String(tab.dataset.attentionTab===channel));});
        Array.prototype.forEach.call(area.querySelectorAll('[data-attention-pane]'),function(pane){pane.hidden=pane.dataset.attentionPane!==channel;});
        assistantMessage(state,channel==='assistant'?'open':'close');
        rail.dispatchEvent(new CustomEvent('hangyu-attention-tab',{bubbles:true,detail:{channel:channel}}));
      };
      var active=rail.querySelector('[data-attention-tab][aria-selected="true"]');
      show(active?active.dataset.attentionTab:'business');
      rail.addEventListener('click',function(event){var tab=event.target.closest('[data-attention-tab]');if(tab)show(tab.dataset.attentionTab);});
      rail.addEventListener('keydown',function(event){
        if(event.key!=='ArrowLeft'&&event.key!=='ArrowRight')return;
        var index=tabs.indexOf(document.activeElement);if(index<0)return;
        event.preventDefault();
        var next=tabs[(index+(event.key==='ArrowRight'?1:-1)+tabs.length)%tabs.length];
        next.focus();show(next.dataset.attentionTab);
      });
    }
    if(tabbed){paint(state,'business',0,true);paint(state,'personal',0,true);}
    if(tabbed&&state.assistantFrame){
      var sync=function(){var selected=rail.querySelector('[data-attention-tab="assistant"][aria-selected="true"]');if(selected)assistantMessage(state,'open');};
      window.addEventListener('resize',sync);
      window.addEventListener('scroll',sync,true);
      if(typeof ResizeObserver==='function'){state.observer=new ResizeObserver(sync);state.observer.observe(area);}
      state.dispose=function(){window.removeEventListener('resize',sync);window.removeEventListener('scroll',sync,true);if(state.observer)state.observer.disconnect();assistantMessage(state,'close');};
    }
    area.addEventListener('click',function(event){var button=event.target.closest('[data-attention-step]');if(!button)return;var channel=button.dataset.attentionChannel;if(channel==='personal')state.pinned=false;paint(state,channel,Number(button.dataset.attentionStep));});
  };
  setInterval(function(){
    if(document.hidden||document.querySelector('dialog[open]'))return;
    sessions.forEach(function(state,panel){
      if(!panel.isConnected){if(state.dispose)state.dispose();sessions.delete(panel);return;}
      if(!panel.classList.contains('is-active'))return;
      if(state.area.dataset.attentionTabs==='true')return;
      if(!state.bodies)return;
      ['business','personal'].forEach(function(channel){var section=state.bodies[channel].parentElement;
        if(channel==='personal'&&state.pinned||section.matches(':hover')||section.contains(document.activeElement))return;
        paint(state,channel,1);
      });
    });
  },window.HangyuAttentionData.interval);
})();

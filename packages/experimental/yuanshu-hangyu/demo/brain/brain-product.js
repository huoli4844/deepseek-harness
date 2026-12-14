/** 智慧脑产品交互：编排空间层级、对象选择和详情联动；仅消费独立仿真场景。 */
(function () {
  "use strict";
  var demo=window.HangyuBrainDemo;
  var views={
    factory:{name:"制造空间",context:"合肥工厂",description:"基地视角 / 车间协同",objects:["精密加工车间","总装中心","检测中心","智能仓储"]},
    equipment:{name:"设备资源",context:"MC-017",description:"合肥 / 精密加工车间 / 加工单元",objects:["整机视图","主轴剖视","加工工件","控制台"]},
    agents:{name:"智能体协同",context:"制造任务编组",description:"任务依赖 / 执行路径",objects:demo.agents.map(function(item){return item.name;})},
    people:{name:"岗位协作",context:"当班人员",description:"制造岗位 / 班组支援",objects:demo.factories.map(function(item){return item.name;})},
  };

  /** 生成一致的对象详情结构，突出任务、影响与责任。 */
  function detail(title,status,rows,note) {
    return '<div class="object-detail-head"><span>当前对象</span><h3>'+title+'</h3><b>'+status+'</b></div><dl>'+rows.map(function(row){return '<div><dt>'+row[0]+'</dt><dd>'+row[1]+'</dd></div>';}).join("")+'</dl><p>'+note+'</p>';
  }

  document.querySelectorAll(".brain-view").forEach(function(panel){
    var mode=panel.getAttribute("data-brain-panel"),config=views[mode],stage=panel.querySelector(".spatial-stage");
    if(!config||!stage)return;
    var subtitle=panel.querySelector(".demo-screen-head h1 small");
    if(subtitle)subtitle.textContent=mode==="equipment"?"合肥 / 精密加工车间":mode==="agents"?"制造协同任务":mode==="people"?"当班岗位与支援":"基地与产线协同";
    var toolbar=document.createElement("div");toolbar.className="product-toolbar";
    toolbar.innerHTML='<div class="product-breadcrumb"><span>'+config.name+'</span><i>/</i><b class="product-context">'+config.context+'</b></div>'+
      (mode==="factory"?'<div class="product-view-switch"><button type="button" data-space="campus" aria-pressed="true">基地厂区</button><button type="button" data-space="network" aria-pressed="false">全国分布</button></div>':'<span class="product-subcontext">'+config.description+'</span>');
    panel.appendChild(toolbar);
    var selection=document.createElement("div");selection.className="scene-selection";
    selection.innerHTML=config.objects.map(function(name,index){return '<button type="button" data-object="'+index+'" aria-pressed="'+(index===0)+'">'+name+'</button>';}).join("");
    stage.appendChild(selection);
    var inspector=document.createElement("aside");inspector.className="product-object-detail";panel.appendChild(inspector);
    var selectionState=document.createElement("div");selectionState.className="scene-context-note";
    selectionState.innerHTML='<span>场景视图</span><b>'+config.description+'</b><small>拖动旋转 · 滚轮缩放</small>';
    stage.appendChild(selectionState);
    var reset=document.createElement("button");reset.className="scene-reset";reset.type="button";reset.textContent="复位视角";
    reset.addEventListener("click",function(){var scene=stage.hangyuScene;scene.angle=mode==="equipment"?2.5:-.63;scene.tilt=-.65;scene.zoom=1;});stage.appendChild(reset);

    /** 对象选择后让实体高亮、详情和上下文使用同一状态。 */
    function select(index) {
      var scene=stage.hangyuScene;scene.focus=index;
      selection.querySelectorAll("button").forEach(function(button){button.setAttribute("aria-pressed",String(Number(button.getAttribute("data-object"))===index));});
      if(mode==="factory") {
        var plantId=window.HangyuBrainFactory.selected(),plant=demo.factories.find(function(item){return item.id===plantId;});
        var factoryObjects=plant.lines.map(function(line,i){return line[0].replace(/线$/,i===2?"中心":"车间");}).concat(["智能仓储"]);
        selection.querySelectorAll("button").forEach(function(button,i){button.textContent=factoryObjects[i];});
        var lines=plant.lines,line=lines[Math.min(index,lines.length-1)];
        inspector.innerHTML=detail(factoryObjects[index],index===3?"出入库协同":line[2],[["所属基地",plant.name],index===3?["协同任务","跨厂配套出库"]:["当前负载",line[1]+"%"],["执行任务",index===3?"出库齐套核对 / 转运衔接":line[0]+" / 当前班次"],["责任岗位",index===2?"质量检验组":index===3?"仓储物流组":"生产班组长"]],index===3?"按订单齐套要求完成配套件核对，关联物流任务与出库记录。":plant.focus);
        panel.querySelectorAll(".factory-line").forEach(function(row,i){row.classList.toggle("is-focused",i===index);});
      } else if(mode==="agents") {
        var agent=demo.agents[index];inspector.innerHTML=detail(agent.name,agent.state,[["当前任务",agent.task],["执行负载",agent.load+"%"],["待办队列",agent.queued+" 项"],["本日完成",agent.done+" 项"]],index===2?"正在求解六安急单插入后的工序窗口，结果进入人工复核。":"任务结果进入上下游协同链，保留处理状态与责任。");
        panel.querySelectorAll(".agent-demo-card").forEach(function(card,i){card.classList.toggle("is-focused",i===index);});
      } else if(mode==="people") {
        var plant=demo.factories[index];inspector.innerHTML=detail(plant.name,"本班在岗 "+plant.present+" 人",[["制造岗位",plant.role],["应到 / 在岗",plant.people+" / "+plant.present+" 人"],["协作事项",index===0?"总装支援 / 2 人已确认":"当班工序协同"],["责任岗位","生产班组长"]],"人员协作按岗位与任务展示。");
      } else inspector.innerHTML=detail(config.objects[index],index<2?"运行 · 温升预警":"运行中",[["设备编号","MC-017"],["当前工单","HY-018 / 精密支承组件"],["所属工序","工序 40 / 精加工"],["责任岗位","设备保障组"]],"当前工单完成后进入检查窗口；替代设备 MC-012 处于可调配状态。");
    }
    selection.querySelectorAll("button").forEach(function(button){button.addEventListener("click",function(){select(Number(button.getAttribute("data-object")));});});
    toolbar.querySelectorAll("[data-space]").forEach(function(button){button.addEventListener("click",function(){
      var network=button.getAttribute("data-space")==="network";panel.classList.toggle("show-network",network);
      toolbar.querySelectorAll("[data-space]").forEach(function(item){item.setAttribute("aria-pressed",String(item===button));});
    });});
    if(mode==="factory") {
      var entry=document.createElement("aside");entry.className="network-entry";
      entry.innerHTML='<span>已选择基地</span><h3 class="network-plant-name">合肥工厂</h3><p>进入基地厂区，查看车间运行、订单执行与资源协同。</p><button type="button">进入基地厂区</button><small>厂区结构与运行状态</small>';
      entry.querySelector("button").addEventListener("click",function(){toolbar.querySelector('[data-space="campus"]').click();});panel.appendChild(entry);
      window.addEventListener("hangyu-brain-factory-select",function(event){
        var plant=demo.factories.find(function(item){return item.id===event.detail.id;});
        entry.querySelector(".network-plant-name").textContent=plant.name;
        panel.querySelector(".product-context").textContent=plant.name;select(stage.hangyuScene.focus);
      });
    }
    stage.hangyuScene.onSelect=select;
    select(mode==="equipment"?1:0);
  });
})();

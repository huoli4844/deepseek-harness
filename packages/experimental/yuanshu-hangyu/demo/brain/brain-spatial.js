/** 智慧脑空间展示引擎：以透视投影绘制三维模型和菜单微缩场景；不读取业务接口。 */
(function () {
  "use strict";
  var scenes = [];
  var previews = [];
  var reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  var colors = { cyan: "#51e6e1", blue: "#4889dc", gold: "#edbd6b", violet: "#ac8be7" };

  /** 创建空间画布并缓存绘制状态。 */
  function createScene(canvas, mode, mini) {
    var scene = { canvas: canvas, ctx: canvas.getContext("2d"), mode: mode, mini: mini, angle: mode==="equipment"?2.5:-.63, tilt: -.65, paused: reduced, time: 0, width: 0, height: 0, drag: null, faces: [], markers: [], focus: 0, zoom: 1, hits: [] };
    if (!mini) {
      canvas.addEventListener("pointerdown", function (event) {
        scene.drag = { x: event.clientX, y: event.clientY, angle: scene.angle, tilt: scene.tilt };
        canvas.setPointerCapture(event.pointerId);
      });
      canvas.addEventListener("pointermove", function (event) {
        if (!scene.drag) return;
        scene.angle = scene.drag.angle + (event.clientX - scene.drag.x) * .006;
        scene.tilt = Math.max(-1.1, Math.min(-.12, scene.drag.tilt + (event.clientY - scene.drag.y) * .003));
      });
      canvas.addEventListener("pointerup", function (event) {
        if(scene.drag&&Math.hypot(event.clientX-scene.drag.x,event.clientY-scene.drag.y)<5) {
          var bounds=canvas.getBoundingClientRect(),x=event.clientX-bounds.left,y=event.clientY-bounds.top;
          var hit=scene.hits.find(function(item){return x>=item.x&&x<=item.x+item.width&&y>=item.y&&y<=item.y+36;});
          if(hit&&scene.onSelect)scene.onSelect(hit.index);
        }
        scene.drag = null;
      });
      canvas.addEventListener("pointercancel", function () { scene.drag = null; });
      canvas.addEventListener("wheel",function(event){ event.preventDefault(); scene.zoom=Math.max(.7,Math.min(1.5,scene.zoom-event.deltaY*.001)); },{passive:false});
    }
    return scene;
  }

  /** 把三维点经过相机旋转和透视变换投射到画面。 */
  function project(scene, point) {
    var a = scene.angle, tilt = scene.tilt;
    var x = point[0] * Math.cos(a) - point[2] * Math.sin(a);
    var z = point[0] * Math.sin(a) + point[2] * Math.cos(a);
    var y = point[1] * Math.cos(tilt) + z * Math.sin(tilt);
    z = -point[1] * Math.sin(tilt) + z * Math.cos(tilt);
    var depth = 600 / (600 + z);
    var scale = Math.min(scene.width / 650, scene.height / 470)*scene.zoom;
    var centerY=scene.mode==="factory"?.28:scene.mode==="agents"?.5:.35;
    return { x: scene.width * .5 + x * scale * depth, y: scene.height * centerY + y * scale * depth, depth: depth, z: z };
  }

  /** 连续三维点构成的发光线。 */
  function line(scene, points, color, opacity, close) {
    var ctx = scene.ctx;
    ctx.beginPath();
    points.forEach(function (point, index) { var p = project(scene, point); if (index) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y); });
    if (close) ctx.closePath();
    ctx.strokeStyle = color;
    ctx.globalAlpha = opacity;
    ctx.lineWidth = scene.mini ? .5 : .85;
    ctx.stroke();
    ctx.globalAlpha = 1;
  }

  /** 绘制有明暗立面的三维实体盒，供设备和工厂模型复用。 */
  function box(scene, x, y, z, w, h, d, color) {
    var vertices = [[x,y,z],[x+w,y,z],[x+w,y-h,z],[x,y-h,z],[x,y,z+d],[x+w,y,z+d],[x+w,y-h,z+d],[x,y-h,z+d]];
    var faces = [[0,1,2,3],[1,5,6,2],[4,0,3,7],[3,2,6,7],[5,4,7,6]];
    faces.map(function (face, index) { return { face: face, shade: [.12,.24,.08,.42,.15][index], depth: face.reduce(function (sum, i) { return sum + project(scene, vertices[i]).z; }, 0) }; })
      .sort(function (a,b) { return b.depth-a.depth; }).forEach(function (item) {
        scene.faces.push({points:item.face.map(function(i){return project(scene,vertices[i]);}),depth:item.depth,shade:item.shade,color:color,layer:y>=105&&h<=14?0:1});
      });
  }

  /** 三维环带与沿环移动的信号粒子。 */
  function ring(scene, radius, y, color, time, vertical) {
    var points = [];
    for (var i=0;i<=80;i++) {
      var a=i/80*Math.PI*2;
      points.push(vertical ? [Math.cos(a)*radius,Math.sin(a)*radius,y] : [Math.cos(a)*radius,y,Math.sin(a)*radius]);
    }
    line(scene, points, color, .32, false);
    for (var j=0;j<4;j++) {
      var angle = time*.28+j*Math.PI/2;
      var p=project(scene,vertical?[Math.cos(angle)*radius,Math.sin(angle)*radius,y]:[Math.cos(angle)*radius,y,Math.sin(angle)*radius]);
      var ctx=scene.ctx; ctx.fillStyle=color; ctx.shadowColor=color; ctx.shadowBlur=scene.mini?2:12;
      ctx.beginPath(); ctx.arc(p.x,p.y,scene.mini?1:2.7*p.depth,0,Math.PI*2); ctx.fill(); ctx.shadowBlur=0;
    }
  }

  /** 底部空间网格与平台投影。 */
  function floor(scene,time) {
    for(var i=-4;i<=4;i++) {
      line(scene,[[i*58,165,-225],[i*58,165,225]],colors.blue,.13,false);
      line(scene,[[-240,165,i*55],[240,165,i*55]],colors.blue,.13,false);
    }
    ring(scene,220,160,colors.cyan,time,false);
    ring(scene,245,169,colors.blue,-time,false);
    var ctx=scene.ctx, p=project(scene,[0,160,0]);
    var glow=ctx.createRadialGradient(p.x,p.y,0,p.x,p.y,scene.width*.3);
    glow.addColorStop(0,"#3bcad31b");glow.addColorStop(1,"#3bcad300");ctx.fillStyle=glow;ctx.fillRect(0,0,scene.width,scene.height);
  }

  /** 设备场景：带龙门、主轴和运动工件的立体加工单元。 */
  function machine(scene,time) {
    floor(scene,time);
    box(scene,-112,133,-72,224,25,144,colors.blue);
    box(scene,-100,106,-65,28,165,35,colors.cyan);
    box(scene,73,106,-65,28,165,35,colors.cyan);
    box(scene,-103,-59,-69,207,27,45,colors.cyan);
    var carriage=Math.sin(time*.5)*55;
    box(scene,carriage-20,-32,-65,40,60,45,colors.gold);
    box(scene,carriage-5,28,-52,10,38,15,colors.gold);
    box(scene,-65,98,-15,130,22,70,colors.blue);
    box(scene,-25,76,0,50,20,40,colors.cyan);
    box(scene,115,105,-42,35,85,25,colors.blue);
    for(var i=0;i<7;i++) line(scene,[[-65+i*20,73,-14],[-65+i*20,73,54]],colors.cyan,.35,false);
    ring(scene,153,127,colors.gold,time,false);
  }

  /** 智能体场景：双半球褶皱点云、联络纤维及多轴环绕。 */
  function brain(scene,time) {
    floor(scene,time);
    var ctx=scene.ctx, points=[];
    for(var side=-1;side<=1;side+=2) {
      for(var lat=1;lat<27;lat++) {
        var phi=lat/27*Math.PI;
        var row=[];
        for(var lon=0;lon<=40;lon++) {
          var theta=lon/40*Math.PI;
          var fold=1+.05*Math.sin(theta*15+phi*10)+.035*Math.sin(phi*21);
          var x=side*(13+Math.sin(phi)*Math.sin(theta)*118*fold);
          var y=Math.cos(phi)*100*fold-18;
          var z=Math.sin(phi)*Math.cos(theta)*119*fold;
          row.push([x,y,z]); points.push([x,y,z]);
        }
        if(lat%2===0) line(scene,row,lat%4===0?colors.cyan:colors.blue,.24,false);
      }
    }
    points.map(function(p){return project(scene,p);}).sort(function(a,b){return b.z-a.z;}).forEach(function(p,index){
      ctx.globalAlpha=Math.max(.12,Math.min(.95,p.depth*.7));ctx.fillStyle=index%17===0?colors.gold:colors.cyan;
      ctx.beginPath();ctx.arc(p.x,p.y,(scene.mini?.45:.9)*p.depth,0,Math.PI*2);ctx.fill();
    });ctx.globalAlpha=1;
    ring(scene,178,-15,colors.violet,time,true);
    ring(scene,195,0,colors.blue,-time,false);
    label(scene,[0,-12,-160],"元枢协同核",colors.cyan);
  }

  /** 人员场景：球面协作网络与立体岗位节点。 */
  function people(scene,time) {
    floor(scene,time);
    for(var lat=-2;lat<=2;lat++) {
      var y=lat*43, r=Math.sqrt(145*145-y*y);
      ring(scene,r,y-15,colors.blue,time+lat,false);
    }
    for(var j=0;j<5;j++) {
      var a=j/5*Math.PI*2;
      var x=Math.cos(a)*160,z=Math.sin(a)*160;
      var p=project(scene,[x,-32,z]);
      line(scene,[[0,-20,0],[x,-32,z]],colors.cyan,.24,false);
      var ctx=scene.ctx;ctx.fillStyle=j===1?colors.gold:colors.cyan;
      ctx.beginPath();ctx.arc(p.x,p.y-12*p.depth,5*p.depth,0,Math.PI*2);ctx.fill();
      box(scene,x-7,-18,z-5,14,22,10,j===1?colors.gold:colors.cyan);
      if(!scene.mini) label(scene,[x,14,z],window.HangyuBrainDemo.factories[j].name,colors.cyan);
    }
    ring(scene,170,-15,colors.violet,time,true);
  }

  /** 工厂场景：悬浮多层工业基地，可见仓储、车间和物流单元。 */
  function city(scene,time) {
    floor(scene,time);
    box(scene,-165,140,-105,330,12,210,colors.blue);
    [[-120,35,-65,70,65,48],[-20,20,-75,65,100,55],[75,40,-50,50,75,60],[-90,115,22,88,40,50],[35,108,35,84,44,45]].forEach(function(b,i){
      box(scene,b[0],128,b[2],b[3],b[4],b[5],i===1?colors.gold:colors.cyan);
    });
    box(scene,Math.sin(time*.6)*100,130,12,15,10,10,colors.gold);
    ring(scene,205,105,colors.cyan,time,false);
  }

  /** 用空间坐标定位场景名称。 */
  function label(scene,point,text,color) {
    if(scene.mini)return;
    var ctx=scene.ctx,p=project(scene,point);ctx.textAlign="center";ctx.font='11px "PingFang SC",sans-serif';ctx.fillStyle=color;ctx.fillText(text,p.x,p.y);
  }

  /** 渲染独立场景；尺寸变化时才重建画布。 */
  function draw(scene) {
    var rect=scene.canvas.getBoundingClientRect();
    if(!rect.width||!rect.height)return;
    if(scene.width!==rect.width||scene.height!==rect.height) {
      scene.width=rect.width;scene.height=rect.height;
      var dpr=Math.min(window.devicePixelRatio||1,1.5);
      scene.canvas.width=Math.round(rect.width*dpr);scene.canvas.height=Math.round(rect.height*dpr);
      scene.ctx.setTransform(dpr,0,0,dpr,0,0);
    }
    scene.ctx.clearRect(0,0,scene.width,scene.height);
    scene.faces=[];scene.markers=[];scene.hits=[];
    if(!scene.paused)scene.time+=.033;
    if(scene.mini&&!scene.paused&&!scene.drag)scene.angle+=.002;
    if(window.HangyuIndustrialModels&&window.HangyuIndustrialModels[scene.mode]) {
      window.HangyuIndustrialModels[scene.mode](scene,{box:box,line:line,marker:marker,dot:dot});
    }
    else if(scene.mode==="equipment")machine(scene,scene.time);
    else if(scene.mode==="people")people(scene,scene.time);
    else if(scene.mode==="factory")city(scene,scene.time);
    else brain(scene,scene.time);
    scene.faces.sort(function(a,b){return a.layer-b.layer||b.depth-a.depth;}).forEach(function(face){
      var ctx=scene.ctx;ctx.beginPath();face.points.forEach(function(p,i){if(i)ctx.lineTo(p.x,p.y);else ctx.moveTo(p.x,p.y);});ctx.closePath();
      ctx.globalAlpha=1;ctx.fillStyle=shade(face.color,.38+face.shade*1.5);ctx.fill();
      ctx.strokeStyle=shade(face.color,.75);ctx.lineWidth=.45;ctx.stroke();
    });
    if(!scene.mini)scene.markers.forEach(function(item){if(!item.quiet)paintMarker(scene,item);});
  }

  /** 材质明度统一计算，保持实体遮挡和可辨的顶面、侧面。 */
  function shade(color,factor) {
    var value=parseInt(color.slice(1),16);
    return "rgb("+Math.min(255,Math.round((value>>16)*factor))+","+Math.min(255,Math.round(((value>>8)&255)*factor))+","+Math.min(255,Math.round((value&255)*factor))+")";
  }
  /** 业务标注与模型锚点同坐标旋转。 */
  function marker(scene,point,title,state,color,quiet) {scene.markers.push({point:point,title:title,state:state,color:color,quiet:quiet});}
  /** 在实体之上绘制带引线的可读业务标签。 */
  function paintMarker(scene,item) {
    var p=project(scene,item.point),ctx=scene.ctx;
    ctx.font='500 10px "PingFang SC",sans-serif';var width=Math.max(ctx.measureText(item.title).width,ctx.measureText(item.state).width)+18;
    var anchorY=p.y;
    for(var attempt=0;attempt<6;attempt++) {
      var overlap=scene.hits.some(function(hit){return Math.abs(p.x-(hit.x+hit.width/2))<(width+hit.width)/2+4&&Math.abs(p.y-(hit.y+30))<40;});
      if(!overlap)break;p.y-=40;
    }
    if(!item.quiet)scene.hits.push({x:p.x-width/2,y:p.y-30,width:width,index:scene.markers.filter(function(mark){return !mark.quiet;}).indexOf(item)});
    ctx.fillStyle="#081724e8";ctx.fillRect(p.x-width/2,p.y-30,width,36);
    ctx.strokeStyle=item.color;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(p.x-width/2,p.y-30);ctx.lineTo(p.x-width/2,p.y+6);ctx.stroke();
    ctx.textAlign="center";ctx.fillStyle="#d4e5ec";ctx.fillText(item.title,p.x,p.y-16);
    ctx.font='9px "PingFang SC",sans-serif';ctx.fillStyle=item.quiet?"#8fa8b5":item.color;ctx.fillText(item.state,p.x,p.y-2);
    ctx.strokeStyle="#718e9a66";ctx.beginPath();ctx.moveTo(p.x,p.y+6);ctx.lineTo(p.x,anchorY+22);ctx.stroke();
  }
  /** 任务连线上移动的状态点。 */
  function dot(scene,point,color,radius) {
    var p=project(scene,point),ctx=scene.ctx;ctx.fillStyle=color;ctx.beginPath();ctx.arc(p.x,p.y,radius,0,Math.PI*2);ctx.fill();
  }

  document.querySelectorAll(".brain-nav-item").forEach(function(button) {
    var mode=button.getAttribute("data-brain-view"), name=button.textContent.trim().replace(/^[枢造器智众]\s*/, "");
    button.innerHTML='<canvas class="nav-scene-preview" aria-hidden="true"></canvas><span class="nav-scene-title">'+name+'</span>';
    previews.push(createScene(button.querySelector("canvas"),mode,true));
  });
  document.querySelectorAll(".brain-view").forEach(function(panel) {
    var mode=panel.getAttribute("data-brain-panel");
    var stage=document.createElement("div");stage.className="spatial-stage spatial-"+mode;
    stage.innerHTML='<canvas class="spatial-canvas" role="img" aria-label="'+panel.getAttribute("aria-label")+'三维动态场景"></canvas><div class="spatial-floor-caption">'+
      (mode==="factory"?"工业基地 / 空间模型":mode==="equipment"?"五轴加工中心 / 运行单元":mode==="agents"?"协同智能体 / 神经网络":"全域岗位 / 协作网络")+
      '<small>拖动旋转空间</small></div><button type="button" class="spatial-pause">'+(reduced?"播放动效":"暂停动效")+'</button>';
    var nodes=mode==="agents"?window.HangyuBrainDemo.agents.map(function(agent){return {name:agent.name,value:agent.load+"%",note:agent.task};}):mode==="equipment"?
      [{name:"主轴状态",value:"温升预警",note:"MC-017 / 检查窗口已安排"},{name:"加工负载",value:"86%",note:"合肥加工资源池"},{name:"替代单元",value:"MC-012",note:"可调配 / 资质已匹配"},{name:"保障任务",value:"处理中",note:"设备保障组负责"}]:mode==="people"?
      window.HangyuBrainDemo.factories.map(function(plant){return {name:plant.name,value:plant.present+" 人在岗",note:plant.role};}):
      [{name:"合肥制造中心",value:"精密 / 总装",note:"设备 42 台 / 在制 12 单"},{name:"六安成形中心",value:"成形 / 热处理",note:"设备 32 台 / 在制 9 单"}];
    var constellation=document.createElement("div");constellation.className="spatial-constellation";
    constellation.innerHTML=nodes.map(function(node,index){return '<button type="button" class="spatial-satellite satellite-'+index+'"><i></i><span>'+node.name+'</span><b>'+node.value+'</b><small>'+node.note+'</small></button>';}).join("");
    stage.appendChild(constellation);
    constellation.querySelectorAll("button").forEach(function(button){button.addEventListener("click",function(){
      constellation.querySelectorAll("button").forEach(function(item){item.classList.toggle("is-selected",item===button);});
      button.classList.toggle("is-expanded");
    });});
    panel.appendChild(stage);
    var scene=createScene(stage.querySelector("canvas"),mode,false);
    stage.hangyuScene=scene;
    constellation.querySelectorAll("button").forEach(function(button,index){button.addEventListener("click",function(){scene.focus=index;});});
    stage.querySelector("button").addEventListener("click",function(event){scene.paused=!scene.paused;event.currentTarget.textContent=scene.paused?"播放动效":"暂停动效";});
    scenes.push(scene);
  });
  var last=0;
  /** 仅绘制当前可见场景，限制帧率并遵守减少动态效果设置。 */
  function frame(timestamp) {
    window.requestAnimationFrame(frame);
    if(timestamp-last<33||document.hidden)return;
    last=timestamp;
    var active=document.body.getAttribute("data-brain-view");
    scenes.forEach(function(scene){if(scene.mode===active)draw(scene);});
    if(document.body.classList.contains("brain-menu-open"))previews.forEach(function(scene){draw(scene);});
  }
  window.requestAnimationFrame(frame);
})();

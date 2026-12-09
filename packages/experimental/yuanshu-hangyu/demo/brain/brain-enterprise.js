/** 企业布局视角：依据用户提供的企业资料展示总部、业务板块与基地分工；不编造运行指标。 */
(function () {
  "use strict";
  var sites=[
    {id:"beijing",city:"北京",name:"北京亦庄总部",role:"总部基地 / 研发试制 / 工程开发",business:["汽车","航空航天","装备"],x:70,y:28,type:"总部",image:"总部园区参考",position:"50% 75%",size:"100%",note:"汽车、航空航天、装备业务的研发试制均布局北京；汽车和装备工程开发也布局北京。"},
    {id:"shenyang",city:"沈阳",name:"沈阳航空制造基地",role:"航空零部件制造 / 工程开发",business:["航空航天"],x:83,y:22,type:"制造",image:"沈阳厂房参考",position:"42% 0%",size:"280%",note:"航空航天业务的工程开发与制造基地。"},
    {id:"tianjin",city:"天津",name:"天津汽车零部件工厂",role:"汽车零部件生产",business:["汽车"],x:74,y:35,type:"制造",note:"汽车业务制造网络中的生产工厂。"},
    {id:"xingtai",city:"邢台",name:"邢台装备制造基地",role:"装备制造",business:["装备"],x:65,y:39,type:"制造",note:"装备业务制造基地，与北京研发、工程开发形成协同。"},
    {id:"hefei",city:"合肥",name:"合肥汽车零部件基地",role:"汽车零部件生产",business:["汽车"],x:75,y:54,type:"制造",image:"合肥车间参考",position:"80% 0%",size:"280%",note:"汽车业务制造基地。可进入工厂查看运行状态。"},
    {id:"luan",city:"六安",name:"六安工业母机基地",role:"5G 工业母机基地",business:["汽车","装备"],x:69,y:61,type:"制造",note:"企业资料地图标注为 5G 工业母机基地；业务矩阵同时将六安列入汽车制造布局。"},
    {id:"shanghai",city:"上海",name:"上海航空零部件基地",role:"航空零部件生产",business:["航空航天"],x:83,y:62,type:"制造",image:"上海园区参考",position:"0% 0%",size:"280%",note:"企业资料地图中的航空零部件生产基地。"},
    {id:"xian",city:"西安",name:"西安航空复材工厂",role:"航空复材零件制造",business:["航空航天"],x:57,y:49,type:"制造",note:"航空航天制造布局，承担航空复材零件制造。"},
    {id:"chengdu",city:"成都",name:"成都航空钣金工厂",role:"航空钣金零件制造",business:["航空航天"],x:46,y:60,type:"制造",note:"航空航天制造布局，承担航空钣金零件制造。"},
    {id:"changsha",city:"长沙",name:"长沙研发中心",role:"汽车工程开发 / 研发中心",business:["汽车"],x:62,y:70,type:"研发",note:"汽车业务工程开发布局之一。"},
    {id:"xiangtan",city:"湘潭",name:"湘潭模具压铸研发基地",role:"模具开发 / 压铸研发",business:["汽车"],x:68,y:77,type:"研发",note:"汽车业务的模具开发基地。"},
    {id:"nanchang",city:"南昌",name:"南昌汽车零部件基地",role:"汽车零部件生产",business:["汽车"],x:76,y:77,type:"制造",note:"汽车业务制造网络中的生产基地。"},
    {id:"guangzhou",city:"广州",name:"广州低空经济研发中心",role:"低空经济研发试制",business:["低空经济"],x:67,y:89,type:"研发",note:"低空经济业务研发与试制布局。"},
  ];
  var panel=document.querySelector('[data-brain-panel="factory"]');
  if(!panel)return;
  var coordinates={beijing:[116.4,39.9],shenyang:[123.4,41.8],tianjin:[117.2,39.1],xingtai:[114.5,37.1],hefei:[117.2,31.8],luan:[116.5,31.7],shanghai:[121.5,31.2],xian:[108.9,34.3],chengdu:[104.1,30.7],changsha:[112.9,28.2],xiangtan:[112.9,27.8],nanchang:[115.9,28.7],guangzhou:[113.3,23.1]};
  var labelOffsets={beijing:[-38,-24],tianjin:[22,-8],xingtai:[-35,5],hefei:[9,-24],luan:[-35,7],shanghai:[28,9],changsha:[-36,-12],xiangtan:[-28,18],nanchang:[26,7]};
  var peopleProfile=document.createElement("div");peopleProfile.className="enterprise-people-profile";
  peopleProfile.innerHTML='<span>企业人才结构 / 资料口径</span><b>800+ <small>员工</small></b><b>约 20% <small>工程研发人员</small></b><p>总部：北京 · 研发与制造跨基地协同</p>';
  document.querySelector('[data-brain-panel="people"]').appendChild(peopleProfile);
  var space=panel.querySelector(".product-view-switch"),button=document.createElement("button");
  button.type="button";button.textContent="企业布局";button.setAttribute("aria-pressed","true");space.prepend(button);
  var root=document.createElement("section");root.className="enterprise-layout";root.setAttribute("aria-label","企业业务与基地布局");
  root.innerHTML='<div class="enterprise-profile"><span>企业版图</span><h2>北京总部牵引<br>多基地专业协同</h2><p>研发试制、工程开发与制造基地，围绕四大业务板块形成协同网络。</p><div class="enterprise-facts"><div><b>800+</b><span>员工 / 企业资料口径</span></div><div><b>约 20%</b><span>工程研发人员占比</span></div></div><div class="enterprise-businesses"><button type="button" data-business="全部" aria-pressed="true">全部布局</button><button type="button" data-business="汽车">汽车业务</button><button type="button" data-business="航空航天">航空航天</button><button type="button" data-business="装备">装备业务</button><button type="button" data-business="低空经济">低空经济</button></div><div class="enterprise-planning"><span>拓展规划</span><b>欧洲技术中心</b><small>规划中 / 地点尚未明确</small></div></div>'+
    '<div class="enterprise-map"><div class="enterprise-map-surface"></div><div class="enterprise-map-label">中国业务布局<small>点击基地查看专业分工</small></div><div class="enterprise-pins"></div><div class="enterprise-map-legend"><span>总部</span><span>研发</span><span>制造</span></div></div>'+
    '<aside class="enterprise-site-detail"><div class="enterprise-site-photo"></div><span class="enterprise-site-type"></span><h3></h3><p class="enterprise-site-role"></p><div class="enterprise-site-business"></div><p class="enterprise-site-note"></p><button type="button" class="enterprise-open-simulation">查看运行状态</button><small class="enterprise-site-source">布局与分工：用户提供的企业资料<br>园区图片：用户提供的展示资料</small></aside><div class="enterprise-footnote">企业布局与基地专业分工</div>';
  panel.appendChild(root);
  var selected=sites[0];
  root.querySelector(".enterprise-pins").innerHTML=sites.map(function(site){var coord=coordinates[site.id],offset=labelOffsets[site.id]||[0,14];return '<button type="button" class="enterprise-pin pin-'+site.type+'" data-site="'+site.id+'" style="left:'+(((coord[0]-73)/63*800+70)/960*100)+'%;top:'+(((54-coord[1])/36*440+30)/520*100)+'%;--label-x:'+offset[0]+'px;--label-y:'+offset[1]+'px"><i></i><span>'+site.city+'</span></button>';}).join("");

  /** 企业事实与运行仿真使用不同入口和来源。 */
  function selectSite(site) {
    selected=site;
    root.querySelectorAll("[data-site]").forEach(function(pin){pin.setAttribute("aria-pressed",String(pin.getAttribute("data-site")===site.id));});
    root.querySelector(".enterprise-site-type").textContent=site.type+" / "+site.city;
    root.querySelector(".enterprise-site-detail h3").textContent=site.name;
    root.querySelector(".enterprise-site-role").textContent=site.role;
    root.querySelector(".enterprise-site-business").textContent=site.business.join(" / ");
    root.querySelector(".enterprise-site-note").textContent=site.note;
    var photo=root.querySelector(".enterprise-site-photo");photo.hidden=!site.image;
    var images={beijing:"enterprise-headquarters.png",shanghai:"enterprise-shanghai.png",shenyang:"enterprise-shenyang.png",hefei:"enterprise-hefei.png"};
    photo.style.backgroundImage=site.image?'linear-gradient(0deg,#091b2ac7,transparent 50%),url("'+images[site.id]+'")':"none";
    photo.style.backgroundPosition="center";photo.style.backgroundSize="cover";
    photo.textContent=site.image||"";
    root.querySelector(".enterprise-open-simulation").hidden=!["hefei","luan","xian","chengdu"].includes(site.id);
  }
  root.querySelectorAll("[data-site]").forEach(function(pin){pin.addEventListener("click",function(){selectSite(sites.find(function(site){return site.id===pin.getAttribute("data-site");}));});});
  root.querySelectorAll("[data-business]").forEach(function(filter){filter.addEventListener("click",function(){
    var business=filter.getAttribute("data-business");
    root.querySelectorAll("[data-business]").forEach(function(item){item.setAttribute("aria-pressed",String(item===filter));});
    root.querySelectorAll("[data-site]").forEach(function(pin){var site=sites.find(function(item){return item.id===pin.getAttribute("data-site");});pin.classList.toggle("is-muted",business!=="全部"&&!site.business.includes(business));});
    if(business!=="全部")selectSite(sites.find(function(site){return site.business.includes(business);}));
  });});
  button.addEventListener("click",function(){panel.classList.add("show-enterprise");space.querySelectorAll("button").forEach(function(item){item.setAttribute("aria-pressed",String(item===button));});});
  space.querySelectorAll("[data-space]").forEach(function(item){item.addEventListener("click",function(){panel.classList.remove("show-enterprise");button.setAttribute("aria-pressed","false");});});
  root.querySelector(".enterprise-open-simulation").addEventListener("click",function(){window.HangyuBrainFactory.select(selected.id);space.querySelector('[data-space="campus"]').click();});
  var people=document.querySelector('[data-brain-panel="people"] .demo-screen-head h1 small');
  if(people)people.textContent="企业员工 800+ / 查看当班运行";
  panel.classList.add("show-enterprise");space.querySelectorAll("[data-space]").forEach(function(item){item.setAttribute("aria-pressed","false");});
  selectSite(selected);
})();

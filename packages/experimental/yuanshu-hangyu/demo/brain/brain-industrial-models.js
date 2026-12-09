/** 工业场景几何：以车间、机床、工位和任务拓扑表达业务空间；不处理网络或页面状态。 */
(function () {
  "use strict";
  var steel = "#8ca4b3", roof = "#c2d5db", dark = "#263c50", cyan = "#38c4c4", amber = "#e6ac58";

  /** 厂房采用矮宽尺度、连续屋脊、采光带和卷帘门。 */
  function hall(s, a, x, z, w, d, name, active) {
    a.box(s,x,110,z,w,43,d,steel);
    a.box(s,x-2,67,z-2,w+4,4,d+4,roof);
    for(var row=0;row<3;row++) a.box(s,x+8,62,z+8+row*(d-16)/3,w-16,3,3,dark);
    for(var door=0;door<3;door++) a.box(s,x+8+door*(w-16)/3,109,z-1,12,22,1,dark);
    for(var win=0;win<5;win++) a.box(s,x+w+.4,84,z+7+win*(d-14)/5,1,7,7,active?cyan:"#568697");
    a.box(s,x+5,92,z-2,w-10,3,1,active?cyan:dark);
    a.marker(s,[x+w/2,45,z+d/2],name,active?"正在执行":"运行中",active?amber:cyan);
  }

  /** 基地场景采用分区厂房、可辨道路、停车场、能源与物流设施。 */
  function factory(s,a) {
    var selected=window.HangyuBrainFactory.selected(),plant=window.HangyuBrainDemo.factories.find(function(item){return item.id===selected;});
    a.box(s,-260,124,-170,520,14,340,"#263b49");
    a.box(s,-252,110,-160,504,2,320,"#314b57");
    for(var tree=-225;tree<235;tree+=38) {
      a.box(s,tree,109,-156,20,1,13,"#355a4d");
      a.box(s,tree+8,108,-151,4,16,4,"#6d7566");
      a.box(s,tree+3,92,-156,15,16,15,"#477967");
    }
    a.box(s,-245,107,-3,490,1,32,"#172b39");
    a.box(s,-2,107,-154,31,1,306,"#172b39");
    for(var dash=-230;dash<240;dash+=26)a.box(s,dash,105,12,13,1,1,"#96a89d");
    for(var stripe=-140;stripe<140;stripe+=24)a.box(s,13,105,stripe,1,1,11,"#96a89d");
    hall(s,a,-217,-137,168,102,plant.lines[0][0].replace(/线$/, "车间"),s.focus===0);
    hall(s,a,47,-137,151,102,plant.lines[1][0].replace(/线$/, "车间"),s.focus===1);
    hall(s,a,-217,55,130,80,plant.lines[2][0].replace(/线$/, "中心"),s.focus===2);
    hall(s,a,62,58,144,78,"智能仓储",s.focus===3);
    a.box(s,-66,110,63,40,85,72,"#78909e");
    a.box(s,-69,25,60,46,4,78,roof);
    for(var level=0;level<5;level++) {
      a.box(s,-67,101-level*15,62,42,8,2,"#345a70");
      a.box(s,-69,91-level*15,60,46,2,78,roof);
    }
    a.box(s,-54,110,58,20,23,7,"#a89470");
    for(var i=0;i<7;i++) {
      a.box(s,215,109,-131+i*25,19,11,11,i%3===0?"#9cadb4":"#475d6d");
      a.box(s,-242,110,65+i*10,5,18,5,"#2b6c60");
    }
    var t=(s.time*20)%380;
    a.box(s,-200+t,102,3,23,10,13,amber);
    a.box(s,-200+t,92,3,7,7,13,roof);
    a.box(s,3,103,-135+(s.time*13)%260,13,8,19,cyan);
    a.marker(s,[-180+t,73,10],"跨车间配送","物料转运中",cyan,true);
    a.box(s,214,110,58,22,30,22,"#5b717e");
    a.box(s,214,80,58,22,4,22,roof);
    a.marker(s,[-43,25,99],"生产保障楼","调度 / 质量 / 工艺",steel,true);
  }

  /** 机床采用封闭防护舱、可视加工窗口、刀库及控制台。 */
  function equipment(s,a) {
    a.box(s,-208,144,-128,416,10,256,"#263b49");
    for(var mark=-180;mark<180;mark+=24)a.box(s,mark,132,102,12,1,2,amber);
    a.box(s,-125,128,-78,250,30,156,"#4b6375");
    a.box(s,-124,98,-76,36,163,150,steel);
    a.box(s,88,98,-76,36,163,150,steel);
    if(s.focus!==1&&s.focus!==2)a.box(s,-124,-65,-76,248,27,150,roof);
    a.box(s,-88,98,65,176,9,8,steel);
    a.box(s,-88,-38,-76,176,136,7,dark);
    if(s.focus!==1&&s.focus!==2)a.box(s,-84,94,71,167,119,2,"#193948");
    a.box(s,-90,94,76,8,128,4,roof);
    a.box(s,78,94,76,8,128,4,roof);
    var move=Math.sin(s.time*.6)*43;
    a.box(s,move-22,-6,-27,44,45,32,steel);
    a.box(s,move-9,40,-15,18,46,15,amber);
    a.box(s,-57,88,-20,114,19,70,dark);
    a.box(s,-24,69,0,48,19,32,"#b4c6cd");
    for(var rail=0;rail<6;rail++)a.box(s,-55+rail*20,68,-20,1,1,70,"#627e8b");
    a.box(s,130,101,-42,38,94,30,steel);
    a.box(s,132,21,-43,34,32,2,dark);
    a.box(s,137,15,-44,23,21,1,cyan);
    for(var key=0;key<3;key++)a.box(s,138+key*8,40,-44,4,4,1,roof);
    a.box(s,143,7,-31,8,16,8,amber);
    a.marker(s,[151,-24,-30],"MC-017","五轴加工中心",cyan);
    a.marker(s,[move,35,9],"主轴单元","温升偏高 · 预警",amber);
    a.marker(s,[-100,65,88],"HY-018 / 精密支承组件","工序 40 · 精加工",steel);
    for(var pallet=0;pallet<3;pallet++)a.box(s,-193,130,-70+pallet*53,36,20,35,"#68808b");
    a.marker(s,[-174,86,-20],"物料缓存区","齐套完成",cyan,true);
  }

  /** 智能体使用有向任务拓扑，连线粒子表示执行方向。 */
  function agents(s,a) {
    var nodes=[[0,0,-170],[-190,0,-65],[190,0,-65],[-190,0,85],[0,0,0],[190,0,85],[0,0,180]];
    var items=window.HangyuBrainDemo.agents;
    [[0,1],[0,2],[1,4],[2,4],[4,3],[4,5],[5,6],[3,6]].forEach(function(edge,i){
      var start=nodes[edge[0]],end=nodes[edge[1]],t=(s.time*.16+i*.13)%1;
      a.line(s,[start,end],i===2?amber:cyan,.48,false);
      a.dot(s,[start[0]+(end[0]-start[0])*t,start[1]+(end[1]-start[1])*t,start[2]+(end[2]-start[2])*t],i===2?amber:cyan,3);
    });
    nodes.forEach(function(p,i){
      a.box(s,p[0]-31,p[1]+8,p[2]-24,62,8,48,i===s.focus?amber:dark);
      a.box(s,p[0]-28,p[1]-1,p[2]-21,56,2,42,i===s.focus?amber:"#456c7b");
      a.marker(s,[p[0],p[1]-18,p[2]],items[i].name,items[i].state+" / "+items[i].load+"%",i===s.focus?amber:cyan);
    });
  }

  /** 人员用产线与岗位阵列表达协作，移动小人沿物流通道支援。 */
  function people(s,a) {
    a.box(s,-230,128,-150,460,12,300,"#263b49");
    a.box(s,-222,115,-140,444,2,280,"#354e59");
    a.box(s,-220,111,-8,440,1,36,dark);
    var plants=window.HangyuBrainDemo.factories;
    [[-170,-100],[-10,-100],[143,-100],[-130,72],[86,72]].forEach(function(p,i){
      for(var station=0;station<3;station++) {
        var x=p[0]+station*27;
        a.box(s,x-15,109,p[1]-12,22,19,22,steel);
        a.box(s,x-13,89,p[1]-10,18,2,18,dark);
        person(s,a,x-4,110,p[1]+22,i===s.focus?amber:cyan);
      }
      a.marker(s,[p[0]+17,38,p[1]],plants[i].name,plants[i].present+" 人 / "+plants[i].role,i===s.focus?amber:cyan);
    });
    for(var walk=0;walk<4;walk++) person(s,a,-195+(s.time*19+walk*87)%390,110,7,walk===0?amber:cyan);
    a.marker(s,[0,65,10],"跨岗支援通道","装配支援 · 2 人已确认",amber,true);
  }

  /** 头部与躯干组合成可辨识的岗位人员。 */
  function person(s,a,x,y,z,color) {
    a.box(s,x-3,y-14,z-3,6,9,6,color);
    a.box(s,x-5,y-5,z-3,10,9,6,color);
    a.box(s,x-4,y,z-2,3,5,4,dark);a.box(s,x+1,y,z-2,3,5,4,dark);
  }
  window.HangyuIndustrialModels={factory:factory,equipment:equipment,agents:agents,people:people};
})();

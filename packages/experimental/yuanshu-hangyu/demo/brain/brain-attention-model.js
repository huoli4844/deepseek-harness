/** 动态事件纯投影；按视角、工厂和频道筛选，不依赖计时器、界面或生产接口。 */
(function(){
  'use strict';
  /** 范围外工厂及跨厂事项完整排除，保证与经营总览设置口径一致。 */
  window.HangyuAttentionSelect=function(view,ids,index){
    var scope=window.HangyuAttentionData.events.filter(function(item){return view==='factory'?item.plants.includes(ids[0]):item.plants.every(function(id){return ids.includes(id);});});
    var business=scope.filter(function(item){return item.channel==='business';});
    var personal=scope.filter(function(item){return item.channel==='personal'&&item.audience===view;});
    var count=view==='overview'?Math.max(1,business.length):1;
    function wrap(value,length){return ((value%length)+length)%length;}
    return {businessCount:business.length,personalCount:personal.length,business:business.length?Array.from({length:Math.min(count,business.length)},function(_,offset){return business[wrap(index*count+offset,business.length)];}):[],businessList:business,personal:personal.length?personal[wrap(index,personal.length)]:null,personalList:personal,total:Math.max(Math.ceil(business.length/count),personal.length),page:index};
  };
})();

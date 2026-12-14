/** 同步快照纯投影；按北京业务时点计算新鲜度，不依赖浏览器界面或当前设备时区。 */
(function(){
  'use strict';
  var source=window.HangyuSync;
  /** 演示阈值为落后运营时点超过10分钟；不与真实连接成功状态混用。 */
  source.select=function(){
    var asOf=Date.parse(source.asOf.replace(' ','T')+':00+08:00');
    var rows=source.systems.map(function(item){var lag=Math.round((asOf-Date.parse(item.lastSync.replace(' ','T')+':00+08:00'))/60000);return {name:item.name,domain:item.domain,lastSync:item.lastSync,lag:lag,delayed:lag>10};});
    return {rows:rows,count:rows.length,lastSync:rows.reduce(function(latest,item){return item.lastSync>latest?item.lastSync:latest;},''),delayed:rows.filter(function(item){return item.delayed;}).length};
  };
})();

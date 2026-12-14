/** 经营演示同步状态弹窗；仅呈现固定仿真快照，不连接业务系统或伪造同步成功回执。 */
(function () {
  'use strict';
  var dialog=document.createElement('dialog'),opener=null;
  dialog.className='brain-sync-dialog executive-view';
  dialog.setAttribute('aria-label','数据同步状态');
  var vm=window.HangyuSync.select();
  var systems=vm.rows.map(function(item){return [item.name,item.domain,item.lastSync,item.delayed?'同步延迟':'数据快照'];});
  dialog.innerHTML='<header><div><h2>数据同步状态</h2><p>业务系统覆盖范围与数据时效</p></div><button type="button" data-sync-close aria-label="关闭数据同步状态">×</button></header><div class="brain-sync-summary"><span>展示系统<b>'+vm.count+' 个</b></span><span>上次同步时间<b>'+vm.lastSync.slice(5)+'</b></span><span>需要关注<b>'+vm.delayed+' 项同步延迟</b></span></div><div class="brain-sync-table"><table><thead><tr><th>业务系统</th><th>覆盖数据</th><th>上次同步时间（北京时间）</th><th>状态</th></tr></thead><tbody>'+systems.map(function(row){return '<tr>'+row.map(function(cell,index){return '<td'+(index===3?' class="'+(cell==='同步延迟'?'sync-delayed':'')+'"':'')+'>'+cell+'</td>';}).join('')+'</tr>';}).join('')+'</tbody></table></div><footer><span>设备快照落后运营时点 15 分钟，排程前需核实最新设备状态。</span><button type="button" data-sync-close>关闭</button></footer>';
  document.body.appendChild(dialog);
  document.addEventListener('click',function(event){var button=event.target.closest('[data-sync-status]');if(!button||!dialog.isConnected)return;opener=button;dialog.dataset.theme=button.closest('[data-theme]')?.dataset.theme||'dark';dialog.showModal();});
  dialog.addEventListener('click',function(event){if(event.target===dialog||event.target.closest('[data-sync-close]'))dialog.close();});
  dialog.addEventListener('close',function(){if(opener&&opener.isConnected)opener.focus();});
})();

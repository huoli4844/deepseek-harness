/** 风险识别展示：把风险投影渲染为摘要、矩阵、健康雷达、趋势与清单；只返回字符串，不读取 DOM 或接口。 */
(function () {
  "use strict";
  /** 场景文字只作纯文本呈现。 */
  function esc(value){return String(value).replace(/[&<>"']/g,function(char){return {"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char];});}
  /** 金额统一以万元显示。 */
  function amount(value){return Number(value).toLocaleString("zh-CN",{maximumFractionDigits:1});}
  /** 等级文案与模型阈值保持同一口径。 */
  function levelName(level){return level==="high"?"高":level==="mid"?"中":"低";}
  /** 风险摘要固定四项，范围变化时只改数值。 */
  function metrics(vm){
    var rows=[
      ["风险总数",vm.counts.total,"项",vm.counts.exposure?"风险敞口 "+amount(vm.counts.exposure)+" 万元":"以集团级风险为主"],
      ["高风险",vm.counts.high,"项","评分 ≥ 15，需经营者直接介入"],
      ["待处置",vm.counts.pending,"项","尚未明确责任与闭环时限"],
      ["本月新增",vm.counts.monthNew,"项","12 月新识别风险"]
    ];
    return '<div class="ceo-metrics ceo-risk-metrics" aria-label="风险识别摘要">'+rows.map(function(row,index){
      var warning=(index===1&&vm.counts.high)||(index===2&&vm.counts.pending);
      return '<div class="ceo-metric '+(warning?'is-warning':'')+'"><span>'+row[0]+'</span><strong>'+row[1]+'<small>'+row[2]+'</small></strong><p>'+row[3]+'</p></div>';
    }).join("")+'</div>';
  }
  /** 六维雷达自绘 SVG，分数只来自投影，不在界面重复计算。 */
  function radar(dims){
    var size=200,center=100,radius=66,step=Math.PI*2/dims.length;
    function point(value,index){var angle=-Math.PI/2+index*step;return [center+Math.cos(angle)*value,center+Math.sin(angle)*value];}
    var rings=[25,50,75,100].map(function(level){
      var points=dims.map(function(_,index){var item=point(radius*level/100,index);return item[0].toFixed(1)+","+item[1].toFixed(1);}).join(" ");
      return '<polygon class="ceo-radar-ring" points="'+points+'"/>';
    }).join("");
    var axes=dims.map(function(_,index){var item=point(radius,index);return '<line class="ceo-radar-axis" x1="'+center+'" y1="'+center+'" x2="'+item[0].toFixed(1)+'" y2="'+item[1].toFixed(1)+'"/>';}).join("");
    var area=dims.map(function(item,index){var dot=point(radius*item.score/100,index);return dot[0].toFixed(1)+","+dot[1].toFixed(1);}).join(" ");
    var dots=dims.map(function(item,index){var dot=point(radius*item.score/100,index);return '<circle class="ceo-radar-dot" cx="'+dot[0].toFixed(1)+'" cy="'+dot[1].toFixed(1)+'" r="2.4"/>';}).join("");
    var labels=dims.map(function(item,index){
      var angle=-Math.PI/2+index*step,dot=point(radius+18,index);
      var anchor=Math.abs(Math.cos(angle))<0.3?"middle":Math.cos(angle)>0?"start":"end";
      return '<text class="ceo-radar-label" x="'+dot[0].toFixed(1)+'" y="'+(dot[1]+3).toFixed(1)+'" text-anchor="'+anchor+'">'+esc(item.name)+'</text>'+
        '<text class="ceo-radar-value" x="'+dot[0].toFixed(1)+'" y="'+(dot[1]+15).toFixed(1)+'" text-anchor="'+anchor+'">'+Math.round(item.score)+'</text>';
    }).join("");
    return '<svg class="ceo-radar" viewBox="0 0 '+size+' '+size+'" role="img" aria-label="经营健康六维雷达图">'+rings+axes+'<polygon class="ceo-radar-area" points="'+area+'"/>'+dots+labels+'</svg>';
  }
  /** 雷达下方用条形补齐精确分数，颜色不单独承担含义。 */
  function healthDims(dims){
    return '<div class="ceo-health-dims">'+dims.map(function(item){
      return '<div class="ceo-health-dim" title="'+esc(item.note)+'"><span>'+esc(item.name)+'</span><i><b style="width:'+Math.max(2,item.score).toFixed(0)+'%"></b></i><strong>'+Math.round(item.score)+'</strong></div>';
    }).join("")+'</div>';
  }
  /** 5×5 矩阵同时表达概率、影响和风险数量，空格也保留以体现分布。 */
  function heatmap(matrix,selected){
    var lookup={};matrix.forEach(function(cell){lookup[cell.probability+"-"+cell.impact]=cell;});
    var rows=[5,4,3,2,1].map(function(probability){
      var cells=[1,2,3,4,5].map(function(impact){
        var cell=lookup[probability+"-"+impact],active=selected===probability+"-"+impact;
        return '<button type="button" class="ceo-heat-cell is-'+cell.level+(cell.count?"":" is-empty")+(active?" is-active":"")+'" data-risk-cell="'+probability+'-'+impact+'" aria-pressed="'+active+'" aria-label="概率 '+probability+'、影响 '+impact+'，'+cell.count+' 项风险"><b>'+cell.count+'</b></button>';
      }).join("");
      return '<div class="ceo-heat-row"><span class="ceo-heat-probability">'+probability+'</span>'+cells+'</div>';
    }).join("");
    return '<div class="ceo-heat-map"><div class="ceo-heat-head"><span></span>'+[1,2,3,4,5].map(function(impact){return '<span>'+impact+'</span>';}).join("")+'</div>'+rows+'<p class="ceo-heat-axis">影响程度 →</p></div>';
  }
  /** 近六个月新增与关闭并排，净增用于判断处置是否跟得上识别。 */
  function trend(data){
    var max=Math.max.apply(null,data.added.concat(data.closed).concat([1]));
    var columns=data.labels.map(function(label,index){
      var added=data.added[index],closed=data.closed[index];
      return '<div class="ceo-trend-col"><div class="ceo-trend-bars">'+
        '<i class="is-added" style="height:'+(added?Math.max(8,added/max*100):0)+'%" title="新增 '+added+' 项"></i>'+
        '<i class="is-closed" style="height:'+(closed?Math.max(8,closed/max*100):0)+'%" title="关闭 '+closed+' 项"></i>'+
        '</div><span>'+esc(label)+'</span></div>';
    }).join("");
    var addedTotal=data.added.reduce(function(total,value){return total+value;},0);
    var closedTotal=data.closed.reduce(function(total,value){return total+value;},0);
    return '<div class="ceo-trend"><div class="ceo-trend-chart">'+columns+'</div><div class="ceo-trend-summary"><span><i class="is-added"></i>新增 <b>'+addedTotal+'</b></span><span><i class="is-closed"></i>关闭 <b>'+closedTotal+'</b></span><span>净增 <b class="'+(addedTotal>closedTotal?'ceo-warn':'')+'">'+(addedTotal-closedTotal)+'</b></span></div></div>';
  }
  /** 清单按等级、矩阵单元格组合筛选；两个条件都为“全部”时展示全部风险。 */
  function filter(risks,level,cell){
    return risks.filter(function(item){
      if(level!=="all"&&item.level!==level)return false;
      if(cell){var parts=cell.split("-");if(item.probability!==Number(parts[0])||item.impact!==Number(parts[1]))return false;}
      return true;
    });
  }
  /** 筛选芯片同时显示数量，避免筛选后误判总量。 */
  function filters(counts,state){
    var items=[["all","全部",counts.total],["high","高",counts.high],["mid","中",counts.mid],["low","低",counts.low]];
    return '<div class="ceo-risk-filters">'+items.map(function(item){
      return '<button type="button" data-risk-level="'+item[0]+'" aria-pressed="'+(state.level===item[0])+'">'+item[1]+'<b>'+item[2]+'</b></button>';
    }).join("")+(state.cell?'<button type="button" class="ceo-risk-clear" data-risk-clear>清除矩阵筛选</button>':'')+'</div>';
  }
  /** 单条风险保留评分、敞口、趋势、责任与到期日，便于直接进入处置。 */
  function card(item){
    var trendText=item.trend==="up"?"↑ 上升":item.trend==="down"?"↓ 下降":"→ 持平";
    return '<article class="ceo-risk-item is-'+item.level+'"><header><span class="ceo-risk-category">'+esc(item.category)+'</span><b class="ceo-risk-score" title="概率 '+item.probability+' × 影响 '+item.impact+'">'+item.score+'<small>'+levelName(item.level)+'</small></b></header>'+
      '<h3>'+esc(item.title)+'</h3>'+
      '<div class="ceo-risk-meta"><span>'+(item.exposure?'敞口 '+amount(item.exposure)+' 万元':'非量化敞口')+'</span><span>'+esc(item.status)+'</span><span class="is-'+item.trend+'">'+trendText+'</span></div>'+
      '<p class="ceo-risk-action">'+esc(item.action)+'</p>'+
      '<footer><span>'+esc(item.owner)+'</span><time>'+esc(item.due)+'</time></footer></article>';
  }
  /** 风险页由三块分析面板和可滚动清单组成，筛选状态由调用方持有。 */
  function page(vm,state){
    var list=filter(vm.risks,state.level,state.cell);
    return '<div class="ceo-risk-body">'+
      '<div class="ceo-risk-grid">'+
        '<section class="ceo-risk-card"><header class="ceo-section-head"><h2>经营健康度</h2><span>'+esc(vm.name)+' · 满分 100</span></header><div class="ceo-health-body">'+
          radar(vm.health)+'<div class="ceo-health-score"><strong>'+vm.healthScore+'</strong><span>综合健康度</span><p>最需关注：'+esc(vm.weakest.name)+' '+Math.round(vm.weakest.score)+' 分</p></div></div>'+healthDims(vm.health)+'</section>'+
        '<section class="ceo-risk-card"><header class="ceo-section-head"><h2>风险矩阵</h2><span>概率 × 影响 · 点击筛选</span></header>'+heatmap(vm.matrix,state.cell)+'<div class="ceo-risk-legend"><span class="is-low">低 1—7</span><span class="is-mid">中 8—14</span><span class="is-high">高 15—25</span></div></section>'+
        '<section class="ceo-risk-card"><header class="ceo-section-head"><h2>处置趋势</h2><span>近 6 个月 · 新增 / 关闭</span></header>'+trend(vm.trend)+'</section>'+
      '</div>'+
      '<section class="ceo-risk-list"><header class="ceo-section-head"><h2>风险清单</h2><span>'+list.length+' / '+vm.counts.total+' 项 · 按评分与敞口排序</span></header>'+filters(vm.counts,state)+
        '<div class="ceo-risk-cards">'+(list.length?list.map(card).join(""):'<p class="ceo-risk-empty">当前筛选条件下没有风险事项。</p>')+'</div></section>'+
    '</div>';
  }
  window.HangyuExecutiveRisk={metrics:metrics,page:page,filter:filter};
})();

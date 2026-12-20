/** 订单灵动岛展示层；只渲染演进快照，不读业务接口或持有播放状态。 */
(function () {
  'use strict';
  function summary(vm, esc) {
    return '<i class="nn-order-pulse"></i><span><b>模拟订单 · ' + esc(vm.order.id) + '</b><small><span class="nn-order-stage">'
      + esc(vm.stage ? vm.stage.name : '排单 → 生产 → 交付') + '</span><em>' + vm.progress + '%</em></small></span><span aria-hidden="true">⌄</span>';
  }
  function panel(vm, esc) {
    function metric(name, value) { return '<div><small>' + name + '</small><b>' + value + '</b></div>'; }
    return '<header><div><small>两厂订单运营全过程</small><h3>' + esc(vm.order.name) + '</h3></div><button type="button" data-order-action="collapse" aria-label="收起订单面板" title="收起">×</button></header>'
      + '<p class="nn-order-meta">' + esc(vm.order.customer) + ' · ' + vm.order.quantity + '件 · 六安 → 合肥 · 交付 ' + esc(vm.order.due) + '</p>'
      + '<div class="nn-order-kpis">' + metric('合同收入',vm.order.amount + '万') + metric('预计总成本',vm.cost + '万') + metric('预计毛利',vm.profit + '万 / ' + vm.margin + '%')
      + metric('交付进度',vm.delivered + '/' + vm.order.quantity) + metric('已收款',vm.cash + '万') + '</div>'
      + '<div class="nn-order-controls"><button type="button" data-order-action="toggle"' + (vm.completed ? ' disabled' : '') + '>' + (vm.running ? '暂停' : vm.index < 0 ? '开始演进' : vm.completed ? '已完成' : '继续') + '</button>'
      + '<button type="button" data-order-action="next"' + (vm.completed ? ' disabled' : '') + '>下一阶段</button><button type="button" data-order-action="reset">重新开始</button><span>阶段 ' + Math.max(0,vm.index + 1) + '/' + vm.stages.length + '</span></div>'
      + '<div class="nn-order-current"><b>' + esc(vm.stage ? vm.stage.name + ' · ' + vm.stage.owner : '等待启动') + '</b><p>' + esc(vm.stage ? vm.stage.action : '核对需求、收益和两厂可用资源，开始订单运营全过程。') + '</p><small>' + esc(vm.stage ? vm.stage.output : '两厂排程、生产、物流、交付和资金同步演进') + '</small></div>'
      + '<div class="nn-order-production"><span>六安热处理 <b>' + vm.heat + '/600</b></span><span>合肥精加工 <b>' + vm.machining + '/600</b></span><span>客户签收 <b>' + vm.delivered + '/600</b></span></div>'
      + '<div class="nn-order-timeline">' + vm.stages.map(function (stage,index) { return '<button type="button" data-order-node="' + stage.id + '" class="' + (index < vm.index ? 'is-done' : index === vm.index ? 'is-current' : '') + '"><i>' + (index < vm.index ? '✓' : index + 1) + '</i><span><b>' + esc(stage.name) + '</b><small>' + esc(stage.owner + ' · ' + stage.date) + '</small></span></button>'; }).join('') + '</div>'
      + '<details class="nn-order-cost"><summary>成本归集口径 · ' + vm.cost + '万元</summary>' + vm.order.costs.map(function (row) { return '<span>' + esc(row[0]) + '<b>' + row[1] + '万</b></span>'; }).join('') + '</details>';
  }
  window.HangyuNeuralOrderView = { summary: summary, panel: panel };
})();

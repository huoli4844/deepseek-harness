/** 异构接入监视容器；呈现四厂链路及消息轨迹，不调用外部系统或自动重试真实业务。 */
(function () {
  'use strict';
  var time = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false });
  function shell(data) {
    return '<div class="nn-access-scope nn-tabs" role="tablist" aria-label="接入工厂"><button type="button" role="tab" aria-selected="true" data-nn-access-factory="all">全部</button>'
      + data.factories.map(function (factory) { return '<button type="button" role="tab" aria-selected="false" data-nn-access-factory="' + factory.id + '">' + factory.name + '</button>'; }).join('')
      + '</div><div class="nn-access-stats" data-nn-access-stats></div><div class="nn-access-scroll nn-scroll"><div data-nn-access-rows></div><div class="nn-access-trace" data-nn-access-trace></div></div>';
  }
  function rows(vm, selected, esc) {
    return vm.rows.map(function (row) { return '<button type="button" class="nn-access-row' + (selected === row.id ? ' is-selected' : '') + '" data-nn-access-type="' + row.id + '" data-nn-node="' + ({ device: 'dispatch-equipment-agent', erp: 'dispatch-order-agent', mes: 'dispatch-execute-agent', qms: 'process-verify-agent' }[row.id]) + '" aria-pressed="' + (selected === row.id) + '">'
      + '<i class="is-' + (row.state === '在线' ? 'online' : 'warning') + '"></i><span><b>' + row.name + (row.count ? ' · ' + row.count + ' 台' : '') + '</b><small>' + esc(row.scope) + ' · ' + row.protocol + '</small></span>'
      + '<span><em class="' + (row.state === '在线' ? 'is-online' : 'is-warning') + '">' + row.state + ' ›</em><small>' + row.lag + ' ms · ' + time.format(new Date(row.at)) + '</small></span></button>'; }).join('');
  }
  function trace(vm, esc) {
    var item = vm.focused;
    return '<div class="nn-trace-head"><b>' + esc(item.factoryName + ' · ' + item.name) + '</b><button type="button" data-nn-access-back>返回链路</button></div>'
      + '<code>' + esc(item.trace) + '</code><p>' + esc(item.payload) + ' · ' + esc(item.order) + '</p>'
      + '<div class="nn-trace-stages">' + vm.stages.map(function (name, index) { return '<span class="' + (index <= item.phase ? 'is-done' : '') + '">' + name + '</span>'; }).join('') + '</div>'
      + '<div class="nn-trace-route">' + esc(item.factoryName + ' ' + item.name) + ' → 星云接入 → 智慧脑 → ' + esc(item.destination) + '</div>'
      + '<div class="nn-trace-foot"><span>' + esc(item.receipt) + '</span><small title="' + esc(item.validation) + '">' + (item.phase >= 1 ? '校验 / 去重 ✓' : '等待校验') + '</small></div>';
  }
  function mount(root, data) {
    var factoryId = 'all', typeId = 'device', elapsed = 0, lastSignal = 0;
    root.querySelector('[data-nn-access]').innerHTML = shell(data);
    root.querySelector('[data-nn-access]').dataset.mode = 'list';
    function update(nextElapsed, collect) {
      elapsed = nextElapsed;
      var vm = window.HangyuNeuralAccessModel.select(data, elapsed, factoryId, typeId);
      var active = document.activeElement, focused = active && active.dataset.nnAccessType;
      root.querySelector('[data-nn-access-count]').textContent = vm.online + '/' + vm.count + ' 在线';
      root.querySelector('[data-nn-access-stats]').innerHTML = '<span>接入链路 <b>' + vm.count + '</b></span><span>待回执 <b>' + vm.pending + '</b></span><span>重试 <b class="' + (vm.retry ? 'is-warning' : '') + '">' + vm.retry + '</b></span>';
      root.querySelector('[data-nn-access-rows]').innerHTML = rows(vm, typeId, window.HangyuNeuralView.esc);
      root.querySelector('[data-nn-access-trace]').innerHTML = trace(vm, window.HangyuNeuralView.esc);
      if (focused) root.querySelector('[data-nn-access-type="' + focused + '"]').focus({ preventScroll: true });
      var sequence = Math.floor(elapsed / 5000);
      if (collect && sequence > lastSignal) {
        lastSignal = sequence;
        var sources = window.HangyuNeuralAccessModel.connections(data, elapsed);
        var source = sources[sequence % sources.length];
        return source.state === '在线' ? source : null;
      }
      return null;
    }
    root.addEventListener('click', function (event) {
      var button = event.target.closest('button'); if (!button) return;
      if (button.hasAttribute('data-nn-access-factory')) {
        factoryId = button.dataset.nnAccessFactory;
        root.querySelector('[data-nn-access]').dataset.mode = 'list';
        root.querySelectorAll('[data-nn-access-factory]').forEach(function (item) { item.setAttribute('aria-selected', String(item === button)); });
        update(elapsed);
      }
      if (button.hasAttribute('data-nn-access-type')) { typeId = button.dataset.nnAccessType; root.querySelector('[data-nn-access]').dataset.mode = 'trace'; update(elapsed); }
      if (button.hasAttribute('data-nn-access-back')) root.querySelector('[data-nn-access]').dataset.mode = 'list';
    });
    update(0);
    return { update: update };
  }
  window.HangyuNeuralAccess = { mount: mount };
})();

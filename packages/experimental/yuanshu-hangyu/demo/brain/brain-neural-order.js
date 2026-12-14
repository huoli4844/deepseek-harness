/** 订单场景控制器；维护单一播放状态并同步视图事件，不向真实生产、物流或财务系统写入。 */
(function () {
  'use strict';
  function mount(root, onStage, onSelect) {
    var api = window.HangyuNeuralOrderModel, data = window.HangyuNeuralOrderData, view = window.HangyuNeuralOrderView;
    var state = api.create(), expanded = false, lastAt = performance.now();
    var wrapper = document.createElement('div'); wrapper.className = 'nn-order-island';
    wrapper.innerHTML = '<button type="button" class="nn-order-toggle" aria-expanded="false" aria-controls="nn-order-panel" title="查看订单全过程"></button><section id="nn-order-panel" class="nn-order-panel" hidden></section>';
    root.querySelector('.nn-window-manager').prepend(wrapper);
    var toggle = wrapper.querySelector('.nn-order-toggle'), panel = wrapper.querySelector('.nn-order-panel'), esc = window.HangyuNeuralView.esc;
    function render() {
      var vm = api.snapshot(state, data), focused = document.activeElement, action = focused && focused.dataset.orderAction;
      toggle.innerHTML = view.summary(vm, esc); toggle.setAttribute('aria-expanded', String(expanded)); panel.hidden = !expanded;
      wrapper.classList.toggle('is-running',state.running); wrapper.classList.toggle('is-complete',vm.completed);
      panel.innerHTML = view.panel(vm,esc);
      if (action && expanded) { var button = panel.querySelector('[data-order-action="' + action + '"]'); if (button && !button.disabled) button.focus({preventScroll:true}); }
    }
    function transition(next) {
      var changed = next.index !== state.index || next.run !== state.run; state = next;
      if (changed) onStage(api.snapshot(state,data), state.run);
      render();
    }
    function click(event) {
      if (event.target.closest('.nn-order-toggle')) { expanded = !expanded; render(); return; }
      var button = event.target.closest('button'); if (!button) return;
      if (button.dataset.orderNode) { onSelect(button.dataset.orderNode); return; }
      var action = button.dataset.orderAction; if (!action) return;
      if (action === 'collapse') { expanded = false; render(); toggle.focus(); return; }
      lastAt = performance.now(); transition(api.command(state, action, data.stages.length));
    }
    function key(event) { if (event.key === 'Escape' && expanded) { expanded = false; render(); toggle.focus(); } }
    function sample() {
      var now = performance.now(), delta = Math.min(1000, now - lastAt); lastAt = now;
      if (document.hidden || !root.classList.contains('is-active')) return;
      var next = api.advance(state,delta,data.stages.length);
      if (next.index !== state.index) transition(next); else state = next;
    }
    wrapper.addEventListener('click',click); wrapper.addEventListener('keydown',key); render();
    var timer = window.setInterval(sample,500);
    return { active: function () { return state.index >= 0 && state.index < data.stages.length - 1; },
      dispose: function () { window.clearInterval(timer); wrapper.removeEventListener('click',click); wrapper.removeEventListener('keydown',key); wrapper.remove(); } };
  }
  window.HangyuNeuralOrder = { mount: mount };
})();

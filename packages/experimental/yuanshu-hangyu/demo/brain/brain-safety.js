/** 安全与环保页面容器：装配本地演示数据、视图模型和展示层，不请求接口。 */
(function () {
  "use strict";

  var root = document.querySelector("[data-safety-dashboard]");
  if (!root) return;
  var viewModel = window.HangyuSafetyModel.createViewModel(window.HangyuSafetyData);
  root.innerHTML = window.HangyuSafetyView.render(viewModel);
  if (window.HangyuAssistantMountFixed) window.HangyuAssistantMountFixed(root);
  var tabs = Array.prototype.slice.call(root.querySelectorAll('[data-safety-tab]'));
  function show(name, focus) {
    tabs.forEach(function (tab) {
      var selected = tab.dataset.safetyTab === name;
      tab.setAttribute('aria-selected', String(selected));
      tab.tabIndex = selected ? 0 : -1;
    });
    root.querySelectorAll('[data-safety-pane]').forEach(function (pane) { pane.hidden = pane.dataset.safetyPane !== name; });
    if (focus) root.querySelector('[data-safety-tab="' + name + '"]').focus();
  }
  root.addEventListener('click', function (event) {
    var tab = event.target.closest('[data-safety-tab]');
    if (tab) show(tab.dataset.safetyTab, false);
  });
  root.addEventListener('keydown', function (event) {
    var index = tabs.indexOf(document.activeElement);
    if (index < 0 || (event.key !== 'ArrowLeft' && event.key !== 'ArrowRight')) return;
    event.preventDefault();
    var next = tabs[(index + (event.key === 'ArrowRight' ? 1 : -1) + tabs.length) % tabs.length];
    show(next.dataset.safetyTab, true);
  });
  show('security', false);
})();

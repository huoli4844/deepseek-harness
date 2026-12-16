/** 安全与环保页面容器：装配本地演示数据、视图模型和展示层，不请求接口。 */
(function () {
  "use strict";

  var root = document.querySelector("[data-safety-dashboard]");
  if (!root) return;
  var viewModel = window.HangyuSafetyModel.createViewModel(window.HangyuSafetyData);
  root.innerHTML = window.HangyuSafetyView.render(viewModel);
  if (window.HangyuAssistantMountFixed) window.HangyuAssistantMountFixed(root);
  var selectedCamera = (viewModel.cameras.filter(function (camera) { return camera.video; })[0] || viewModel.cameras[0] || {}).id;
  function selectCamera(id) {
    selectedCamera = id;
    root.querySelectorAll('[data-safety-camera]').forEach(function (camera) {
      camera.setAttribute('aria-pressed', String(camera.dataset.safetyCamera === id));
    });
    window.HangyuSafetyView.renderCameraTimeline(root, viewModel, id);
  }
  selectCamera(selectedCamera);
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
    var camera = event.target.closest('[data-safety-camera]');
    if (camera) { selectCamera(camera.dataset.safetyCamera); return; }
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
  var liveTimer = window.setInterval(function () {
    if (document.hidden) return;
    var panel = root.closest('[data-brain-panel="safety"]');
    if (panel && !panel.classList.contains('is-active')) return;
    var next = window.HangyuSafetyModel.step(viewModel);
    window.HangyuSafetyView.update(root, next);
  }, 1500);
  window.addEventListener('pagehide', function () { window.clearInterval(liveTimer); });
})();

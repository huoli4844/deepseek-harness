/** 星云和智能体悬停详情；读取当前节点与活动快照，不改变选中状态或执行业务动作。 */
(function () {
  'use strict';
  function mount(root, model, detailOf) {
    var chart = root.querySelector('[data-neural-chart]'), points = [], pointer = null, previousContent = '', geometryAt = 0;
    var tooltip = document.createElement('aside'); tooltip.className = 'nn-hover-detail'; tooltip.hidden = true;
    tooltip.setAttribute('role', 'tooltip'); tooltip.id = 'nn-node-tooltip'; root.appendChild(tooltip);
    function hide() { tooltip.hidden = true; }
    function render(id, x, y, anchor) {
      var node = model.nodes.find(function (item) { return item.key === id; });
      if (!node) { hide(); return; }
      var content = detailOf ? detailOf(id) : window.HangyuNeuralView.detail(node);
      if (content !== previousContent) { tooltip.innerHTML = '<div class="nn-detail">' + content + '</div>'; previousContent = content; }
      tooltip.hidden = false;
      var base = root.getBoundingClientRect(), box = anchor || { left: x, top: y, width: 1, height: 1 };
      var left = box.left - base.left + box.width + 14, top = box.top - base.top + (box.height - tooltip.offsetHeight) / 2;
      if (left + tooltip.offsetWidth > root.clientWidth - 8) left = box.left - base.left - tooltip.offsetWidth - 14;
      tooltip.style.left = Math.max(8, left) + 'px';
      tooltip.style.top = Math.max(8, Math.min(root.clientHeight - tooltip.offsetHeight - 8, top)) + 'px';
    }
    function inspect() {
      if (!pointer || pointer.dragging) { hide(); return; }
      var item = pointer.target.closest('[data-nn-node], [data-nn-select], [data-nn-agent-card]');
      if (item && !chart.contains(item)) {
        var itemKey = item.dataset.nnNode || item.dataset.nnSelect || item.dataset.nnAgentCard, itemBox = item.getBoundingClientRect();
        render(itemKey, itemBox.left, itemBox.top, itemBox); return;
      }
      if (!chart.contains(pointer.target)) { hide(); return; }
      var box = chart.getBoundingClientRect(), best = null, distance = 15;
      points.forEach(function (point) {
        var delta = Math.hypot(point.x + box.left - pointer.x, point.y + box.top - pointer.y);
        if (delta < distance) { best = point; distance = delta; }
      });
      if (best) render(best.key, box.left + best.x, box.top + best.y, { left: box.left + best.x, top: box.top + best.y, width: 1, height: 1 }); else hide();
    }
    function move(event) { pointer = { x: event.clientX, y: event.clientY, target: event.target, dragging: event.buttons !== 0 }; inspect(); }
    function geometry(event) { points = event.detail.points || []; if (pointer && performance.now() - geometryAt > 150) { geometryAt = performance.now(); inspect(); } }
    function leave() { pointer = null; hide(); }
    function out(event) {
      var item = event.target.closest('[data-nn-node], [data-nn-select], [data-nn-agent-card]');
      if (item && (!event.relatedTarget || !item.contains(event.relatedTarget))) leave();
    }
    function focus(event) {
      var card = event.target.closest('[data-nn-agent-card]'); if (!card) return;
      var box = card.getBoundingClientRect(); render(card.dataset.nnAgentCard, box.left, box.bottom, box);
    }
    root.addEventListener('pointermove', move); root.addEventListener('pointerleave', leave); root.addEventListener('pointerout', out);
    root.addEventListener('pointerdown', leave); root.addEventListener('focusin', focus); root.addEventListener('focusout', hide);
    chart.addEventListener('chart-neural-geometry', geometry);
    return { dispose: function () {
      root.removeEventListener('pointermove', move); root.removeEventListener('pointerleave', leave); root.removeEventListener('pointerout', out);
      root.removeEventListener('pointerdown', leave); root.removeEventListener('focusin', focus); root.removeEventListener('focusout', hide);
      chart.removeEventListener('chart-neural-geometry', geometry); tooltip.remove();
    } };
  }
  window.HangyuNeuralHover = { mount: mount };
})();

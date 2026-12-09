/** 多节点详情浮窗；负责空位布局、拖动及星点连线，不读取接口或执行调度。 */
(function () {
  'use strict';
  function mount(root, chart, htmlOf) {
    var source = root.querySelector('[data-nn-node-peek]'), cards = new Map(), points = {}, drag = null, serial = 300;
    var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.classList.add('nn-detail-links'); svg.setAttribute('aria-hidden', 'true'); root.appendChild(svg);
    source.classList.add('nn-detail-source');
    function bounds(element) {
      var box = element.getBoundingClientRect(), base = root.getBoundingClientRect();
      return { x: box.left - base.left, y: box.top - base.top, w: box.width, h: box.height };
    }
    function clamp(rect) { return { x: Math.max(8, Math.min(root.clientWidth - rect.w - 8, rect.x)),
      y: Math.max(58, Math.min(root.clientHeight - rect.h - 8, rect.y)), w: rect.w, h: rect.h }; }
    function move(item, rect) {
      item.rect = clamp(rect);
      Object.assign(item.element.style, { left: item.rect.x + 'px', top: item.rect.y + 'px', width: item.rect.w + 'px', height: item.rect.h + 'px' });
    }
    function overlap(a, b) { return Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x))
      * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)); }
    function place(item, point) {
      var width = Math.min(320, Math.max(230, root.clientWidth * 0.23)), height = Math.min(340, root.clientHeight - 100);
      var occupied = Array.from(root.querySelectorAll('.nn-window:not(.nn-detail-source):not([hidden])')).filter(function (el) { return el !== item.element; }).map(bounds);
      var choices = [], step = 26;
      for (var y = 62; y <= root.clientHeight - height - 20; y += step) {
        for (var x = 12; x <= root.clientWidth - width - 12; x += step) {
          var rect = { x: x, y: y, w: width, h: height };
          var collision = occupied.reduce(function (sum, box) { return sum + overlap(rect, box); }, 0);
          var coversPoint = point && point.x > x - 20 && point.x < x + width + 20 && point.y > y - 20 && point.y < y + height + 20;
          var centerPenalty = Math.max(0, root.clientWidth * 0.27 - Math.abs(x + width / 2 - root.clientWidth / 2));
          choices.push({ rect: rect, score: collision * 20 + (coversPoint ? width * height * 40 : 0) + centerPenalty * 30 + y * 0.02 });
        }
      }
      choices.sort(function (a, b) { return a.score - b.score; });
      move(item, choices.length ? choices[0].rect : { x: 12, y: 62, w: width, h: height });
    }
    function draw() {
      var offset = bounds(chart);
      svg.setAttribute('width', String(root.clientWidth)); svg.setAttribute('height', String(root.clientHeight));
      cards.forEach(function (item, key) {
        var point = points[key]; item.line.style.display = !point || item.element.hidden ? 'none' : '';
        if (!point || item.element.hidden) return;
        var x = point.x + offset.x, y = point.y + offset.y, box = item.rect;
        var endX = Math.max(box.x, Math.min(box.x + box.w, x));
        var endY = Math.max(box.y, Math.min(box.y + box.h, y));
        if (x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.h) endX = x < box.x + box.w / 2 ? box.x : box.x + box.w;
        item.line.setAttribute('d', 'M ' + x + ' ' + y + ' L ' + endX + ' ' + endY);
      });
    }
    function close(key) {
      var item = cards.get(key); if (!item) return;
      item.element.remove(); item.line.remove(); cards.delete(key);
      (chart.firstElementChild || chart).dispatchEvent(new CustomEvent('chart-neural-pin', { detail: { key: key, pinned: false } }));
      if (!cards.size) source.hidden = true;
    }
    function open(key, point) {
      if (root.dataset.nnDetailsEnabled === 'false') return;
      source.hidden = false;
      var item = cards.get(key);
      if (item) { item.element.hidden = false; item.element.style.zIndex = String(++serial); draw(); return; }
      var element = document.createElement('aside'); element.className = 'nn-window nn-node-peek nn-pinned-detail';
      element.dataset.nnDetailKey = key;
      element.innerHTML = '<header class="nn-window-handle" tabindex="0" aria-label="拖动节点详情"><span>节点详情</span><button type="button" aria-label="关闭节点详情" title="关闭节点详情">×</button></header><div class="nn-detail">' + htmlOf(key) + '</div>';
      var line = document.createElementNS('http://www.w3.org/2000/svg', 'path'); svg.appendChild(line); root.appendChild(element);
      item = { element: element, line: line, rect: null }; cards.set(key, item);
      if (point) points[key] = point;
      place(item, point); element.style.zIndex = String(++serial);
      element.querySelector('button').addEventListener('click', function () { close(key); });
      (chart.firstElementChild || chart).dispatchEvent(new CustomEvent('chart-neural-pin', { detail: { key: key, pinned: true } }));
      draw();
    }
    function down(event) {
      var element = event.target.closest('.nn-pinned-detail'), header = event.target.closest('.nn-window-handle');
      if (!element || !header || event.button !== 0 || event.target.closest('button')) return;
      var item = cards.get(element.dataset.nnDetailKey); element.style.zIndex = String(++serial);
      drag = { item: item, x: event.clientX - item.rect.x, y: event.clientY - item.rect.y, id: event.pointerId };
      header.setPointerCapture(event.pointerId); event.preventDefault();
    }
    function moving(event) { if (drag && event.pointerId === drag.id) { move(drag.item, Object.assign({}, drag.item.rect, { x: event.clientX - drag.x, y: event.clientY - drag.y })); draw(); } }
    function stop() { drag = null; }
    function geometry(event) { points = Object.fromEntries(event.detail.points.map(function (point) { return [point.key, point]; })); draw(); }
    function resize() { cards.forEach(function (item) { move(item, item.rect); }); draw(); }
    function reset() { Array.from(cards.keys()).forEach(close); }
    var observer = new MutationObserver(function () { cards.forEach(function (item) { item.element.hidden = source.hidden; }); draw(); });
    observer.observe(source, { attributes: true, attributeFilter: ['hidden'] });
    root.addEventListener('pointerdown', down); root.addEventListener('pointermove', moving);
    root.addEventListener('pointerup', stop); root.addEventListener('pointercancel', stop);
    root.addEventListener('hangyu-reset-agent-cards', reset);
    chart.addEventListener('chart-neural-geometry', geometry); window.addEventListener('resize', resize);
    return { open: open, refresh: function () { cards.forEach(function (item, key) { if (!item.element.hidden) item.element.querySelector('.nn-detail').innerHTML = htmlOf(key); }); },
      dispose: function () { reset(); observer.disconnect(); svg.remove(); root.removeEventListener('pointerdown', down); root.removeEventListener('pointermove', moving); root.removeEventListener('pointerup', stop); root.removeEventListener('pointercancel', stop); root.removeEventListener('hangyu-reset-agent-cards', reset); chart.removeEventListener('chart-neural-geometry', geometry); window.removeEventListener('resize', resize); } };
  }
  window.HangyuNeuralDetails = { mount: mount };
})();

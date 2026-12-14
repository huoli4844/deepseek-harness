/** 星云网关与外部面板的双段路由；消费共享图表坐标，不绘制业务图谱、不执行消息发送。 */
(function () {
  'use strict';
  function gateway(center, target, points) {
    var dx = target.x - center.x, dy = target.y - center.y, length = Math.max(1, Math.hypot(dx, dy));
    var candidates = points.filter(function (point) { return point.key && point.key !== 'brain' && Math.hypot(point.x - center.x, point.y - center.y) > 55; });
    var radius = Math.max.apply(null, candidates.map(function (point) { return Math.hypot(point.x - center.x, point.y - center.y); }).concat([80]));
    return candidates.reduce(function (best, point) {
      var x = point.x - center.x, y = point.y - center.y, r = Math.max(1, Math.hypot(x, y));
      var score = (x * dx + y * dy) / (r * length) - Math.abs(r - radius * 0.82) / radius * 0.55;
      return !best || score > best.score ? { point: point, score: score } : best;
    }, null);
  }
  function segment(inbound, elapsed) {
    if (elapsed < 0 || elapsed >= 2400) return null;
    var boundary = inbound ? 1600 : 800;
    return { inner: inbound ? elapsed >= boundary : elapsed < boundary,
      progress: elapsed < boundary ? elapsed / boundary : (elapsed - boundary) / (2400 - boundary),
      phase: inbound ? elapsed < boundary ? '接入星云' : '同步智慧脑' : elapsed < boundary ? '星云路由' : '分发外部' };
  }
  function mount(root, chart) {
    var geometry = null, active = [], frame = 0, flashes = new Map();
    var layer = root.querySelector('.nn-beams'), reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    function receive(event) { geometry = event.detail; }
    chart.addEventListener('chart-neural-geometry', receive);
    function flash(target) {
      if (!target || target.hidden) return;
      if (flashes.has(target)) window.clearTimeout(flashes.get(target));
      target.classList.add('is-receiving');
      flashes.set(target, window.setTimeout(function () { target.classList.remove('is-receiving'); flashes.delete(target); }, 950));
    }
    function remove(item) { item.element.remove(); }
    function draw(item, now) {
      var elapsed = now - item.started;
      var phase = item.nodes ? (elapsed < 2400 ? { progress: elapsed / 2400, inner: true, phase: '内部节点传递' } : null) : segment(item.inbound, elapsed);
      if (!phase || !item.target.isConnected || (!item.nodes && (item.target.hidden || !item.target.getClientRects().length))) {
        remove(item);
        if (!phase && item.target.isConnected && !item.target.hidden) { flash(item.target); flash(item.target.closest('.nn-window')); }
        if (!phase && item.onComplete) window.queueMicrotask(item.onComplete);
        return false;
      }
      if (!geometry) return true;
      var base = root.getBoundingClientRect(), box = chart.getBoundingClientRect(), target = item.target.getBoundingClientRect();
      var center = { x: geometry.center.x + box.left - base.left, y: geometry.center.y + box.top - base.top };
      var from, to;
      if (item.nodes) {
        var source = geometry.points.find(function (point) { return point.key === item.nodes.source; });
        var destination = geometry.points.find(function (point) { return point.key === item.nodes.target; });
        if (!source || !destination) return true;
        from = { x: source.x + box.left - base.left, y: source.y + box.top - base.top };
        to = { x: destination.x + box.left - base.left, y: destination.y + box.top - base.top };
        item.port = destination.key;
      } else {
      var external = { x: target.left + target.width / 2 - base.left, y: target.top + target.height / 2 - base.top };
      var chosen = item.port && geometry.points.find(function (point) { return point.key === item.port; });
      if (!chosen) {
        var nearest = gateway(geometry.center, { x: external.x - box.left + base.left, y: external.y - box.top + base.top }, geometry.points);
        if (!nearest) return true;
        chosen = nearest.point; item.port = chosen.key;
      }
      var port = { x: chosen.x + box.left - base.left, y: chosen.y + box.top - base.top };
      from = item.inbound ? phase.inner ? port : external : phase.inner ? center : port;
      to = item.inbound ? phase.inner ? center : port : phase.inner ? port : external;
      }
      var dx = to.x - from.x, dy = to.y - from.y, angle = Math.atan2(dy, dx), distance = Math.hypot(dx, dy);
      var travel = phase.progress * distance;
      item.element.style.left = from.x + 'px'; item.element.style.top = from.y + 'px';
      item.element.style.width = distance + 'px'; item.element.style.transform = 'rotate(' + angle + 'rad)';
      item.element.dataset.phase = phase.phase; item.element.dataset.gateway = item.port;
      item.head.style.left = Math.max(0, travel - 38) + 'px'; item.head.style.width = Math.min(38, travel + 1) + 'px';
      item.head.style.opacity = String(Math.min(1, phase.progress * 12, (1 - phase.progress) * 12));
      item.label.style.left = travel + 'px'; item.label.style.transform = 'rotate(' + (-angle) + 'rad)';
      item.label.style.opacity = phase.inner ? '0.55' : '0.9';
      return true;
    }
    function animate(now) {
      frame = requestAnimationFrame(animate);
      if (!root.classList.contains('is-active') || document.hidden) {
        active.forEach(remove); active = []; return;
      }
      active = active.filter(function (item) { return draw(item, now); });
    }
    function send(target, label, inbound, onComplete, nodes) {
      if (!target || (!nodes && (target.hidden || target.closest('.nn-window')?.hidden || !target.getClientRects().length))) { if (onComplete) onComplete(); return; }
      if (reduced) { flash(target); flash(target.closest('.nn-window')); if (onComplete) onComplete(); return; }
      var element = document.createElement('div'), head = document.createElement('i'), text = document.createElement('span');
      element.className = 'nn-beam nn-relay'; text.textContent = label; element.append(head, text); layer.appendChild(element);
      if (active.length >= 10) remove(active.shift());
      active.push({ target: target, element: element, head: head, label: text, inbound: !!inbound, started: performance.now(), port: null, nodes: nodes, onComplete: onComplete });
    }
    frame = requestAnimationFrame(animate);
    return { send: send, between: function (source, destination, label, target, done) { send(target, label, false, done, { source: source, target: destination }); }, flash: flash, dispose: function () { flashes.forEach(function (timer, target) { window.clearTimeout(timer); target.classList.remove('is-receiving'); }); flashes.clear(); cancelAnimationFrame(frame); chart.removeEventListener('chart-neural-geometry', receive); active.forEach(remove); } };
  }
  window.HangyuNeuralRouting = { mount: mount, gateway: gateway, segment: segment };
})();

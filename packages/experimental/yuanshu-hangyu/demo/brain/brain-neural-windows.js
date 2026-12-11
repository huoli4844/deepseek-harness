/** 星云浮窗管理；负责显隐、拖动、堆叠和边界，不读取业务数据或重建对话内容。 */
(function () {
  'use strict';
  function layout(width, height) {
    var gap = 12, top = 62, bottom = Math.max(210, Math.min(250, height * 0.31));
    var left = Math.max(220, Math.min(270, width * 0.22)), right = Math.max(250, Math.min(310, width * 0.25));
    var available = height - top - bottom - gap * 2, tasks = available * 0.6;
    var monitorWidth = left;
    return {
      tasks: { x: gap, y: top, w: left, h: tasks },
      inbox: { x: gap, y: top + tasks + gap, w: left, h: available - tasks - gap },
      agents: { x: width - right - gap, y: top, w: right, h: available },
      systems: { x: width - right - gap, y: height - bottom - gap, w: right, h: bottom },
      monitor: { x: gap, y: height - bottom - gap, w: monitorWidth, h: bottom },
      people: { x: monitorWidth + gap * 2, y: height - bottom - gap, w: right, h: bottom },
      node: { x: width * 0.42, y: top + 30, w: 290, h: 250 },
    };
  }
  function icon(id) {
    return '<svg class="nn-control-icon" width="14" height="14" aria-hidden="true"><use href="assets/dispatch-controls.svg#' + id + '"></use></svg>';
  }

  function clamp(rect, width, height) {
    return { x: Math.max(0, Math.min(width - rect.w, rect.x)), y: Math.max(45, Math.min(height - Math.min(rect.h, height - 50), rect.y)),
      w: Math.min(rect.w, width), h: Math.min(rect.h, height - 50) };
  }
  function mount(root) {
    var windows = [], z = 60, drag = null, disposed = false;
    var manager = document.createElement('div'); manager.className = 'nn-window-manager';
    manager.innerHTML = '<div class="nn-window-options" data-nn-window-options aria-label="浮窗显示控制"></div><button type="button" data-nn-reset-windows title="恢复默认布局">' + icon('reset') + '<span>恢复布局</span></button>';
    root.appendChild(manager);
    var fullscreen = document.createElement('button'); fullscreen.type = 'button'; fullscreen.dataset.nnFullscreen = ''; fullscreen.textContent = '全屏'; fullscreen.title = '切换全屏'; fullscreen.setAttribute('aria-label', '切换全屏'); manager.appendChild(fullscreen);
    var candidates = Array.from(root.querySelectorAll('.nn-card'));
    candidates.push(root.querySelector('[data-nn-node-peek]'));
    candidates.forEach(function (element) {
      if (!element) return;
      var id = element.dataset.nnZone || 'node', title = element.querySelector('h2')?.textContent || '节点详情';
      root.appendChild(element); element.classList.add('nn-window'); element.dataset.nnWindow = id;
      var header = element.querySelector('header'); header.classList.add('nn-window-handle'); header.tabIndex = 0;
      header.setAttribute('aria-label', '拖动' + title + '浮窗');
      if (id !== 'node') {
        var close = document.createElement('button'); close.type = 'button'; close.className = 'nn-window-close';
        close.dataset.nnHideWindow = id; close.textContent = '×'; close.title = '隐藏' + title;
        close.setAttribute('aria-label', '隐藏' + title); header.appendChild(close);
      }
      var row = document.createElement('button'); row.type = 'button';
      row.dataset.nnWindowToggle = id; row.setAttribute('aria-pressed', 'false'); row.innerHTML = icon(id) + '<span>' + title + '</span><b data-nn-toggle-state>OFF</b>'; row.title = '显示或隐藏' + title;
      manager.querySelector('[data-nn-window-options]').appendChild(row);
      windows.push({ id: id, element: element, toggle: row, rect: null });
    });
    root.classList.add('nn-floating-space');
    function apply(item, rect) {
      item.rect = clamp(rect, root.clientWidth, root.clientHeight);
      Object.assign(item.element.style, { left: item.rect.x + 'px', top: item.rect.y + 'px',
        width: item.rect.w + 'px', height: item.rect.h + 'px' });
    }
    function sync() { windows.forEach(function (item) {
      var visible = item.id === 'node' ? root.dataset.nnDetailsEnabled === 'true' : !item.element.hidden;
      item.toggle.setAttribute('aria-pressed', String(visible));
      if (item.id === 'agents') root.dataset.nnAgentsVisible = String(!item.element.hidden);
      item.toggle.querySelector('[data-nn-toggle-state]').textContent = visible ? 'ON' : 'OFF';
    }); }
    function reset() {
      root.dataset.nnDetailsEnabled = 'false';
      var defaults = layout(root.clientWidth, root.clientHeight);
      // 默认只保留任务监控与消息中心，其余浮窗按需开启，避免首屏遮挡星云。
      windows.forEach(function (item) { apply(item, defaults[item.id]); item.element.hidden = item.id !== 'tasks' && item.id !== 'inbox'; });
      root.dispatchEvent(new CustomEvent('hangyu-reset-agent-cards'));
      sync(); window.dispatchEvent(new CustomEvent('hangyu-neural-render'));
    }
    function show(item, visible) {
      if (item.id === 'node') {
        root.dataset.nnDetailsEnabled = String(visible);
        root.querySelectorAll('.nn-pinned-detail').forEach(function (element) { element.hidden = !visible; });
      }
      item.element.hidden = !visible; sync();
      if (visible) { item.element.style.zIndex = String(++z); window.dispatchEvent(new CustomEvent('hangyu-neural-render')); }
    }
    root.addEventListener('click', function (event) {
      if (disposed) return;
      var button = event.target.closest('button'); if (!button) return;
      var item = windows.find(function (entry) { return entry.id === button.dataset.nnWindowToggle; });
      if (item) show(item, item.id === 'node' ? root.dataset.nnDetailsEnabled !== 'true' : item.element.hidden);
      if (button.hasAttribute('data-nn-hide-window')) show(windows.find(function (item) { return item.id === button.dataset.nnHideWindow; }), false);
      if (button.hasAttribute('data-nn-fullscreen')) document.getElementById('brain-max-btn')?.click();
      if (button.hasAttribute('data-nn-reset-windows') || button.hasAttribute('data-nn-reset')) reset();
    });
    root.addEventListener('pointerdown', function (event) {
      if (disposed || event.button !== 0) return;
      var element = event.target.closest('.nn-window'); if (!element) return;
      element.style.zIndex = String(++z);
      var header = event.target.closest('.nn-window-handle'); if (!header || event.target.closest('button,input')) return;
      var item = windows.find(function (entry) { return entry.element === element; });
      if (!item) return;
      drag = { item: item, x: event.clientX - item.rect.x, y: event.clientY - item.rect.y, pointer: event.pointerId };
      header.setPointerCapture(event.pointerId); event.preventDefault();
    });
    root.addEventListener('pointermove', function (event) {
      if (drag && drag.pointer === event.pointerId) apply(drag.item, Object.assign({}, drag.item.rect, { x: event.clientX - drag.x, y: event.clientY - drag.y }));
    });
    root.addEventListener('pointerup', function () { drag = null; });
    root.addEventListener('pointercancel', function () { drag = null; });
    root.addEventListener('keydown', function (event) {
      var header = event.target.closest('.nn-window-handle'); if (!header || event.target.closest('button') || !event.key.startsWith('Arrow')) return;
      var item = windows.find(function (entry) { return entry.element === header.parentElement; });
      event.preventDefault(); apply(item, Object.assign({}, item.rect, { x: item.rect.x + (event.key === 'ArrowRight' ? 12 : event.key === 'ArrowLeft' ? -12 : 0),
        y: item.rect.y + (event.key === 'ArrowDown' ? 12 : event.key === 'ArrowUp' ? -12 : 0) }));
    });
    var observer = new MutationObserver(sync);
    windows.forEach(function (item) { observer.observe(item.element, { attributes: true, attributeFilter: ['hidden'] }); });
    function placeNode(point) {
      var item = windows.find(function (entry) { return entry.id === 'node'; });
      if (!item || !point) return;
      var width = item.rect.w || 290, height = item.rect.h || 250;
      var right = point.x + 22, left = point.x - width - 22;
      var x = right + width <= root.clientWidth - 8 ? right : left;
      var y = point.y - height / 2;
      item.element.hidden = false; sync(); apply(item, { x: x, y: y, w: width, h: height });
      item.element.style.zIndex = String(++z);
      window.dispatchEvent(new CustomEvent('hangyu-neural-render'));
    }
    function resize() { windows.forEach(function (item) { apply(item, item.rect); }); }
    window.addEventListener('resize', resize); reset();
    return { placeNode: placeNode, dispose: function () { disposed = true; observer.disconnect(); window.removeEventListener('resize', resize); } };
  }
  window.HangyuNeuralWindows = { mount: mount, layout: layout, clamp: clamp };
})();

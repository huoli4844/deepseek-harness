/** 元枢智慧脑多视角交互；只切换演示视图，不读取接口或持久化数据。 */
(function () {
  "use strict";

  var body = document.body;
  var sensor = document.getElementById("brain-nav-sensor");
  var nav = document.getElementById("brain-orbit-nav");
  var navButtons = Array.prototype.slice.call(document.querySelectorAll("button[data-brain-view]"));
  var panels = Array.prototype.slice.call(document.querySelectorAll("[data-brain-panel]"));
  var hideTimer = null;
  var suppressOpenUntil = 0;

  // 插件内使用真实工作区会话；独立原型预览仍保留原按钮行为。
  document.addEventListener("click", function (event) {
    if (window.parent === window || !event.target.closest || !event.target.closest("#ai-btn")) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    window.parent.postMessage({type:"yuanshu-hangyu-open-chat"}, window.location.origin);
  }, true);

  /** 展开顶部弧形导航。 */
  function openMenu() {
    if (Date.now() < suppressOpenUntil) return;
    if (hideTimer) window.clearTimeout(hideTimer);
    body.classList.remove("brain-menu-dismissed");
    body.classList.add("brain-menu-open");
  }

  /** 收起顶部弧形导航。 */
  function closeMenu(delay) {
    if (hideTimer) window.clearTimeout(hideTimer);
    hideTimer = window.setTimeout(function () {
      body.classList.remove("brain-menu-open");
      body.classList.add("brain-menu-dismissed");
    }, delay);
  }

  /** 将左侧业务入口映射到智慧脑内容视角。 */
  function businessView(domain) {
    if (domain === 'delivery') return 'overview';
    if (domain === 'safety') return 'safety';
    if (['capacity', 'quality', 'equipment', 'energy'].includes(domain)) return 'factory';
    return 'factory';
  }

  // 首次进入保证菜单可见；切换视角后由 closeMenu 收起，后续仍由顶部感应区唤出。
  body.classList.remove("brain-menu-dismissed");

  // 沙箱 iframe 的顶部事件由插件外壳转发，避免宿主窗口 chrome 吞掉感应区。
  window.addEventListener("message", function (event) {
    if (event.source !== window.parent || !event.data || event.data.type !== "yuanshu-brain-menu") return;
    if (event.data.open) openMenu();
  });

  /** 切换智慧脑视角，并保持默认智能调度画布不被重建。 */
  function switchView(view) {
    if (view === "safety") {
      body.classList.add("brain-alt-view");
      body.setAttribute("data-brain-view", view);
      panels.forEach(function (panel) {
        panel.classList.toggle("is-active", panel.getAttribute("data-brain-panel") === view);
      });
      window.dispatchEvent(new CustomEvent("brain-view-change", { detail: { view: view } }));
      suppressOpenUntil = Date.now() + 620;
      closeMenu(120);
      return;
    }
    if(window.HangyuOperatingUI){
      window.HangyuOperatingUI.navigate(view);
      window.dispatchEvent(new CustomEvent("brain-view-change", { detail: { view: view } }));
      suppressOpenUntil=Date.now()+620;
      closeMenu(120);
      return;
    }
    var isDispatch = view === "dispatch";
    body.classList.toggle("brain-alt-view", !isDispatch);
    body.setAttribute("data-brain-view", view);
    navButtons.forEach(function (button) {
      var active = button.getAttribute("data-brain-view") === view;
      button.classList.toggle("is-active", active);
      if (active) button.setAttribute("aria-current", "page");
      else button.removeAttribute("aria-current");
    });
    panels.forEach(function (panel) {
      panel.classList.toggle("is-active", panel.getAttribute("data-brain-panel") === view);
    });
    var aiChat = document.getElementById("ai-chat");
    if (!isDispatch && aiChat) aiChat.classList.remove("open");
    window.dispatchEvent(new CustomEvent("brain-view-change", { detail: { view: view } }));
    suppressOpenUntil = Date.now() + 620;
    closeMenu(120);
  }

  if (sensor && nav) {
    sensor.addEventListener("pointerenter", openMenu);
    nav.addEventListener("pointerenter", openMenu);
    nav.addEventListener("pointerleave", function () { closeMenu(260); });
    nav.addEventListener("focusin", openMenu);
    nav.addEventListener("focusout", function () { closeMenu(180); });
  }

  navButtons.forEach(function (button) {
    var label=button.textContent.trim().replace(/^[枢造器智众析图]\s*/, "");
    button.innerHTML='<img class="op-nav-scene" src="assets/nav-'+button.getAttribute('data-brain-view')+'.svg" alt="" aria-hidden="true"><span class="op-nav-title">'+label+'</span>';
    button.addEventListener("click", function () {
      button.blur();
      switchView(button.getAttribute("data-brain-view") || "dispatch");
    });
  });

  document.addEventListener("keydown", function (event) {
    if (event.key === "Escape") closeMenu(0);
  });

  var factoryNodes = Array.prototype.slice.call(document.querySelectorAll("[data-factory]"));
  var pinnedFactory = null;

  /** 地图悬停预览基地，点击后固定详情，再次点击解除固定。 */
  function showFactory(key, pin) {
    if (!window.HangyuBrainFactory) return;
    if (pin) pinnedFactory = pinnedFactory === key ? null : key;
    if (!pin && pinnedFactory) return;
    window.HangyuBrainFactory.select(key);
    var hint = document.querySelector(".demo-map-caption small");
    if (hint) hint.textContent = pinnedFactory ? "基地已锁定 · 再次点击地图点位解锁" : "悬停查看 · 点击锁定基地";
  }

  factoryNodes.forEach(function (node) {
    var key = node.getAttribute("data-factory");
    node.addEventListener("pointerenter", function () { showFactory(key, false); });
    node.addEventListener("focus", function () { showFactory(key, false); });
    node.addEventListener("click", function () { showFactory(key, true); });
  });

  var factoryClock = document.getElementById("factory-clock");
  var clockFormat = new Intl.DateTimeFormat("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
  });

  /** 用北京时间刷新空间实态时间戳。 */
  function updateClock() {
    if (factoryClock) factoryClock.textContent = clockFormat.format(new Date());
  }

  updateClock();
  window.setInterval(updateClock, 1000);
  if (factoryNodes[0]) showFactory("hefei", false);
  // 仅接受宿主导航到三个固定视图，不执行任意地址或脚本。
  window.addEventListener('message', function(event) {
    if (event.source !== window.parent || event.origin !== window.location.origin) return;
    var data = event.data;
    if (!data || data.type !== 'yuanshu-operations-page') return;
    if (data.target !== 'analysis' && data.target !== 'overview' && data.target !== 'risk') return;
    switchView(data.target === 'analysis' ? 'analysis' : 'overview');
    if (data.target !== 'analysis') {
      var tab = document.querySelector('[data-exec-mode="' + (data.target === 'risk' ? 'risk' : 'business') + '"]');
      if (tab) tab.click();
    }
  });
  var business = new URLSearchParams(window.location.search).get('business');
  var initialView = window.location.hash.slice(1);
  if (['delivery', 'capacity', 'quality', 'equipment', 'energy', 'safety'].includes(business)) {
    body.dataset.brainBusiness = business;
    initialView = businessView(business);
  }
  if (initialView === 'agents') initialView = 'dispatch';
  if (initialView === 'safety' || navButtons.some(function (button) { return button.getAttribute("data-brain-view") === initialView; })) switchView(initialView);

  /* ===== 右上角全屏按钮 =====
     全屏交给插件外壳执行：外层容器整块进入全屏，右侧智能问答与边缘感应条仍在同一棵子树里，
     移入右边缘照样能唤出问答；独立预览（没有父窗口）时退化为本页全屏。 */
  var maxButton = document.getElementById("brain-max-btn");
  var embedded = window.parent !== window;
  var fullOn = false;
  var pendingTimer = null;

  function paintFull(on) {
    if (!maxButton) return;
    maxButton.classList.toggle("is-full", on);
    maxButton.setAttribute("aria-pressed", on ? "true" : "false");
    maxButton.setAttribute("aria-label", on ? "退出全屏" : "进入全屏");
    maxButton.title = on ? "退出全屏（Esc）" : "全屏";
  }

  function applyFullState(on) {
    fullOn = Boolean(on);
    if (pendingTimer) { window.clearTimeout(pendingTimer); pendingTimer = null; }
    paintFull(fullOn);
  }

  function localFullscreenElement() {
    return document.fullscreenElement || document.webkitFullscreenElement || null;
  }

  /** 由外壳切换：只发请求，等外壳回传真实状态，避免按钮与页面状态各说各话。 */
  function requestHostFullscreen(on) {
    paintFull(on);
    try {
      window.parent.postMessage({ type: "yuanshu-hangyu-fullscreen", on: on }, window.location.origin);
    } catch (error) {
      denyFullscreen();
      return;
    }
    if (pendingTimer) window.clearTimeout(pendingTimer);
    pendingTimer = window.setTimeout(function () {
      pendingTimer = null;
      if (fullOn !== on) denyFullscreen();
    }, 900);
  }

  /** 独立预览：本页全屏。 */
  function localFullscreen() {
    if (localFullscreenElement()) {
      var exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (exit) {
        var closing = exit.call(document);
        if (closing && typeof closing.catch === "function") closing.catch(function () { paintFull(false); });
      }
      return;
    }
    var enter = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
    if (!enter) { denyFullscreen(); return; }
    var opening = enter.call(document.documentElement);
    if (opening && typeof opening.catch === "function") opening.catch(function () { denyFullscreen(); });
  }

  /** 外壳没有响应全屏请求时给出可见提示，避免点击后毫无反馈。 */
  function denyFullscreen() {
    paintFull(fullOn);
    if (!maxButton) return;
    maxButton.classList.add("is-denied");
    maxButton.title = "当前容器未授权全屏，请刷新页面后重试";
    window.setTimeout(function () {
      if (maxButton) maxButton.classList.remove("is-denied");
      paintFull(fullOn);
    }, 2400);
  }

  if (maxButton) {
    maxButton.addEventListener("click", function (event) {
      event.preventDefault();
      event.stopPropagation();
      if (embedded) requestHostFullscreen(!fullOn);
      else localFullscreen();
    });
    window.addEventListener("message", function (event) {
      if (event.source !== window.parent || !event.data) return;
      if (event.data.type === "yuanshu-hangyu-fullscreen-state") applyFullState(event.data.on === true);
    });
    document.addEventListener("fullscreenchange", function () {
      if (!embedded) paintFull(Boolean(localFullscreenElement()));
    });
    document.addEventListener("webkitfullscreenchange", function () {
      if (!embedded) paintFull(Boolean(localFullscreenElement()));
    });
    paintFull(false);
    if (embedded) {
      try {
        window.parent.postMessage({ type: "yuanshu-hangyu-fullscreen-query" }, window.location.origin);
      } catch (error) { /* 父窗口不可达时保持普通状态。 */ }
    }
  }
})();

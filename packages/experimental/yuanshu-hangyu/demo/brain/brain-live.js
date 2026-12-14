/** 前端仿真时钟：只推进订单与工单进度，供项目甘特和工厂风控中心局部刷新；不写入后台。 */
(function () {
  "use strict";
  var data = window.HangyuOperating || {}, tick = 0, paused = false;
  function evolve() {
    tick++;
    (data.orders || []).forEach(function (order) {
      order.progress = Math.min(98, Number(order.progress || 0) + (order.status === "正常" ? 2 : 1));
    });
    (data.workOrders || []).forEach(function (work) {
      work.progress = Math.min(99, Number(work.progress || 0) + (work.status === "正常" ? 2 : 1));
    });
    window.dispatchEvent(new CustomEvent("hangyu-live-tick", { detail: { tick: tick } }));
  }
  setInterval(function () {
    if (!paused && !document.hidden) evolve();
  }, 7000);
  window.HangyuLive = {
    get tick() { return tick; },
    get paused() { return paused; },
    toggle: function () { paused = !paused; return paused; },
    step: evolve
  };
})();

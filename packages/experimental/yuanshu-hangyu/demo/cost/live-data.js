/* 航宇成本原型数据适配：只覆盖数据库已持久化的事实，原七页布局及交互仍由 cost-app 负责。 */
(function () {
  "use strict";

  var C = window.COST;
  var cover = document.getElementById("hangyu-live-cover");
  var message = document.getElementById("hangyu-live-message");
  var loaded = false;
  var expectedOrigin;
  try { expectedOrigin = new URL(document.referrer || window.location.href).origin; }
  catch (_) { expectedOrigin = ""; }

  function fail(reason) {
    if (loaded) return;
    message.textContent = reason;
    cover.hidden = false;
  }

  function object(value) { return value && typeof value === "object" && !Array.isArray(value); }
  function number(value) { return typeof value === "number" && Number.isFinite(value); }
  function label(value) { return typeof value === "string" && value.length > 0 && !/[<>&"']/u.test(value); }

  function valid(data) {
    if (!object(data) || data.dataset_code !== "hangyu-cost-prototype" || !Number.isInteger(data.dataset_version)) return false;
    if (!Array.isArray(data.orders) || !data.orders.length || !object(data.plants) || !object(data.customers) ||
      !object(data.products) || !object(data.steps) || !object(data.global) || !object(data.regional) ||
      !object(data.plant_specific)) return false;
    if (!["XC", "HF"].every(function (code) {
      return object(data.plants[code]) && number(data.plants[code].annualCap) && number(data.plants[code].workdays);
    })) return false;
    if (!Object.keys(data.products).length || !Object.keys(data.customers).length) return false;
    return data.orders.every(function (order) {
      return object(order) && label(order.id) && label(order.customerId) && label(order.productId) &&
        object(data.customers[order.customerId]) && object(data.products[order.productId]) &&
        object(data.plants[order.plantId]) && number(order.qty) && order.qty > 0 && number(order.dueDays) &&
        ["running", "done", "quoted"].indexOf(order.status) >= 0 &&
        (order.unitPrice === undefined || number(order.unitPrice));
    }) && Object.keys(data.products).every(function (code) {
      var product = data.products[code];
      return object(product) && label(product.name) && label(product.mat) &&
        number(product.net) && number(product.capFactor) && number(product.listPrice) &&
        Array.isArray(data.steps[code]) && data.steps[code].length > 0;
    }) && Object.keys(data.customers).every(function (code) {
      var customer = data.customers[code];
      return object(customer) && label(customer.name) && object(customer.dist) &&
        ["XC", "HF"].every(function (plant) { return number(customer.dist[plant]); });
    });
  }

  function numericInto(target, source) {
    Object.keys(source).forEach(function (key) {
      if (number(source[key]) && Object.prototype.hasOwnProperty.call(target, key)) target[key] = source[key];
    });
  }

  function apply(data) {
    if (!valid(data)) throw new Error("成本数据结构不完整，无法安全加载原页面。");
    Object.keys(data.plants).forEach(function (code) {
      if (!C.PLANTS[code]) return;
      C.PLANTS[code].annualCap = data.plants[code].annualCap;
      C.PLANTS[code].workdays = data.plants[code].workdays;
      if (label(data.plants[code].name)) C.PLANTS[code].short = data.plants[code].name;
    });
    Object.keys(data.customers).forEach(function (code) {
      C.CUSTOMERS[code] = Object.assign({}, C.CUSTOMERS[code] || {}, data.customers[code],
        { city: "—", mode: "—" });
    });
    Object.keys(data.products).forEach(function (code) {
      var product = data.products[code];
      var related = data.orders.filter(function (order) { return order.productId === code; })
        .map(function (order) { return order.customerId; });
      C.PRODUCTS[code] = Object.assign({}, C.PRODUCTS[code] || {}, product,
        { customerHint: Array.from(new Set(related)) });
      C.STEPS[code] = data.steps[code].map(function (step) { return Object.assign({}, step); });
    });
    numericInto(C.GLOBAL, data.global);
    Object.keys(data.regional).forEach(function (code) {
      if (C.REGIONAL[code]) numericInto(C.REGIONAL[code], data.regional[code]);
    });
    Object.keys(data.plant_specific).forEach(function (code) {
      if (C.PLANT_SPECIFIC[code]) numericInto(C.PLANT_SPECIFIC[code], data.plant_specific[code]);
    });
    C.ORDERS.splice(0, C.ORDERS.length);
    data.orders.forEach(function (order) { C.ORDERS.push(Object.assign({}, order)); });
    if (label(data.snapshot_date)) C.REGION.snapshot = data.snapshot_date;
    window.HANGYU_COST_APP.refreshFromData();
    document.querySelectorAll(".side-foot").forEach(function (foot) {
      var rows = foot.querySelectorAll(".fm-row");
      if (rows[0]) rows[0].textContent = "已连接航宇演示库 v" + data.dataset_version;
      if (rows[1]) rows[1].textContent = "成本为模拟测算 · 实绩待接入";
    });
    var varianceNote = document.querySelector("#r5 .cx-note");
    if (varianceNote) varianceNote.textContent = "口径：标准成本按数据库中的订单、产品、工步和成本参数测算。数据库暂无交付后的实际成本记录，偏差归因与结论待实绩接入后计算。";
    loaded = true;
    cover.hidden = true;
  }

  window.addEventListener("message", function (event) {
    if (event.source !== window.parent || !expectedOrigin || event.origin !== expectedOrigin || !object(event.data)) return;
    if (event.data.type === "hangyu-cost-error") {
      fail(label(event.data.message) ? event.data.message : "航宇演示数据库暂不可用。");
      return;
    }
    if (event.data.type !== "hangyu-cost-snapshot") return;
    try { apply(event.data.payload); }
    catch (error) { fail(error instanceof Error ? error.message : "成本数据加载失败。"); }
  });
  window.setTimeout(function () { fail("航宇演示数据加载超时，请返回后重试。"); }, 12000);
})();

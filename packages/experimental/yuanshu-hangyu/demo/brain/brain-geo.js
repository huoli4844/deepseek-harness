/** 航宇智造版图交互：能力物件、经营标签、悬停详情与点击选中；只读演示。 */
(function () {
  'use strict';

  var panel = document.querySelector('[data-brain-panel="geo"]');
  if (!panel) return;
  var inspector = panel.querySelector('.geo-inspector');
  if (!inspector) return;
  var cities = Array.prototype.slice.call(panel.querySelectorAll('[data-geo-city]'));
  var overview = inspector.innerHTML;
  var NS = 'http://www.w3.org/2000/svg';
  var cityLayer = panel.querySelector('.geo-cities');
  var tagLayer = el('g', { class: 'geo-tags' });
  if (cityLayer) cityLayer.appendChild(tagLayer);

  var SITES = {
    beijing: { product: '总部协同', tag: '北京 · 协同 86', metrics: ['覆盖基地 13 个', '协同订单 86 单', '本月产值 12.4 亿'], tagAt: [-52, -26] },
    shenyang: { product: '航空结构件', tag: '沈阳 · 产能 86%', metrics: ['结构件产能 86%', '一次合格率 98.5%', '在制订单 24 单'], tagAt: [52, 8] },
    tianjin: { product: '汽车零部件', tag: '天津 · 日产 3.2 万', metrics: ['日产能 3.2 万件', '准时交付 96%', '在制工单 38 单'], tagAt: [62, 16] },
    xingtai: { product: '装备制造', tag: '邢台 · 稼动 78%', metrics: ['设备 42 台', '稼动率 78%', '交付达成 94%'], tagAt: [-50, 15] },
    xian: { product: '航空复材', tag: '西安 · 复材 1280', metrics: ['复材零件 1,280 件', '良品率 99.1%', '复材产线 6 条'], tagAt: [-63, 12] },
    chengdu: { product: '航空钣金', tag: '成都 · 良品 99.2%', metrics: ['钣金零件 2,460 件', '良品率 99.2%', '钣金产线 8 条'], tagAt: [-56, -10] },
    hefei: { product: '汽车零部件', tag: '合肥 · 日产 4.6 万', metrics: ['日产能 4.6 万件', '自动化率 92%', '在制工单 52 单'], tagAt: [-24, -28] },
    luan: { product: '5G 工业母机', tag: '六安 · OEE 82%', metrics: ['联网设备 96%', 'OEE 82%', '母机订单 18 台'], tagAt: [-54, 19] },
    shanghai: { product: '航空零部件', tag: '上海 · 交付 97.6%', metrics: ['交付达成 97.6%', '航空件 3,180 件', '客户 12 家'], tagAt: [60, 4] },
    changsha: { product: '研发中心', tag: '长沙 · 项目 18', metrics: ['在研项目 18 个', '专利 64 件', '研发人员 220 人'], tagAt: [-62, 10] },
    xiangtan: { product: '模具压铸', tag: '湘潭 · 模具 320', metrics: ['模具 320 套', '压铸良品 98.4%', '交付周期 12 天'], tagAt: [58, 18] },
    nanchang: { product: '汽车零部件', tag: '南昌 · 日产 2.8 万', metrics: ['日产能 2.8 万件', '准时交付 95%', '在制工单 26 单'], tagAt: [64, 4] },
    guangzhou: { product: '低空经济', tag: '广州 · 无人机 1200', metrics: ['无人机 1,200 架', '试飞架次 860', '低空航线 6 条'], tagAt: [0, 25] }
  };

  function el(name, attrs) {
    var node = document.createElementNS(NS, name);
    Object.keys(attrs).forEach(function (key) { node.setAttribute(key, attrs[key]); });
    return node;
  }

  function label(node, x, y, text, cls) {
    var item = el('text', { x: x, y: y, 'text-anchor': 'middle', class: cls });
    item.textContent = text;
    node.appendChild(item);
  }

  /** 标签放到独立图层，保证永远绘制在所有三维物件之上。 */
  function decorate(city) {
    var site = SITES[city.getAttribute('data-geo-city')];
    if (!site || !tagLayer) return;
    var match = /translate\(([-\d.]+) ([-\d.]+)\)/.exec(city.getAttribute('transform') || '');
    if (!match) return;
    var x = Number(match[1]) + site.tagAt[0];
    var y = Number(match[2]) + site.tagAt[1];
    var tag = el('g', { class: 'geo-tag', transform: 'translate(' + x + ' ' + y + ')' });
    tag.appendChild(el('rect', { x: -60, y: -10, width: 120, height: 20, rx: 4 }));
    label(tag, 0, 4, site.tag, 'geo-tag-text');
    tagLayer.appendChild(tag);
  }

  function esc(value) {
    return String(value === undefined || value === null ? '' : value)
      .replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; });
  }

  function reset() {
    panel.classList.remove('is-inspecting');
    cities.forEach(function (city) {
      city.classList.remove('is-selected', 'is-dim');
      city.setAttribute('aria-pressed', 'false');
    });
    inspector.innerHTML = overview;
    inspector.classList.remove('is-city');
  }

  function select(city) {
    if (city.classList.contains('is-selected')) { reset(); return; }
    panel.classList.add('is-inspecting');
    var id = city.getAttribute('data-geo-city');
    var name = city.getAttribute('data-geo-name');
    var role = city.getAttribute('data-geo-role');
    var region = city.getAttribute('data-geo-region');
    var site = SITES[id] || {};
    cities.forEach(function (item) {
      var active = item === city;
      item.classList.toggle('is-selected', active);
      item.classList.toggle('is-dim', !active);
      item.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    inspector.innerHTML = '<div class="inspector-beacon"></div>'
      + '<div class="inspector-heading"><span>能力基地 · 实时</span><b>' + esc(name) + '</b></div>'
      + '<dl>'
      + '<div><dt>基地类型</dt><dd>' + esc(role) + '<em>版图点位</em></dd></div>'
      + '<div><dt>所属区域</dt><dd>' + esc(region) + '</dd></div>'
      + '<div><dt>产品方向</dt><dd>' + esc(site.product || role) + '</dd></div>'
      + '<div><dt>经营数据</dt><dd>3 项实时指标<em>演示数据</em></dd></div>'
      + '</dl>'
      + '<button type="button" class="geo-back" data-geo-reset>← 返回实时经营</button>';
    inspector.classList.add('is-city');
  }

  var tip = document.createElement('div');
  tip.className = 'geo-tip';
  tip.setAttribute('role', 'tooltip');
  panel.appendChild(tip);

  /** 悬停信息跟随鼠标，自动翻转到另一侧，避免挡住光标。 */
  function showTip(city, clientX, clientY) {
    var site = SITES[city.getAttribute('data-geo-city')] || {};
    tip.innerHTML = '<b>' + esc(city.getAttribute('data-geo-name')) + ' · ' + esc(site.product || '') + '</b>'
      + (site.metrics || []).map(function (metric) {
        var at = metric.indexOf(' ');
        return '<span><i>' + esc(at > 0 ? metric.slice(0, at) : '指标') + '</i><em>' + esc(at > 0 ? metric.slice(at + 1) : metric) + '</em></span>';
      }).join('');
    tip.classList.add('is-on');
    var rect = panel.getBoundingClientRect();
    var width = tip.offsetWidth || 196;
    var height = tip.offsetHeight || 108;
    var x = clientX - rect.left + 18;
    var y = clientY - rect.top + 18;
    if (x + width > rect.width - 12) x = clientX - rect.left - width - 18;
    if (y + height > rect.height - 12) y = clientY - rect.top - height - 18;
    tip.style.left = Math.max(12, x) + 'px';
    tip.style.top = Math.max(12, y) + 'px';
  }

  function hideTip() { tip.classList.remove('is-on'); }

  cities.forEach(function (city) {
    decorate(city);
    city.addEventListener('mouseenter', function (event) { showTip(city, event.clientX, event.clientY); });
    city.addEventListener('mousemove', function (event) { showTip(city, event.clientX, event.clientY); });
    city.addEventListener('mouseleave', hideTip);
    city.addEventListener('focus', function () {
      var box = city.getBoundingClientRect();
      showTip(city, box.right, box.top);
    });
    city.addEventListener('blur', hideTip);
  });

  var provinceLayer = panel.querySelector('.geo-provinces');
  if (provinceLayer && window.HANGYU_GEO_PROVINCES) {
    window.HANGYU_GEO_PROVINCES.forEach(function (province) {
      var path = el('path', { d: province.d, 'data-geo-province': province.name });
      provinceLayer.appendChild(path);
    });
  }

  var live = { orders: 86, contract: 12.4, delivery: 97.6, transit: 128, risk: 2 };
  var livePrev = Object.assign({}, live);
  var LIVE_EVENTS = [
    { tone: 'ok', title: '新签合同', desc: '上海 · 航空零部件 +2 单' },
    { tone: 'ok', title: '履约交付', desc: '沈阳 · 结构件 6 单已签收' },
    { tone: 'warn', title: '交期风险', desc: '合肥 · 2 单预计延迟 4 小时' },
    { tone: 'risk', title: '物料风险', desc: '六安 · 芯片库存低于安全线' },
    { tone: 'ok', title: '新签订单', desc: '南昌 · 汽车零部件 +3 单' },
    { tone: 'warn', title: '质量复核', desc: '西安 · 复材批次待复检' },
    { tone: 'ok', title: '履约交付', desc: '广州 · 无人机 12 架完成试飞' },
    { tone: 'risk', title: '产能风险', desc: '天津 · 压铸产线负载 96%' }
  ];
  var liveIndex = 0;

  function setLive(key, value, delta) {
    var node = panel.querySelector('[data-live="' + key + '"]');
    if (!node) return;
    node.textContent = value;
    node.classList.remove('is-tick');
    void node.offsetWidth;
    node.classList.add('is-tick');
    var deltaNode = panel.querySelector('[data-live-delta="' + key + '"]');
    if (!deltaNode) return;
    deltaNode.textContent = (delta >= 0 ? '+' : '') + delta;
    deltaNode.classList.toggle('is-down', delta < 0);
  }

  function pushLiveEvent(event) {
    var feed = panel.querySelector('[data-live-feed]');
    if (!feed) return;
    var item = document.createElement('li');
    item.className = 'is-' + event.tone + ' is-new';
    var dot = document.createElement('i');
    var body = document.createElement('div');
    var title = document.createElement('b');
    title.textContent = event.title;
    var desc = document.createElement('small');
    desc.textContent = event.desc;
    body.appendChild(title);
    body.appendChild(desc);
    var time = document.createElement('time');
    time.textContent = '刚刚';
    item.appendChild(dot);
    item.appendChild(body);
    item.appendChild(time);
    feed.insertBefore(item, feed.firstChild);
    while (feed.children.length > 4) feed.removeChild(feed.lastElementChild);
    Array.prototype.forEach.call(feed.children, function (row, index) {
      var time = row.querySelector('time');
      if (time) time.textContent = index === 0 ? '刚刚' : (index * 3) + ' 秒前';
    });
    if (event.tone === 'risk') live.risk = Math.min(4, live.risk + 1);
    else if (event.tone === 'ok' && Math.random() < 0.4) live.risk = Math.max(1, live.risk - 1);
    var riskLabel = panel.querySelector('[data-live="risk"]');
    if (riskLabel) riskLabel.textContent = live.risk + ' 项风险';
  }

  function flashTags() {
    if (!tagLayer) return;
    for (var i = 0; i < 2; i += 1) {
      var tags = tagLayer.children;
      if (!tags.length) return;
      var tag = tags[Math.floor(Math.random() * tags.length)];
      tag.classList.add('is-live');
      (function (node) {
        setTimeout(function () { node.classList.remove('is-live'); }, 1200);
      })(tag);
    }
  }

  function tickLive() {
    var orderDelta = 1 + Math.floor(Math.random() * 3);
    var contractDelta = Math.round((0.1 + Math.random() * 0.2) * 10) / 10;
    live.orders += orderDelta;
    live.contract = Math.round((live.contract + contractDelta) * 10) / 10;
    live.delivery = Math.round((97.2 + Math.random() * 1.2) * 10) / 10;
    live.transit += 1 + Math.floor(Math.random() * 4);
    setLive('orders', live.orders, live.orders - livePrev.orders);
    setLive('contract', live.contract.toFixed(1), (live.contract - livePrev.contract).toFixed(1));
    setLive('delivery', live.delivery.toFixed(1), (live.delivery - livePrev.delivery).toFixed(1));
    setLive('transit', live.transit, live.transit - livePrev.transit);
    livePrev = Object.assign({}, live);
    pushLiveEvent(LIVE_EVENTS[liveIndex % LIVE_EVENTS.length]);
    liveIndex += 1;
    flashTags();
  }

  if (panel.querySelector('.geo-live')) setInterval(tickLive, 2800);

  panel.addEventListener('click', function (event) {
    var target = event.target;
    if (!target || !target.closest) return;
    var city = target.closest('[data-geo-city]');
    if (city) { select(city); return; }
    if (target.closest('[data-geo-reset]')) { reset(); return; }
    if (target.closest('.geo-inspector')) return;
    reset();
  });

  panel.addEventListener('keydown', function (event) {
    if (event.key !== 'Enter' && event.key !== ' ') return;
    var target = event.target;
    if (!target || !target.closest) return;
    var city = target.closest('[data-geo-city]');
    if (!city) return;
    event.preventDefault();
    select(city);
  });
})();

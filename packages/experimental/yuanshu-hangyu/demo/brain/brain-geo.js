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

  /** 宽屏标注层：信息卡放左右两侧，引导线连回地图点位。 */
  var CALLOUT_MIN_WIDTH = 1040;
  var CALLOUT_MIN_HEIGHT = 660;
  var linkLayer = el('svg', { class: 'geo-links', 'aria-hidden': 'true' });
  var calloutLayer = document.createElement('div');
  calloutLayer.className = 'geo-callouts';
  calloutLayer.setAttribute('aria-label', '能力基地经营信息');
  panel.appendChild(linkLayer);
  panel.appendChild(calloutLayer);
  var calloutCards = {};
  var calloutLinks = {};
  var calloutOn = false;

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

  /** 面板内相对坐标，避免每次布局重复换算。 */
  function boxOf(node) {
    var rect = node.getBoundingClientRect();
    var base = panel.getBoundingClientRect();
    return { left: rect.left - base.left, top: rect.top - base.top, right: rect.right - base.left,
      bottom: rect.bottom - base.top, width: rect.width, height: rect.height };
  }

  function metricsHtml(site) {
    return (site.metrics || []).map(function (metric) {
      var at = metric.indexOf(' ');
      var label = at > 0 ? metric.slice(0, at) : '指标';
      var value = at > 0 ? metric.slice(at + 1) : metric;
      return '<span><i>' + esc(label) + '</i><b>' + esc(value) + '</b></span>';
    }).join('');
  }

  /** 信息卡按城市生成，内容来自 SITES，点击与悬停同步选中态。 */
  function buildCallouts() {
    cities.forEach(function (city) {
      var id = city.getAttribute('data-geo-city');
      var site = SITES[id];
      if (!site) return;
      var card = document.createElement('button');
      card.type = 'button';
      card.className = 'geo-callout';
      card.setAttribute('data-geo-callout', id);
      card.innerHTML = '<span class="geo-callout-head"><i></i><b>' + esc(city.getAttribute('data-geo-name'))
        + '</b><em>' + esc(site.product) + '</em></span>'
        + '<span class="geo-callout-metrics">' + metricsHtml(site) + '</span>';
      card.addEventListener('mouseenter', function () { hotCallout(id, true); });
      card.addEventListener('mouseleave', function () { hotCallout(id, false); });
      calloutLayer.appendChild(card);
      calloutCards[id] = card;
      var line = el('polyline', { class: 'geo-link', 'data-geo-link': id });
      var dot = el('circle', { class: 'geo-link-dot', 'data-geo-link-dot': id, r: 2.4 });
      linkLayer.appendChild(line);
      linkLayer.appendChild(dot);
      calloutLinks[id] = { line: line, dot: dot };
    });
  }

  function hotCallout(id, on) {
    var card = calloutCards[id], ref = calloutLinks[id];
    if (card) card.classList.toggle('is-hot', on);
    if (!ref) return;
    ref.line.classList.toggle('is-hot', on);
    ref.dot.classList.toggle('is-hot', on);
  }

  function syncCallout(id) {
    Object.keys(calloutCards).forEach(function (key) {
      var active = key === id;
      calloutCards[key].classList.toggle('is-selected', active);
      if (!calloutLinks[key]) return;
      calloutLinks[key].line.classList.toggle('is-selected', active);
      calloutLinks[key].dot.classList.toggle('is-selected', active);
    });
  }

  /** 卡片纵向可用区间：左侧避开实时经营面板，右侧避开图例。 */
  function calloutBand(side) {
    var height = panel.clientHeight;
    var intro = panel.querySelector('.view-intro');
    var live = panel.querySelector('.geo-live');
    var legend = panel.querySelector('.geo-legend');
    var top = 112;
    if (intro) top = Math.max(top, boxOf(intro).bottom + 10);
    var bottom = height - 54;
    if (side === 'left' && live && live.getClientRects().length) bottom = Math.min(bottom, boxOf(live).top - 10);
    if (side === 'right' && legend && legend.getClientRects().length) bottom = Math.min(bottom, boxOf(legend).top - 14);
    return { top: top, bottom: Math.max(bottom, top + 140) };
  }

  /** 点位锚点取地面圆盘中心，跟随 2.5D 投影。 */
  function cityAnchor(city) {
    var pad = city.querySelector('.geo-pad') || city;
    var box = boxOf(pad);
    return { x: box.left + box.width / 2, y: box.top + box.height / 2 };
  }

  /** 卡片横向位置贴着陆地轮廓外侧，缩短牵引线。 */
  function landBounds() {
    var land = panel.querySelector('.geo-surface');
    if (!land || !land.getBoundingClientRect) return null;
    var box = land.getBoundingClientRect(), base = panel.getBoundingClientRect();
    var left = box.left - base.left, right = box.right - base.left;
    return right - left < 200 ? null : { left: left, right: right };
  }

  function stackCallouts(list, side, band, cardW, width, heights, gap, x) {
    var room = band.bottom - band.top;
    var total = heights.reduce(function (sum, h) { return sum + h; }, 0) + gap * Math.max(0, list.length - 1);
    var tops = [], cursor = band.top + Math.max(0, (room - total) / 2);
    list.forEach(function (item, index) {
      var top = Math.max(cursor, Math.min(item.y - heights[index] / 2, band.bottom - heights[index]));
      tops.push(top);
      cursor = top + heights[index] + gap;
    });
    var overflow = cursor - gap - band.bottom;
    if (overflow > 0) {
      cursor = band.top;
      tops = heights.map(function (h, index) {
        var top = Math.min(Math.max(cursor, tops[index] - overflow, band.top), band.bottom - h);
        cursor = top + h + gap;
        return top;
      });
    }
    list.forEach(function (item, index) {
      item.card.style.left = x + 'px';
      item.card.style.top = tops[index] + 'px';
      item.edgeX = side === 'left' ? x + cardW : x;
      item.edgeY = tops[index] + heights[index] / 2;
    });
  }

  function drawLinks(entries) {
    linkLayer.setAttribute('viewBox', '0 0 ' + panel.clientWidth + ' ' + panel.clientHeight);
    entries.forEach(function (item) {
      var ref = calloutLinks[item.id];
      if (!ref) return;
      var dir = item.side === 'left' ? 1 : -1;
      var elbowX = item.edgeX + dir * 16;
      ref.line.setAttribute('points', [[item.x, item.y], [elbowX, item.edgeY], [item.edgeX, item.edgeY]]
        .map(function (point) { return point[0].toFixed(1) + ',' + point[1].toFixed(1); }).join(' '));
      ref.dot.setAttribute('cx', item.edgeX.toFixed(1));
      ref.dot.setAttribute('cy', item.edgeY.toFixed(1));
    });
  }

  /** 卡片密度从松到紧；高度不足时先收紧内边距，再缩小字号。 */
  var CALLOUT_LEVELS = [[], ['is-compact'], ['is-compact', 'is-tight']];

  function needHeight(heights, from, to, gap) {
    var total = 0;
    for (var i = from; i < to; i += 1) total += heights[i];
    return total + gap * Math.max(0, to - from - 1);
  }

  function setDensity(classes) {
    calloutLayer.classList.remove('is-compact', 'is-tight');
    classes.forEach(function (name) { calloutLayer.classList.add(name); });
  }

  /** 重新测量并摆放左右两栏；逐级压缩密度，放不下时退回点位小标签。 */
  function layoutCallouts() {
    var width = panel.clientWidth, height = panel.clientHeight;
    if (width < CALLOUT_MIN_WIDTH || height < CALLOUT_MIN_HEIGHT) {
      calloutOn = false;
      panel.classList.remove('has-callouts');
      return;
    }
    var leftBand = calloutBand('left'), rightBand = calloutBand('right');
    var leftRoom = leftBand.bottom - leftBand.top, rightRoom = rightBand.bottom - rightBand.top;
    var gap = 6;
    var entries = cities.map(function (city) {
      var id = city.getAttribute('data-geo-city');
      var card = calloutCards[id];
      if (!card) return null;
      var anchor = cityAnchor(city);
      return { id: id, card: card, x: anchor.x, y: anchor.y };
    }).filter(Boolean);
    entries.sort(function (a, b) { return a.x - b.x; });
    // 先显示标注层，卡片才有真实宽高可供测量。
    panel.classList.add('has-callouts');
    var landBox = landBounds();
    var best = null;
    CALLOUT_LEVELS.forEach(function (classes) {
      setDensity(classes);
      var heights = entries.map(function (item) { return item.card.offsetHeight; });
      var cardW = entries.length ? entries[0].card.offsetWidth : 196;
      var leftCap = 0;
      while (leftCap < entries.length - 1 && needHeight(heights, 0, leftCap + 1, gap) <= leftRoom) leftCap += 1;
      if (leftCap < 2) return;
      // 先取左右最接近的中分，再在右侧放不下时继续往左挪。
      var leftCount = Math.min(leftCap, Math.max(2, Math.round(entries.length / 2)));
      while (leftCount < leftCap && needHeight(heights, leftCount, entries.length, gap) > rightRoom) leftCount += 1;
      if (needHeight(heights, leftCount, entries.length, gap) > rightRoom) return;
      var diff = Math.abs(entries.length - leftCount * 2);
      if (!best || diff < best.diff) best = { classes: classes, heights: heights, cardW: cardW, leftCount: leftCount, diff: diff };
    });
    if (!best) {
      calloutOn = false;
      panel.classList.remove('has-callouts');
      return;
    }
    setDensity(best.classes);
    var chosen = best;
    calloutOn = true;
    var margin = width < 1200 ? 22 : 30;
    var leftX = margin, rightX = width - margin - chosen.cardW;
    if (landBox) {
      leftX = Math.max(margin, Math.min(landBox.left - chosen.cardW - 40, width / 2 - chosen.cardW));
      rightX = Math.min(width - margin - chosen.cardW, Math.max(landBox.right + 40, width / 2));
    }
    entries.forEach(function (item, index) { item.side = index < chosen.leftCount ? 'left' : 'right'; });
    ['left', 'right'].forEach(function (side) {
      var list = entries.filter(function (item) { return item.side === side; })
        .sort(function (a, b) { return a.y - b.y; });
      var heights = list.map(function (item) { return chosen.heights[entries.indexOf(item)]; });
      stackCallouts(list, side, side === 'left' ? leftBand : rightBand, chosen.cardW, width, heights, gap,
        side === 'left' ? leftX : rightX);
    });
    drawLinks(entries);
  }

  function reset() {
    panel.classList.remove('is-inspecting');
    cities.forEach(function (city) {
      city.classList.remove('is-selected', 'is-dim');
      city.setAttribute('aria-pressed', 'false');
    });
    inspector.innerHTML = overview;
    inspector.classList.remove('is-city');
    syncCallout('');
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
    syncCallout(id);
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
    var id = city.getAttribute('data-geo-city');
    city.addEventListener('mouseenter', function (event) {
      if (calloutOn) { hotCallout(id, true); return; }
      showTip(city, event.clientX, event.clientY);
    });
    city.addEventListener('mousemove', function (event) {
      if (!calloutOn) showTip(city, event.clientX, event.clientY);
    });
    city.addEventListener('mouseleave', function () {
      hideTip();
      hotCallout(id, false);
    });
    city.addEventListener('focus', function () {
      if (calloutOn) { hotCallout(id, true); return; }
      var box = city.getBoundingClientRect();
      showTip(city, box.right, box.top);
    });
    city.addEventListener('blur', function () {
      hideTip();
      hotCallout(id, false);
    });
  });
  buildCallouts();
  var relayout = 0;
  function scheduleLayout() {
    if (relayout) return;
    relayout = requestAnimationFrame(function () {
      relayout = 0;
      layoutCallouts();
    });
  }
  window.addEventListener('resize', scheduleLayout);
  if (window.ResizeObserver) new ResizeObserver(scheduleLayout).observe(panel);
  else scheduleLayout();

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
    if (calloutOn) {
      var ids = Object.keys(calloutCards);
      if (!ids.length) return;
      var card = calloutCards[ids[Math.floor(Math.random() * ids.length)]];
      card.classList.add('is-live');
      setTimeout(function () { card.classList.remove('is-live'); }, 1200);
      return;
    }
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
    var callout = target.closest('[data-geo-callout]');
    if (callout) {
      var linked = cities.filter(function (city) {
        return city.getAttribute('data-geo-city') === callout.getAttribute('data-geo-callout');
      })[0];
      if (linked) select(linked);
      return;
    }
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

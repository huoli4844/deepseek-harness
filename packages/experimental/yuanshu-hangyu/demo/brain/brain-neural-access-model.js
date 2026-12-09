/** 异构接入监视投影；以四厂与系统目录组织可重放的接入状态，不联网、不改变设备或订单状态。 */
(function () {
  'use strict';
  var types = [
    { id: 'device', name: '设备采集', protocol: 'PLC / SCADA', payload: '设备心跳与运行参数', destination: '生产调度智能体' },
    { id: 'erp', name: 'ERP', protocol: '订单 / 采购', payload: '订单变更与采购到货承诺', destination: '生产调度智能体' },
    { id: 'mes', name: 'MES', protocol: '工单 / 报工', payload: '工单进度与批次交接', destination: '生产调度智能体' },
    { id: 'qms', name: 'QMS', protocol: '检验 / 质量', payload: '检验结果与放行回执', destination: '工艺自动化智能体' },
  ];
  var stages = ['接入', '校验', '路由', '处理', '回执'];
  function connections(data, elapsed) {
    var ports = [];
    data.factories.forEach(function (factory, fi) {
      types.forEach(function (type, ti) {
        var interval = 4000 + ti * 600 + fi * 350, age = (elapsed + fi * 320 + ti * 240) % interval;
        var cycle = elapsed % 90000, troubled = factory.id === 'nanchang' && type.id === 'erp';
        var lagged = troubled && cycle >= 18000 && cycle < 30000;
        var retrying = troubled && cycle >= 30000 && cycle < 42000;
        var state = retrying ? '重试中' : lagged ? '延迟' : '在线';
        var pending = retrying || lagged ? 3 : age < 2300 ? 1 : 0;
        var phase = lagged || retrying ? 0 : Math.min(4, Math.floor(age / 650));
        var number = Math.floor(elapsed / interval) + 1;
        var related = data.orders.find(function (order) { return order.factories.includes(factory.id); });
        ports.push({ id: factory.id + '-' + type.id, factory: factory.id, factoryName: factory.name, type: type.id,
          name: type.name, protocol: type.protocol, payload: type.payload, destination: type.destination,
          state: state, pending: pending, retry: retrying ? 2 : 0, phase: phase, age: Math.floor(age),
          lag: lagged ? 1260 : retrying ? 2380 : 86 + fi * 21 + ti * 17,
          received: 20 + fi * 7 + ti * 3 + number, devices: type.id === 'device' ? data.equipmentDesk.machines.filter(function (m) { return m.factoryId === factory.id; }).length : null,
          at: data.agentDesk.clockAt + elapsed - (lagged || retrying ? 14000 : age),
          trace: 'RX-' + factory.id.toUpperCase().slice(0, 2) + '-' + type.name.replace('设备采集', 'EQ') + '-' + String(number).padStart(4, '0'),
          order: related ? related.id : '', validation: '结构校验通过 · 重复消息已隔离',
          receipt: retrying ? '重试 2 / 3 · 尚未取得回执' : lagged ? '等待源端补发' : phase < 4 ? '等待处理回执' : '处理回执已归集' });
      });
    });
    return ports;
  }
  function select(data, elapsed, factoryId, selectedType) {
    var all = connections(data, elapsed), ports = all.filter(function (port) { return factoryId === 'all' || port.factory === factoryId; });
    var rows = types.map(function (type) {
      var members = ports.filter(function (port) { return port.type === type.id; });
      var worst = members.find(function (port) { return port.state === '重试中'; }) || members.find(function (port) { return port.state === '延迟'; });
      var latest = members.reduce(function (a, b) { return a.at > b.at ? a : b; });
      return { id: type.id, name: type.name, protocol: type.protocol, state: worst ? worst.state : '在线',
        lag: Math.max.apply(null, members.map(function (port) { return port.lag; })),
        scope: factoryId === 'all' ? data.factories.length + ' 厂链路' : members[0].factoryName + '工厂',
        count: members.reduce(function (sum, port) { return sum + (port.devices || 0); }, 0), at: latest.at,
        pending: members.reduce(function (sum, port) { return sum + port.pending; }, 0) };
    });
    var typeId = types.some(function (type) { return type.id === selectedType; }) ? selectedType : 'device';
    var relevant = ports.filter(function (port) { return port.type === typeId; });
    var focused = relevant.find(function (port) { return port.state !== '在线'; }) || relevant.sort(function (a, b) { return b.at - a.at; })[0];
    return { rows: rows, focused: focused, stages: stages, factories: data.factories,
      count: ports.length, pending: ports.reduce(function (sum, port) { return sum + port.pending; }, 0),
      retry: ports.filter(function (port) { return port.retry > 0; }).length,
      online: ports.filter(function (port) { return port.state === '在线'; }).length };
  }
  window.HangyuNeuralAccessModel = { select: select, connections: connections };
})();

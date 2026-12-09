/** 会话轨迹适配：把客户端推来的轨迹节点转成画布节点与连线；只读，不写回会话。 */
(function () {
  'use strict';

  var KINDS = { input: true, conclusion: true, tool: true, subagent: true, step: true };
  var STATUS = { done: true, calling: true, error: true };

  function text(value, max) {
    return String(value === undefined || value === null ? '' : value).slice(0, max);
  }

  function detailRows(value) {
    if (!Array.isArray(value)) return [];
    return value.slice(0, 8).map(function (row) {
      return { label: text(row && row.label, 24), value: text(row && row.value, 300) };
    });
  }

  /** 校验一帧轨迹；非法条目丢弃，不阻断其余节点。 */
  function toGraph(payload) {
    if (!payload || typeof payload !== 'object' || payload.type !== 'hangyu-trajectory' || !Array.isArray(payload.items)) {
      return { nodes: [], edges: [] };
    }
    var byId = {}, mapped = [];
    payload.items.forEach(function (item) {
      if (!item || typeof item !== 'object') return;
      if (typeof item.id !== 'string' || item.id === '' || byId[item.id]) return;
      var kind = KINDS[item.kind] ? item.kind : 'tool';
      var node = {
        id: text(item.id, 80), kind: kind, title: text(item.title, 80) || '会话节点',
        subtitle: text(item.subtitle, 160), meta: text(item.meta, 80),
        status: STATUS[item.status] ? item.status : 'done',
        deps: [], detail: detailRows(item.detail),
      };
      byId[node.id] = node;
      mapped.push(node);
    });
    var edges = [];
    payload.items.forEach(function (item) {
      if (!item || typeof item.id !== 'string') return;
      var child = byId[item.id];
      if (!child) return;
      var parents = Array.isArray(item.parentIds) && item.parentIds.length
        ? item.parentIds.filter(function (id) { return typeof id === 'string' && byId[id]; })
        : (typeof item.parentId === 'string' && byId[item.parentId] ? [item.parentId] : []);
      if (!parents.length) return;
      child.deps = parents;
      parents.forEach(function (parentId) {
        edges.push({ from: parentId, to: child.id, status: child.status === 'calling' ? 'active' : 'done' });
      });
    });
    return { nodes: mapped, edges: edges };
  }

  window.HangyuConversation = { toGraph: toGraph };
})();

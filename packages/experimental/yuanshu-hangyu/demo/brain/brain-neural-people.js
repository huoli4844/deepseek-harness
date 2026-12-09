/** 在岗人员监控；关联既有班次汇总与重点人员工作档案，不推断考勤、不修改岗位或生产任务。 */
(function () {
  'use strict';
  function mount(root, data) {
    var selected = 'all', esc = window.HangyuNeuralView.esc;
    var summary = root.querySelector('[data-nn-people-summary]'), list = root.querySelector('[data-nn-people]');
    function render() {
      var factories = data.factories.filter(function (factory) { return selected === 'all' || factory.id === selected; });
      var actual = 0, planned = 0;
      factories.forEach(function (factory) { var profile = data.manufacturing.profiles[factory.id]; actual += profile.staffActual; planned += profile.staffPlan; });
      var people = data.people.filter(function (person) { return selected === 'all' || person.factoryId === selected; });
      summary.innerHTML = '<div class="nn-tabs" role="tablist" aria-label="人员监控工厂">'
        + [{ id: 'all', name: '全部' }].concat(data.factories).map(function (factory) {
          return '<button type="button" role="tab" aria-selected="' + (selected === factory.id) + '" data-nn-people-factory="' + factory.id + '">' + esc(factory.name) + '</button>';
        }).join('') + '</div><div class="nn-people-summary"><span>当班到岗 <b>' + actual + ' / ' + planned + '</b></span><span>岗位缺口 <b class="nn-people-gap">' + (planned - actual) + '</b></span><span>重点岗位 <b>' + people.length + '</b></span></div>';
      list.innerHTML = people.map(function (person) {
        var factory = data.factories.find(function (item) { return item.id === person.factoryId; });
        return '<button type="button" class="nn-person" data-nn-select="' + person.id + '" data-nn-node="' + person.id + '" title="' + esc(person.result + '；' + person.acceptance) + '">'
          + '<span class="nn-person-avatar">' + esc(person.name.slice(-1)) + '</span><span class="nn-person-main"><span><b>' + esc(person.name) + '</b><small>' + esc(factory.name + ' · ' + person.role) + '</small></span>'
          + '<span class="nn-person-task">' + esc(person.task) + '</span><small>' + esc(person.acceptance) + '</small></span><em class="' + (/等待|待确认|待前序/.test(person.status) ? 'is-waiting' : '') + '">' + esc(person.status) + '</em></button>';
      }).join('');
    }
    function click(event) {
      var button = event.target.closest('[data-nn-people-factory]');
      if (!button) return;
      selected = button.dataset.nnPeopleFactory; render();
    }
    root.addEventListener('click', click); render();
    return { dispose: function () { root.removeEventListener('click', click); } };
  }
  window.HangyuNeuralPeople = { mount: mount };
})();

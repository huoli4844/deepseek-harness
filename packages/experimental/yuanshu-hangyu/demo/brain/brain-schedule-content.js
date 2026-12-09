/** 航宇智造调度总览内容：六类调度方式、调度单元与对话兜底；纯数据，不读取接口、不写生产。 */
(function () {
  'use strict';

  window.HANGYU_SCHEDULE = {
    title: '航宇智造 · 智能工厂调度中枢',
    subtitle: '订单 · 主计划 · 工单 · 设备 · 物流 · 质量 · 能源维保',
    live: {
      qa: '全厂运行正常',
      qaSub: '8 条产线 · 6 个调度单元 · 实时联动',
      note: '当期主线：订单 → 主计划 → 工单 → 设备 / 物流 / 质量 / 能源协同'
    },
    units: [
      { id: 'GM', no: '00', name: '总调度中心', role: '接单 · 拆解 · 下发 · 闭环', state: '调度中' },
      { id: 'PL', no: '01', name: '计划调度', role: '主计划 · 工单排程 · 交期承诺', state: '排程中' },
      { id: 'EQ', no: '02', name: '设备调度', role: '产能核定 · 设备分配 · OEE', state: '监控中' },
      { id: 'LG', no: '03', name: '物流调度', role: 'AGV · 线边仓 · 配送波次', state: '配送中' },
      { id: 'QA', no: '04', name: '质量调度', role: '首检 · 过程检 · 异常围堵', state: '待命' },
      { id: 'EM', no: '05', name: '能源维保调度', role: '水电气 · 预测性维护 · 停机窗口', state: '待命' }
    ],
    modes: [
      {
        id: 'CH01', no: '01', name: '订单与主计划调度', en: '订单 · 主计划',
        desc: '从客户订单到周计划、日计划，先定做什么、什么时候做。',
        actors: ['总调度中心', '计划调度'], tone: 'ok',
        steps: [
          { t: '订单接入', d: '客户交期、工艺路线、齐套状态统一进入订单池。' },
          { t: '产能核定', d: '按瓶颈工序核算可承诺交期。' },
          { t: '日计划下发', d: '拆成工单与工序任务，下发到产线与设备。' }
        ],
        logs: ['接入当日订单 36 单', '瓶颈负荷 96% · 可承诺 34 单', '下发工单 128 张']
      },
      {
        id: 'CH02', no: '02', name: '产线与工单调度', en: '工单 · 节拍',
        desc: '让工单在正确的时间、正确的工位，以稳定节拍流动。',
        actors: ['计划调度', '设备调度'], tone: 'ok',
        steps: [
          { t: '工单拆分', d: '按工序与批量拆成可执行任务。' },
          { t: '节拍平衡', d: '让瓶颈工位对齐产出。' },
          { t: '在制控制', d: '设置 WIP 上限，防止堆积。' }
        ],
        logs: ['在制 186 件 · 上限 240 件', '3 号线停滞 1 个节拍 → 预警', '完工报工 121 张']
      },
      {
        id: 'CH03', no: '03', name: '设备与产能调度', en: '设备 · 产能',
        desc: '设备是产能的物理上限，分配与保养都要算清楚。',
        actors: ['设备调度', '能源维保调度'], tone: 'warn',
        steps: [
          { t: '设备健康', d: '振动、温度、电流判断劣化趋势。' },
          { t: '产能分配', d: '并联设备按最短队列与技能匹配。' },
          { t: '停机窗口', d: '换型间隙安排保养，减少突发停机。' }
        ],
        logs: ['设备在线 132/136', 'OEE 82.5% · 瓶颈设备 2 台', '健康度 78% → 计划检修']
      },
      {
        id: 'CH04', no: '04', name: '物料与物流调度', en: '物料 · AGV',
        desc: '齐套物料按正确波次送到正确工位，缺料在开工前暴露。',
        actors: ['物流调度', '计划调度'], tone: 'warn',
        steps: [
          { t: '齐套校验', d: '核对工单物料库存与到货计划。' },
          { t: '配送波次', d: '按节拍合并配送，减少线边堆积。' },
          { t: 'AGV 路径', d: '避堵与优先级调度，保障准点。' }
        ],
        logs: ['齐套 124 张 · 缺料 4 张', 'AGV 12 台 · 准点率 97%', 'A 区低于安全线 → 触发补料']
      },
      {
        id: 'CH05', no: '05', name: '质量与异常调度', en: '质量 · 异常',
        desc: '在线检测、趋势预警、异常围堵与返修路由形成闭环。',
        actors: ['质量调度', '总调度中心'], tone: 'bad',
        steps: [
          { t: '异常发现', d: '设备报警、检测超差、人工 Andon 均可触发。' },
          { t: '围堵隔离', d: '锁定可疑在制品与批次，暂停流转。' },
          { t: '恢复复盘', d: '落实纠正措施，更新作业标准。' }
        ],
        logs: ['3 号线尺寸偏移趋势预警', '围堵在制品 46 件', '异常关闭 · 平均响应 4.2 分钟']
      },
      {
        id: 'CH06', no: '06', name: '能源与维保协同', en: '能源 · 维保',
        desc: '把能耗与维保纳入统一调度，直接影响成本与设备可用率。',
        actors: ['能源维保调度', '设备调度', '计划调度'], tone: 'ok',
        steps: [
          { t: '能耗监测', d: '分项计量识别高耗能环节。' },
          { t: '谷段生产', d: '高耗能工序后移到谷段，降低电费。' },
          { t: '预测维护', d: '按健康度排保养，减少突发停机。' }
        ],
        logs: ['峰段 10:00–12:00 · 谷段 22:00–06:00', '6 张工单调整至谷段', '保养窗口 3 个 · 备件齐套']
      }
    ],
    metrics: [
      { label: '计划达成', value: '98%', tone: 'ok' },
      { label: '设备在线', value: '132/136', tone: 'ok' },
      { label: '物流准点', value: '97%', tone: 'ok' },
      { label: '质量放行', value: '99.1%', tone: 'ok' },
      { label: '在制水位', value: '62%', tone: 'warn' },
      { label: '异常响应', value: '4.2 分', tone: 'warn' }
    ],
    chat: {
      welcome: '调度助手已就绪。可以问缺料、插单、设备故障、质量异常或能源调度怎么处理。',
      fallback: '已记录。你可以问：缺料怎么处理、急单怎么插、设备故障怎么换线、质量异常怎么围堵。',
      rules: [
        { keys: ['缺料', '物料', '齐套', 'AGV', '配送'], reply: '建议：先查齐套与线边库存，触发物流调度按紧急波次补料，同时把受影响工单后移一个节拍。' },
        { keys: ['插单', '急单', '交期', '延期'], reply: '建议：评估瓶颈工序余量；不足时按客户等级与合同罚则重排优先级，并更新交期承诺。' },
        { keys: ['设备', '故障', '停机', '保养'], reply: '建议：设备调度切换到并联设备，维保调度开具抢修工单；无法替代时转到备用线并更新交期。' },
        { keys: ['质量', '不良', '异常', '返修'], reply: '建议：立即围堵可疑批次并暂停该工位流转，由质量调度出具返修 / 让步 / 报废意见。' },
        { keys: ['能源', '能耗', '电', '峰谷'], reply: '建议：结合峰谷电价把高耗能工序挪到谷段，能源与计划联合调整当日排程。' },
        { keys: ['节拍', '产能', '瓶颈'], reply: '建议：先确认瓶颈工位负荷，再谈提线速；非瓶颈产能再高也放不出更多产出。' }
      ]
    },
    /** 调度单元下挂的阶段：计划调度含两个阶段，总调度为总览。 */
    stagesFor: function (unitId) {
      var map = { GM: [], PL: ['CH01', 'CH02'], EQ: ['CH03'], LG: ['CH04'], QA: ['CH05'], EM: ['CH06'] };
      var modes = this.modes || [];
      return (map[unitId] || []).map(function (modeId) {
        return modes.find(function (mode) { return mode.id === modeId; });
      }).filter(Boolean);
    },
    /** 单个调度单元对应的流程：AI → 总调度 → 该单元阶段 → 闭环。 */
    unitFlow: function (unitId) {
      var unit = (this.units || []).find(function (item) { return item.id === unitId; });
      if (!unit || unitId === 'GM') return this.overviewFlow();
      var node = function (id, parent, kind, title, detail, lane, thought, event) {
        return {
          node_id: id, parent_id: parent, parent_ids: parent ? [parent] : [], event: event || 'task',
          title: title, detail: detail, thought: thought, lane: lane, status: 'done',
          requires_confirmation: false, confirmation_prompt: '', options: []
        };
      };
      var modes = this.stagesFor(unitId);
      var nodes = [
        node('uf-ai', null, 'start', 'AI 中枢', '异常识别 · 任务理解 · 分派建议', 'AI 中枢',
          'AI 中枢识别到与' + unit.name + '相关的任务，交给总调度中心判断。', 'start'),
        node('uf-gm', 'uf-ai', 'task', '总调度中心', '接单 · 拆解 · 分派 · 闭环', '总调度',
          '总调度中心把任务拆到' + unit.name + '，并跟踪执行与回执。')
      ];
      var parent = 'uf-gm';
      modes.forEach(function (mode) {
        var id = 'uf-' + unitId + '-' + mode.id;
        nodes.push(node(id, parent, 'task',
          '阶段 ' + mode.no + ' · ' + mode.name,
          mode.steps.map(function (step) { return step.t; }).join(' · '),
          unit.name, mode.desc, 'task'));
        parent = id;
      });
      var end = node('uf-end', parent, 'end', '闭环', '回执 · 复盘 · 持续优化', '总调度',
        unit.name + '回执后由总调度汇总，异常、代价与改进项进入下一轮调度。', 'end');
      end.parent_ids = [parent];
      nodes.push(end);
      return {
        flowId: 'unit-flow-' + unitId,
        anomaly: { object: unit.name, type: '单元流程' },
        nodes: nodes,
        edges: []
      };
    },
    /** 默认调度编排流程：中间画布可拖动节点、显示连线与三个业务视图。 */
    overviewFlow: function () {
      var node = function (id, parent, kind, title, detail, lane, thought, event) {
        return {
          node_id: id, parent_id: parent, parent_ids: parent ? [parent] : [], event: event || 'task',
          title: title, detail: detail, thought: thought, lane: lane, status: 'done',
          requires_confirmation: false, confirmation_prompt: '', options: []
        };
      };
      var endNode = node('ov-end', null, 'end', '闭环', '回执 · 复盘 · 持续优化', '总调度',
        '各子调度回执后，总调度汇总并闭环；异常、代价与改进项进入下一轮调度。', 'end');
      endNode.parent_ids = ['ov-pl', 'ov-eq', 'ov-lg', 'ov-qa', 'ov-em'];
      return {
        flowId: 'overview-flow',
        anomaly: { object: '全厂调度', type: '调度总览' },
        nodes: [
          node('ov-ai', null, 'start', 'AI 中枢', '异常识别 · 任务理解 · 分派建议', 'AI 中枢',
            'AI 中枢先把异常翻译成调度任务，再交给总调度中心判断是否需要拆解。', 'start'),
          node('ov-gm', 'ov-ai', 'task', '总调度中心', '接单 · 拆解 · 分派 · 闭环', '总调度',
            '总调度中心接单后，按专业边界把任务拆给计划、设备、物流、质量、能源维保五个子调度。'),
          node('ov-pl', 'ov-gm', 'task', '计划调度', '阶段 01 订单与主计划 / 阶段 02 产线与工单', '计划调度',
            '计划调度负责主计划、工单排程与交期承诺，把总调度的任务落到可执行工单。'),
          node('ov-eq', 'ov-gm', 'task', '设备调度', '阶段 03 设备与产能', '设备调度',
            '设备调度负责产能核定、设备分配与 OEE，确认瓶颈设备能否接住任务。'),
          node('ov-lg', 'ov-gm', 'task', '物流调度', '阶段 04 物料与物流', '物流调度',
            '物流调度负责齐套、线边仓与 AGV 配送，确保物料按节拍到线边。'),
          node('ov-qa', 'ov-gm', 'task', '质量调度', '阶段 05 质量与异常', '质量调度',
            '质量调度负责首检、过程检与异常围堵，守住改派后的质量风险。'),
          node('ov-em', 'ov-gm', 'task', '能源维保调度', '阶段 06 能源与维保', '能源维保调度',
            '能源维保调度负责水电气、预测性维护与停机窗口，把保养排进换型间隙。'),
          endNode
        ],
        edges: []
      };
    }
  };
})();

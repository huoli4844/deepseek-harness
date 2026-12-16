/** 仅向隔离 iframe 转发活动展示快照，不传递提示词、凭据或会话日志。 */
import type { OntologyActivity } from '../activity/model.ts'

const ACTIVATION_METRIC_PREFIX = '本体激活'

/** 同步面板当前快照，iframe 重新加载时补发；本体检索关闭时不发送本体激活数量。 */
export function observePanelActivity(frame: HTMLIFrameElement, activity: OntologyActivity, showActivationCount: boolean): () => void {
  const { phase, entities, paths, flowCount } = activity
  const metrics = showActivationCount
    ? activity.metrics
    : activity.metrics.filter(metric => !metric.startsWith(ACTIVATION_METRIC_PREFIX))
  const update = () => {
    frame.contentWindow?.postMessage({ type: 'yuanshu-panel-activity', phase, metrics, entities, paths, flowCount }, '*')
  }
  frame.addEventListener('load', update)
  update()
  return () => { frame.removeEventListener('load', update) }
}

/** 复用右栏原型的标签、下拉框和路径，文本通过 DOM 安全写入。 */
export const activityScript = `
function activityChip(text, className) {
  const chip = document.createElement('span');
  chip.className = className;
  chip.textContent = text;
  return chip;
}
function activitySelect(label, summary, values, className) {
  const select = document.createElement('select');
  select.className = 'onto-select ' + className;
  select.setAttribute('aria-label', label);
  const head = document.createElement('option');
  head.value = '';
  head.textContent = summary;
  select.append(head);
  values.forEach(function(text, index){
    const option = document.createElement('option');
    option.value = String(index);
    option.textContent = text;
    select.append(option);
  });
  return select;
}
window.addEventListener('message', function(event) {
  const activity = event.data;
  if (event.source !== parent || activity?.type !== 'yuanshu-panel-activity') return;
  const metrics = document.getElementById('ontoHits');
  const entities = document.getElementById('entList');
  const paths = document.getElementById('pathList');
  const heading = document.getElementById('ontoCount');
  const flowCount = document.getElementById('ontoFlowCount');
  const flowLegend = document.getElementById('ontoFlowLeg');
  if (!metrics || !entities || !paths || !heading) return;
  const idle = activity.phase === 'idle';
  const count = typeof activity.flowCount === 'number' ? activity.flowCount : '—';
  heading.textContent = idle ? '—' : activity.phase === 'running' ? '运行中' : '已结束';
  if (flowCount) flowCount.textContent = count + ' 流程';
  if (flowLegend) flowLegend.textContent = '根过程 → ' + count + ' 流程';
  const live = metrics.parentElement;
  if (live) {
    live.setAttribute('role', 'status');
    live.setAttribute('aria-atomic', 'true');
  }
  metrics.replaceChildren(...activity.metrics.map(text => activityChip(text, 'ohit')));
  const names = Array.isArray(activity.entities) ? activity.entities : [];
  const nameKey = (idle ? 'idle:' : 'live:') + names.join('\\u0001');
  if (entities.dataset.key !== nameKey) {
    entities.dataset.key = nameKey;
    const summary = names.length
      ? '已激活本体节点（' + names.length + ' 个）'
      : (idle ? '等待检索' : '未触发流程');
    entities.replaceChildren(activitySelect('已激活本体节点', summary, names, 'ent-select'));
  }
  const pathList = Array.isArray(activity.paths) ? activity.paths : [];
  const pathKey = pathList.map(function(parts){ return parts.join('\\u0002'); }).join('\\u0001');
  if (paths.dataset.key !== pathKey) {
    paths.dataset.key = pathKey;
    if (pathList.length === 0) paths.replaceChildren();
    else {
      const select = activitySelect(
        '触发的 SOP 流程',
        '已触发 SOP 流程（' + pathList.length + ' 条）',
        pathList.map(function(parts){ return 'SOP · ' + parts.join(' → '); }),
        'path-select'
      );
      select.addEventListener('change', function(){
        const selected = Number(select.value);
        if (!Number.isFinite(selected) || selected < 0) return;
        select.value = '';
        const parts = pathList[selected];
        if (!Array.isArray(parts) || parts.length === 0) return;
        parent.postMessage({
          type: 'yuanshu-panel-sop-open',
          flowTitle: parts[0],
          nodeName: parts[1] || '',
        }, '*');
      });
      paths.replaceChildren(select);
    }
  }
  NEB.highlight([]);
});
`

/** 接收 iframe 内 SOP 流程选择，校验来源与字段后切换本体决策流程视图并聚焦节点。 */
export function observePanelSopOpen(
  frame: HTMLIFrameElement, open: (flowTitle: string, nodeName: string) => void,
): () => void {
  const receive = (event: MessageEvent<unknown>) => {
    if (event.source !== frame.contentWindow || typeof event.data !== 'object' || event.data === null) return
    if (!('type' in event.data) || event.data.type !== 'yuanshu-panel-sop-open') return
    if (!('flowTitle' in event.data) || typeof event.data.flowTitle !== 'string' || event.data.flowTitle === '') return
    if (!('nodeName' in event.data) || typeof event.data.nodeName !== 'string') return
    open(event.data.flowTitle, event.data.nodeName)
  }
  window.addEventListener('message', receive)
  return () => { window.removeEventListener('message', receive) }
}

/** 沿用主题桥接提供的宿主颜色和圆角。 */
export const activityStyle = `
.onto-live .ent-list{display:block;max-height:none;overflow:visible}
.onto-live .paths{display:block}
.onto-live .ohit{font-family:var(--sans);font-size:11px;border-color:var(--line);color:var(--blue);background:var(--blue-soft);border-radius:var(--control-radius)}
.onto-live .onto-select{box-sizing:border-box;width:100%;margin-top:5px;padding:5px 8px;border:1px solid var(--line);border-radius:8px;background:var(--panel2);color:var(--muted);font-family:var(--sans);font-size:11px;line-height:1.4;cursor:pointer}
.onto-live .onto-select:focus-visible{outline:2px solid var(--blue);outline-offset:1px}
#ontoFlowCount,#ontoFlowLeg{cursor:pointer}
#ontoFlowCount:focus-visible,#ontoFlowLeg:focus-visible{outline:2px solid var(--blue);outline-offset:2px;border-radius:4px}
`

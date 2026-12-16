/** 仅向隔离 iframe 转发模拟展示快照，不传递提示词、凭据或会话日志。 */
import type { OntologyActivity } from '../activity/model.ts'

const ACTIVATION_METRIC_PREFIX = '本体激活'

/** 同步面板当前快照，iframe 重新加载时补发；本体检索关闭时不发送本体激活数量。 */
export function observePanelActivity(frame: HTMLIFrameElement, activity: OntologyActivity, showActivationCount: boolean): () => void {
  const { phase, processes, path } = activity
  const metrics = showActivationCount
    ? activity.metrics
    : activity.metrics.filter(metric => !metric.startsWith(ACTIVATION_METRIC_PREFIX))
  const update = () => {
    frame.contentWindow?.postMessage({ type: 'yuanshu-panel-activity', phase, metrics, processes, path }, '*')
  }
  frame.addEventListener('load', update)
  update()
  return () => { frame.removeEventListener('load', update) }
}

/** 复用右栏原型的标签、路径和三维高亮，文本通过 DOM 安全写入。 */
export const activityScript = `
function activityChip(text, className) {
  const chip = document.createElement('span');
  chip.className = className;
  chip.textContent = text;
  return chip;
}
window.addEventListener('message', function(event) {
  const activity = event.data;
  if (event.source !== parent || activity?.type !== 'yuanshu-panel-activity') return;
  const metrics = document.getElementById('ontoHits');
  const processes = document.getElementById('entList');
  const paths = document.getElementById('pathList');
  const heading = document.getElementById('ontoCount');
  if (!metrics || !processes || !paths || !heading) return;
  const idle = activity.phase === 'idle';
  heading.textContent = idle ? '—' : activity.phase === 'running' ? '模拟演示中' : '模拟已结束';
  const live = metrics.parentElement;
  if (live) {
    live.setAttribute('role', 'status');
    live.setAttribute('aria-atomic', 'true');
  }
  metrics.replaceChildren(...activity.metrics.map(text => activityChip(text, 'ohit')));
  processes.replaceChildren(...(idle ? [activityChip('等待检索', 'ent more')]
    : activity.processes.map(item => activityChip(item.code + ' ' + item.label, 'ent'))));
  paths.replaceChildren(...(activity.path.length
    ? [activityChip('SOP · ' + activity.path.join(' → '), 'path')] : []));
  NEB.highlight(activity.processes.map(item => item.code));
});
`

/** 沿用主题桥接提供的宿主颜色和圆角。 */
export const activityStyle = `
.onto-live .ent-list{flex-wrap:wrap;max-height:none}
.onto-live .ohit{font-family:var(--sans);font-size:11px;border-color:var(--line);color:var(--blue);background:var(--blue-soft);border-radius:var(--control-radius)}
.onto-live .ent:not(.more){color:var(--violet);border-radius:var(--control-radius)}
.onto-live .path{display:block;font-size:11px;overflow-wrap:anywhere;word-break:normal}
`

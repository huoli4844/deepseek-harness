/** 隔离面板本体检索开关：单个切换按钮上报与宿主状态回放，均限定固定消息类型，不传业务数据。 */
import { defaultSessionPanelText, type SessionPanelText } from '../locales.ts'

/** 切换按钮沿用主题桥接变量；本体检索开启时用信息色高亮。 */
export const flowToggleStyle = `
.flow-toggle{flex:none;font-family:var(--sans);font-size:10.5px;line-height:1;padding:4px 9px;
 border:1px solid var(--line);border-radius:var(--control-radius);background:transparent;color:var(--muted);cursor:pointer}
.flow-toggle.on{color:var(--blue);border-color:var(--blue);background:var(--blue-soft)}
.bh .flow-toggle{margin-left:6px}
`

/**
 * 生成实时本体切换按钮脚本，按钮文案与提示按当前语言注入。
 * @param t - 文案翻译函数。
 * @returns 可在隔离 iframe 中执行的脚本。
 */
export function flowToggleScriptFor(t: SessionPanelText): string {
  const text = {
    open: t('reference.markup.openOntology'),
    close: t('reference.flowToggle.closeOntology'),
    openTitle: t('reference.markup.openOntologyTitle'),
    closeTitle: t('reference.flowToggle.closeTitle'),
  }
  return `
const flowToggle = document.querySelector('[data-flow-toggle]');
const FLOW_TEXT = ${JSON.stringify(text)};
function sendFlow(enabled){
 parent.postMessage({type:'yuanshu-panel-flow-set', enabled: enabled}, '*');
}
function paintFlow(enabled){
 if (!flowToggle) return;
 flowToggle.setAttribute('data-flow-enabled', enabled ? 'true' : 'false');
 flowToggle.classList.toggle('on', enabled);
 flowToggle.setAttribute('aria-pressed', enabled ? 'true' : 'false');
 flowToggle.textContent = enabled ? FLOW_TEXT.close : FLOW_TEXT.open;
 flowToggle.setAttribute('title', enabled ? FLOW_TEXT.closeTitle : FLOW_TEXT.openTitle);
}
if (flowToggle) {
 flowToggle.addEventListener('click',function(event){
   event.stopPropagation();
   sendFlow(flowToggle.getAttribute('data-flow-enabled') !== 'true');
 });
 flowToggle.addEventListener('keydown',function(event){
   if(event.key==='Enter'||event.key===' '){
     event.preventDefault();
     event.stopPropagation();
     sendFlow(flowToggle.getAttribute('data-flow-enabled') !== 'true');
   }
 });
}
paintFlow(false);
window.addEventListener('message',function(event){
 const state = event.data;
 if (event.source !== parent || state?.type !== 'yuanshu-panel-flow-state' || typeof state.enabled !== 'boolean') return;
 paintFlow(state.enabled);
});
`
}

/** 默认中文切换按钮脚本。 */
export const flowToggleScript = flowToggleScriptFor(defaultSessionPanelText)

/** 接收 iframe 内切换按钮的选择；仅接受当前 iframe 来源的固定类型消息。 */
export function observePanelFlowToggle(frame: HTMLIFrameElement, onSet: (enabled: boolean) => void): () => void {
  const receive = (event: MessageEvent<unknown>) => {
    if (event.source !== frame.contentWindow || typeof event.data !== 'object' || event.data === null) return
    if (!('type' in event.data) || event.data.type !== 'yuanshu-panel-flow-set') return
    if (!('enabled' in event.data) || typeof event.data.enabled !== 'boolean') return
    onSet(event.data.enabled)
  }
  window.addEventListener('message', receive)
  return () => { window.removeEventListener('message', receive) }
}

/** 向 iframe 推送当前本体检索状态，iframe 重新加载时补发。 */
export function pushPanelFlowState(frame: HTMLIFrameElement, enabled: boolean): () => void {
  const update = () => {
    frame.contentWindow?.postMessage({ type: 'yuanshu-panel-flow-state', enabled }, '*')
  }
  frame.addEventListener('load', update)
  update()
  return () => { frame.removeEventListener('load', update) }
}

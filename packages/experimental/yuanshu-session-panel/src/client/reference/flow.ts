/** 隔离面板本体检索开关：打开/关闭按钮上报与宿主状态回放，均限定固定消息类型，不传业务数据。 */

/** 按钮组沿用主题桥接变量；当前生效的打开或关闭按钮用信息色高亮。 */
export const flowToggleStyle = `
.flow-controls{display:flex;align-items:center;gap:6px;padding:7px 8px 6px;border-bottom:1px solid var(--line)}
.flow-controls .flow-label{margin-right:auto;font-family:var(--sans);font-size:10.5px;color:var(--muted)}
.flow-toggle{font-family:var(--sans);font-size:10.5px;line-height:1;padding:4px 9px;
 border:1px solid var(--line);border-radius:var(--control-radius);background:transparent;color:var(--muted);cursor:pointer}
.flow-toggle.on{color:var(--blue);border-color:var(--blue);background:var(--blue-soft)}
`

/** 绑定打开/关闭按钮：按按钮值上报本体检索状态，阻断头部冒泡，并接收宿主状态刷新外观。 */
export const flowToggleScript = `
const flowButtons = Array.from(document.querySelectorAll('[data-flow-enabled]'));
function sendFlow(enabled){
 parent.postMessage({type:'yuanshu-panel-flow-set', enabled: enabled}, '*');
}
function paintFlow(enabled){
 flowButtons.forEach(function(button){
   const active = (button.getAttribute('data-flow-enabled') === 'true') === enabled;
   button.classList.toggle('on', active);
   button.setAttribute('aria-pressed', active ? 'true' : 'false');
 });
}
flowButtons.forEach(function(button){
 const enabled = button.getAttribute('data-flow-enabled') === 'true';
 button.addEventListener('click',function(event){
   event.stopPropagation();
   sendFlow(enabled);
 });
 button.addEventListener('keydown',function(event){
   if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();sendFlow(enabled);}
 });
});
paintFlow(false);
window.addEventListener('message',function(event){
 const state = event.data;
 if (event.source !== parent || state?.type !== 'yuanshu-panel-flow-state' || typeof state.enabled !== 'boolean') return;
 paintFlow(state.enabled);
});
`

/** 接收 iframe 内打开/关闭按钮的选择；仅接受当前 iframe 来源的固定类型消息。 */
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

/** 隔离面板流程索引开关：按钮点击上报与宿主状态回放，均限定固定消息类型，不传业务数据。 */

/** 按钮外观沿用主题桥接变量；开启态用信息色描边提示当前会注入流程目录。 */
export const flowToggleStyle = `
.flow-toggle{margin-left:6px;font-family:var(--sans);font-size:10.5px;line-height:1;padding:3px 8px;
 border:1px solid var(--line);border-radius:var(--control-radius);background:transparent;color:var(--muted);cursor:pointer}
.flow-toggle.on{color:var(--blue);border-color:var(--blue);background:var(--blue-soft)}
`

/** 绑定开关按钮：点击上报切换请求并阻断头部冒泡，接收宿主状态刷新按钮外观。 */
export const flowToggleScript = `
const flowButton = document.getElementById('flowToggle');
if (flowButton) {
 flowButton.addEventListener('click',function(event){
   event.stopPropagation();
   parent.postMessage({type:'yuanshu-panel-flow-toggle'},'*');
 });
 flowButton.addEventListener('keydown',function(event){
   if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();
     parent.postMessage({type:'yuanshu-panel-flow-toggle'},'*');}
 });
}
window.addEventListener('message',function(event){
 const state = event.data;
 if (event.source !== parent || state?.type !== 'yuanshu-panel-flow-state' || typeof state.enabled !== 'boolean') return;
 const button = document.getElementById('flowToggle');
 if (!button) return;
 button.classList.toggle('on', state.enabled);
 button.setAttribute('aria-pressed', state.enabled ? 'true' : 'false');
 button.textContent = state.enabled ? '关闭本体' : '开启本体';
 button.title = state.enabled ? '关闭后，发送对话时不再把资料包「流程文件」目录内容注入模型上下文' : '开启后，发送对话时把资料包「流程文件」目录内容注入模型上下文';
});
`

/** 接收 iframe 内开关点击；仅接受当前 iframe 来源的固定类型消息。 */
export function observePanelFlowToggle(frame: HTMLIFrameElement, onToggle: () => void): () => void {
  const receive = (event: MessageEvent<unknown>) => {
    if (event.source !== frame.contentWindow || typeof event.data !== 'object' || event.data === null) return
    if (!('type' in event.data) || event.data.type !== 'yuanshu-panel-flow-toggle') return
    onToggle()
  }
  window.addEventListener('message', receive)
  return () => { window.removeEventListener('message', receive) }
}

/** 向 iframe 推送当前开关状态，iframe 重新加载时补发。 */
export function pushPanelFlowState(frame: HTMLIFrameElement, enabled: boolean): () => void {
  const update = () => {
    frame.contentWindow?.postMessage({ type: 'yuanshu-panel-flow-state', enabled }, '*')
  }
  frame.addEventListener('load', update)
  update()
  return () => { frame.removeEventListener('load', update) }
}

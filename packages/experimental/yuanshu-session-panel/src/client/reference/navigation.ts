/** 隔离面板导航消息：仅接受当前 iframe 的三种固定目标，不执行接口或任意 URL。 */
export const panelNavigationScript = `
document.querySelectorAll('.block .bh').forEach(function(header,index){
 const targets=['analysis','overview','risk'];
 if(!targets[index])return;
 header.setAttribute('role','button');header.setAttribute('tabindex','0');
 header.setAttribute('title','打开运营监控中心对应页面');header.style.cursor='pointer';
 const open=function(){parent.postMessage({type:'yuanshu-panel-navigate',target:targets[index]},'*');};
 header.addEventListener('click',open);
 header.addEventListener('keydown',function(event){if(event.key==='Enter'||event.key===' '){event.preventDefault();open();}});
});
`

/** 绑定来源校验，转发经过白名单验证的工作台内部导航事件。 */
export function observePanelNavigation(frame: HTMLIFrameElement): () => void {
  const receive = (event: MessageEvent<unknown>) => {
    if (event.source !== frame.contentWindow || typeof event.data !== 'object' || event.data === null) return
    if (!('type' in event.data) || event.data.type !== 'yuanshu-panel-navigate' || !('target' in event.data)) return
    const target = event.data.target
    if (target !== 'analysis' && target !== 'overview' && target !== 'risk') return
    window.dispatchEvent(new CustomEvent('yuanshu-operations-navigate', { detail: target }))
  }
  window.addEventListener('message', receive)
  return () => { window.removeEventListener('message', receive) }
}

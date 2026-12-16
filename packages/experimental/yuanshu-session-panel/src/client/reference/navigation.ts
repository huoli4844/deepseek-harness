/** 隔离面板导航消息：仅接受当前 iframe 的固定目标，不执行接口或任意 URL。 */
export const panelNavigationScript = `
function bindPanelAction(element, title, open, allowClick) {
 if (!element) return;
 element.setAttribute('role','button');
 element.setAttribute('tabindex','0');
 element.setAttribute('title',title);
 element.addEventListener('click',function(event){
   if (!allowClick || allowClick(event)) open();
 });
 element.addEventListener('keydown',function(event){
   if(event.key==='Enter'||event.key===' '){event.preventDefault();open();}
 });
}
const openOntology = function(){parent.postMessage({type:'yuanshu-panel-navigate',target:'ontology'},'*');};
const ontologyLabel = '打开企业本体图谱';
const ontologyCanvas = document.getElementById('onto3d');
ontologyCanvas?.setAttribute('aria-label',ontologyLabel);
bindPanelAction(ontologyCanvas,ontologyLabel,openOntology,function(event){
 return event.detail===0 || !NEB.wasDragged();
});
[document.getElementById('ontoFlowCount'),document.getElementById('ontoFlowLeg')].forEach(function(element){
 bindPanelAction(element,ontologyLabel,openOntology);
});
document.querySelectorAll('.block .bh').forEach(function(header,index){
 if(index===0) { header.style.cursor='pointer';bindPanelAction(header,ontologyLabel,openOntology);return; }
 const target=['overview','risk'][index-1];
 if(!target)return;
 header.style.cursor='pointer';
 bindPanelAction(header,'打开运营监控中心对应页面',function(){
   parent.postMessage({type:'yuanshu-panel-navigate',target:target},'*');
 });
});
`

/** 绑定来源校验，打开本体弹窗或转发白名单内的工作台导航事件。 */
export function observePanelNavigation(frame: HTMLIFrameElement, openOntology: () => void): () => void {
  const receive = (event: MessageEvent<unknown>) => {
    if (event.source !== frame.contentWindow || typeof event.data !== 'object' || event.data === null) return
    if (!('type' in event.data) || event.data.type !== 'yuanshu-panel-navigate' || !('target' in event.data)) return
    const target = event.data.target
    if (target === 'ontology') { openOntology(); return }
    if (target !== 'overview' && target !== 'risk') return
    window.dispatchEvent(new CustomEvent('yuanshu-operations-navigate', { detail: target }))
  }
  window.addEventListener('message', receive)
  return () => { window.removeEventListener('message', receive) }
}

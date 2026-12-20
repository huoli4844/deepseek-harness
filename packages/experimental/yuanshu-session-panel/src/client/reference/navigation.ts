/** 隔离面板导航消息：仅接受当前 iframe 的固定目标，不执行接口或任意 URL。 */
import { defaultSessionPanelText, type SessionPanelText } from '../locales.ts'

/**
 * 生成隔离面板导航脚本，无障碍标签按当前语言注入。
 * @param t - 文案翻译函数。
 * @returns 可在隔离 iframe 中执行的脚本。
 */
export function panelNavigationScriptFor(t: SessionPanelText): string {
  const text = {
    openOntologyGraph: t('reference.nav.openOntologyGraph'),
    openMonitorPage: t('reference.nav.openMonitorPage'),
  }
  return `
const PANEL_NAV_TEXT = ${JSON.stringify(text)};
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
const ontologyLabel = PANEL_NAV_TEXT.openOntologyGraph;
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
 bindPanelAction(header,PANEL_NAV_TEXT.openMonitorPage,function(){
   parent.postMessage({type:'yuanshu-panel-navigate',target:target},'*');
 });
});
`
}

/** 默认中文导航脚本。 */
export const panelNavigationScript = panelNavigationScriptFor(defaultSessionPanelText)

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

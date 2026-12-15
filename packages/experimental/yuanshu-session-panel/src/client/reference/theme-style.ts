/** 宿主风格覆盖：保留原型内容和三维结构，只替换字体、主题色和控件外观。 */
export const themeStyle = `
body{font-family:var(--sans);font-size:var(--panel-font-size,13px);background:var(--bg)}
.aside{background:var(--panel2)}
.aside-h b,.bh b,.mst b,.kpi .v{font-weight:500}
.aside-h b{font-size:13px}.bh,.bh b{font-size:12px}
.block{box-shadow:none;border-radius:var(--panel-radius);background:var(--panel)}
.kpi,.mst{background:var(--panel2);border-radius:var(--control-radius)}
.onto3d{background:var(--panel2);border-color:var(--line);border-radius:var(--control-radius)}
.onto-meta span,.ent,.ent.more{background:var(--violet-soft);border-color:var(--line);color:var(--muted)}
.path{background:var(--panel2);color:var(--muted)}
.rk:hover{background:var(--blue-soft)}.rk+.rk,.sig+.sig{border-color:var(--line)}
.rk-t{color:var(--text2)}.rk-d,.kpi .sub{color:var(--faint)}
.rk-btn{background:var(--blue-soft);color:var(--blue);border-color:var(--line)}
.rk-btn:hover{background:var(--panel2);border-color:var(--line2)}
.rk-d b{color:var(--blue)}.rk-g.h{background:var(--red-soft);color:var(--red)}
.rk-g.m{background:var(--amber-soft);color:var(--amber)}
.kpi .bar{background:var(--line)}.kpi .v.flash{color:var(--blue)}
.onto-meta span,.onto-leg,.ent,.bh .badge,.kpi .lb,.kpi .sub,.rk-d,.rk-g,.rk-btn,.k-foot{font-size:11px}
.onto-meta span,.ent,.path,.mrow .ms,.tool .ty,.kpi .v,.k-foot,.sig time,.bh .badge{font-family:var(--sans)}
.kpi .v{font-size:13px}.onto-meta{gap:4px}.onto-live{min-height:40px}
.bh .ic.v,.bh .ic.b{background:var(--blue-soft);color:var(--blue)}
.bh .ic.t{background:var(--teal-soft);color:var(--teal)}
::-webkit-scrollbar-thumb{background:var(--line2)}
`

/** iframe 只接受父窗口的外观消息；不接受 HTML、脚本或业务动作。 */
export const themeScript = `
window.addEventListener('message',function(event){
 if(event.source!==parent||!event.data||event.data.type!=='yuanshu-panel-theme')return;
 const values=event.data.values;
 if(!values||typeof values!=='object')return;
 for(const key of Object.keys(values)){
  if(/^--[a-z0-9-]+$/.test(key)&&typeof values[key]==='string')document.documentElement.style.setProperty(key,values[key]);
 }
});
`

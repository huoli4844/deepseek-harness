/** 用户提供的右栏原型内容；仅展示面板，不调用后台。 */
import { defaultSessionPanelText, type SessionPanelText } from '../locales.ts'

/**
 * 生成隔离面板 HTML，文本按当前语言填充。
 * @param t - 文案翻译函数。
 * @returns 面板主体 HTML。
 */
const RISK_ROWS = [
  { title: 'reference.markup.risk.1.title', advice: 'reference.markup.risk.1.advice', ask: 'reference.markup.risk.1.ask' },
  { title: 'reference.markup.risk.2.title', advice: 'reference.markup.risk.2.advice', ask: 'reference.markup.risk.2.ask' },
  { title: 'reference.markup.risk.3.title', advice: 'reference.markup.risk.3.advice', ask: 'reference.markup.risk.3.ask' },
  { title: 'reference.markup.risk.4.title', advice: 'reference.markup.risk.4.advice', ask: 'reference.markup.risk.4.ask' },
] as const

export function referenceMarkupFor(t: SessionPanelText): string {
  const item = (row: typeof RISK_ROWS[number], color: string, level: 'high' | 'medium') => `          <div class="rk">
            <i class="lv" style="background:${color}"></i>
            <div class="rk-b">
              <div class="rk-t">${t(row.title)}<span class="rk-g ${level === 'high' ? 'h' : 'm'}">${t(level === 'high' ? 'reference.markup.risk.high' : 'reference.markup.risk.medium')}</span></div>
              <div class="rk-d"><b>${t('reference.markup.risk.suggestion')}</b>${t(row.advice)}</div>
            </div>
            <button class="rk-btn" data-ask="${t(row.ask)}">${t('reference.markup.risk.action')}</button>
          </div>`
  return `  <aside class="aside">
    <div class="aside-h">
      <b>${t('reference.markup.statusTitle')}</b>
      <span class="live"><i class="dot on"></i><span id="liveTxt">${t('session.status.idle')}</span></span>
    </div>
    <div id="prototype-action" role="status"></div><div class="aside-scroll">

      <div class="block">
        <div class="bh"><span class="ic v"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="6" r="2.4"/><circle cx="6" cy="17" r="2.4"/><circle cx="18" cy="17" r="2.4"/><path d="M10.5 8 7.5 14.8M13.5 8l3 6.8M8.4 17h7.2"/></svg></span>
          <b>${t('reference.markup.ontologyTitle')}</b><span class="badge" id="ontoCount">—</span><button type="button" class="flow-toggle" id="flowToggle" data-flow-enabled="false" data-flow-toggle="true" aria-pressed="false" title="${t('reference.markup.openOntologyTitle')}">${t('reference.markup.openOntology')}</button></div>
        <div class="bb">
          <div class="onto-meta"><span id="ontoVer">v1.1.17</span><span>OWL-S 1.1</span><span id="ontoFlowCount">${t('reference.markup.flowCount', { count: '—' })}</span></div>
          <div class="onto-leg"><span style="color:#2f6bff">${t('reference.markup.legend.management')}</span><span style="color:#7c5cff">${t('reference.markup.legend.support')}</span><span style="color:#0ea5a4">${t('reference.markup.legend.customer')}</span><span id="ontoFlowLeg" style="color:#98a2b3">${t('reference.markup.flowLegend', { count: '—' })}</span></div>
          <canvas class="onto3d" id="onto3d"></canvas>
          <div class="onto-live">
            <div class="onto-hits" id="ontoHits"></div>
            <div class="ent-list" id="entList"><span class="ent more">${t('reference.markup.waiting')}</span></div>
            <div class="paths" id="pathList"></div>
          </div>
        </div>
      </div>

      <div class="block">
        <div class="bh"><span class="ic t"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M4 19V9M10 19V5M16 19v-7M22 19H2"/></svg></span>
          <b>${t('reference.markup.kpiTitle')}</b><span class="badge" id="kpiTime">${t('reference.markup.live')}</span></div>
        <div class="bb">
          <div class="kpis">
            <div class="kpi">
              <div class="lb">${t('reference.markup.kpi.annualRevenue')}</div>
              <div class="v" id="kv1">9.82<em>${t('reference.markup.kpi.annualRevenueUnit')}</em></div>
              <div class="bar"><i id="kb1" style="width:82%;background:linear-gradient(90deg,#5b8cff,#2f6bff)"></i></div>
              <div class="sub">${t('reference.markup.kpi.annualRevenueSub')}</div>
            </div>
            <div class="kpi">
              <div class="lb">${t('reference.markup.kpi.grossMargin')}</div>
              <div class="v" id="kv2">17.7<em>%</em></div>
              <div class="bar"><i id="kb2" style="width:71%;background:linear-gradient(90deg,#ffc470,#e08a00)"></i></div>
              <div class="sub">${t('reference.markup.kpi.grossMarginSub')}</div>
            </div>
            <div class="kpi">
              <div class="lb">${t('reference.markup.kpi.delivery')}</div>
              <div class="v" id="kv3">93.0<em>%</em></div>
              <div class="bar"><i id="kb3" style="width:93%;background:linear-gradient(90deg,#4fd1a5,#12a150)"></i></div>
              <div class="sub">${t('reference.markup.kpi.deliverySub')}</div>
            </div>
            <div class="kpi">
              <div class="lb">${t('reference.markup.kpi.overdue')}</div>
              <div class="v" id="kv4">1,410<em>${t('reference.markup.kpi.overdueUnit')}</em></div>
              <div class="bar"><i id="kb4" style="width:58%;background:linear-gradient(90deg,#ff9d8a,#e5484d)"></i></div>
              <div class="sub">${t('reference.markup.kpi.overdueSub')}</div>
            </div>
          </div>
        </div>
      </div>

      <div class="block">
        <div class="bh"><span class="ic" style="background:var(--red-soft);color:#d93a3f"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 3 2.5 20h19z"/><path d="M12 9v5M12 17.4v.2"/></svg></span>
          <b>${t('reference.markup.riskTitle')}</b><span class="badge">${t('reference.markup.riskCount')}</span></div>
        <div class="bb" style="padding:5px 6px 6px">
${item(RISK_ROWS[0], '#e5484d', 'high')}
${item(RISK_ROWS[1], '#e5484d', 'high')}
${item(RISK_ROWS[2], '#e08a00', 'medium')}
${item(RISK_ROWS[3], '#e08a00', 'medium')}
        </div>
      </div>
    </div>
  </aside>`
}

/** 默认中文面板主体 HTML。 */
export const referenceMarkup = referenceMarkupFor(defaultSessionPanelText)

/** 业务流程图谱 SVG 样式：全部颜色来自宿主主题令牌，导出时把变量替换为计算值。 */
export const FLOW_MAP_STYLES = `
.dsh-flow-map { font-family: inherit; user-select: none; }
.dsh-flow-map text { font-family: inherit; }
.dsh-flow-card { cursor: grab; outline: none; }
.dsh-flow-card:active { cursor: grabbing; }
.dsh-flow-card:focus-visible .dsh-flow-card-bg { stroke: var(--dsw-alias-state-info-primary); stroke-width: 2; }
.dsh-flow-card-bg { fill: var(--dsw-alias-bg-primary); stroke: var(--dsw-alias-border-l2); stroke-width: 1;
  filter: drop-shadow(0 2px 6px color-mix(in srgb, var(--dsw-alias-label-primary) 8%, transparent)); }
.dsh-flow-card-active .dsh-flow-card-bg { stroke: var(--dsw-alias-state-info-primary); stroke-width: 2; }
.dsh-flow-icon-bg { fill: var(--dsw-alias-bg-brand-subtlest); }
.dsh-flow-card-active .dsh-flow-icon-bg { fill: var(--dsw-alias-state-info-primary); }
.dsh-flow-icon { fill: none; stroke: var(--dsw-alias-state-info-primary); stroke-width: 2.1; stroke-linecap: round; stroke-linejoin: round; }
.dsh-flow-card-active .dsh-flow-icon { stroke: var(--dsw-alias-label-primary-inverted); }
.dsh-flow-title { fill: var(--dsw-alias-label-primary); font-size: 16px; font-weight: 600; }
.dsh-flow-caption { fill: var(--dsw-alias-state-info-primary); font-size: 13px; font-weight: 500; }
.dsh-flow-dot { fill: var(--dsw-alias-state-info-primary); }
.dsh-flow-edge { fill: none; stroke: var(--dsw-alias-label-tertiary); stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
.dsh-flow-edge-active { stroke: var(--dsw-alias-state-info-primary); stroke-width: 1.7; }
.dsh-flow-arrow { fill: var(--dsw-alias-label-tertiary); }
.dsh-flow-arrow-active { fill: var(--dsw-alias-state-info-primary); }
.dsh-flow-leader { fill: none; stroke: var(--dsw-alias-label-tertiary); stroke-width: 1; stroke-dasharray: 2 3; opacity: .6; }
.dsh-flow-label-bg { fill: var(--dsw-alias-bg-primary); stroke: var(--dsw-alias-border-l2); stroke-width: 1; }
.dsh-flow-label-bg-active { stroke: var(--dsw-alias-state-info-primary); }
.dsh-flow-label-text { fill: var(--dsw-alias-label-primary); font-size: 12px; font-weight: 500; }
.dsh-flow-label-text-active { fill: var(--dsw-alias-state-info-primary); font-weight: 600; }
`

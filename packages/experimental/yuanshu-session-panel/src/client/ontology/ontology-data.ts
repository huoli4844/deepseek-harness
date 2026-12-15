/** 单独打包 OWL 投影，让运行面板首次打开图谱时才读取数据。 */
export { default } from './enterprise-graph.json' with { type: 'json' }

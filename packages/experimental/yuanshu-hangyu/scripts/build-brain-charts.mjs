/** 将共享 ChartView 及其依赖打包为沙箱演示本地资源；不复制图表实现，不访问生产服务。 */
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))
const compiler = fileURLToPath(new URL('../../../../node_modules/.bin/esbuild', import.meta.url))
execFileSync(compiler, ['src/client/brain-chart-entry.tsx', '--outfile=demo/brain/brain-charts.js',
  '--bundle', '--format=iife', '--platform=browser', '--target=es2022', '--jsx=automatic',
  '--minify', '--legal-comments=eof', '--define:process.env.NODE_ENV="production"', '--loader:.css=local-css'],
{ cwd: root, stdio: 'inherit' })

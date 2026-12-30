/** 原生数据同步设置容器：可见时读取连接快照，复用宿主检测动作，不新增后台连接。 */
import { useCallback, useEffect, useRef, useState } from 'react'
import type { WorkbenchT } from '../page-api.ts'
import { fetchIntegrationStatus, testIntegration,
  type IntegrationSnapshot, type IntegrationTarget, type IntegrationTestTarget } from '../integration-api.ts'
import { requestMcpAuthorization } from '../../modules/business-forms/source.ts'
import { IntegrationStatusDialog } from '../IntegrationStatusDialog.tsx'
import { IntegrationCatalogDialog } from '../IntegrationCatalogDialog.tsx'
const close = () => {}
/** 状态、测试失败和目录详情保留在设置正文中，不额外打开状态弹窗。 */
export function DataSyncSettings({ t }: { readonly t: WorkbenchT }) {
  const [snapshot, setSnapshot] = useState<IntegrationSnapshot | null>(null)
  const [failed, setFailed] = useState(false)
  const [testing, setTesting] = useState<IntegrationTestTarget | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [details, setDetails] = useState<IntegrationTarget | null>(null)
  const locked = useRef(false)
  const mounted = useRef(false)
  const version = useRef(0)
  useEffect(() => {
    mounted.current = true
    const read = async (attempt = 0) => {
      if (locked.current) return
      const current = ++version.current
      try {
        const next = await fetchIntegrationStatus()
        if (mounted.current && current === version.current) { setSnapshot(next); setFailed(false) }
        // 切换账号或授权失效后，用当前登录令牌重新上报并由宿主静默授权，再轮询连接状态。
        if (attempt < 6 && !next.knowledge.connected) {
          if (attempt === 0) await requestMcpAuthorization()
          await new Promise<void>((resolve) => { setTimeout(resolve, 600) })
          if (mounted.current && current === version.current) void read(attempt + 1)
          return
        }
        // 新账号重新连通后刷新一次工具目录，避免继续使用上一账号的缓存定义。
        if (attempt > 0 && next.knowledge.connected) {
          const synced = await testIntegration('knowledge', true)
          if (mounted.current && current === version.current) { setSnapshot(synced); setFailed(false) }
        }
      } catch { if (mounted.current && current === version.current) setFailed(true) }
    }
    void read()
    const timer = setInterval(() => { void read() }, 60_000)
    return () => { mounted.current = false; version.current++; clearInterval(timer) }
  }, [])
  const test = useCallback((target: IntegrationTestTarget, sync = false) => {
    if (locked.current) return
    locked.current = true; version.current++
    setTesting(target); setSyncing(sync); setFailed(false)
    void testIntegration(target, sync).then((next) => {
      if (mounted.current) setSnapshot(next)
    }).catch(() => { if (mounted.current) setFailed(true) }).finally(() => {
      locked.current = false
      if (mounted.current) { setTesting(null); setSyncing(false) }
    })
  }, [])
  const closeDetails = useCallback(() => { setDetails(null) }, [])
  return <>
    <IntegrationStatusDialog embedded open onClose={close} t={t} snapshot={snapshot}
      testing={testing} syncing={syncing} failed={failed} onTest={test} onDetails={setDetails} />
    <IntegrationCatalogDialog target={details} onClose={closeDetails} t={t} />
  </>
}

/** 验证自动同步的串行性、失败保留和未知新增回执恢复，不访问真实后台。 */
import { afterEach, expect, it, vi } from 'vitest'
import { ConfigurationSync } from '../src/client/modules/personal-config/sync.ts'
import { parseConfiguration } from '../src/client/modules/personal-config/viewmodel.ts'
import type { PersonalConfiguration } from '../src/client/modules/personal-config/model.ts'
const config: PersonalConfiguration = {
  schemaVersion: 1, appearance: { theme: 'light', textSize: 'normal' },
  assistant: { placement: 'embedded', closeOnKnowledge: false, hideOnLeave: false, openOnEdge: false },
  personalPages: [], skills: [{ name: 'yuanshu-api-query', modelInvocable: true }], agents: [{ id: 'yuanshu', isDefault: true }],
}
afterEach(() => { vi.useRealTimers() })
function source() {
  return { same: () => true, load: vi.fn(async (): Promise<{ id?: string; config?: PersonalConfiguration }> => ({})),
    save: vi.fn(async (_id: string | undefined, _config: PersonalConfiguration) => '1'),
    pending: vi.fn((): PersonalConfiguration | undefined => undefined), cache: vi.fn() }
}
it('首次加载不覆盖云端，快速修改合并为最后一个配置后提交', async () => {
  vi.useFakeTimers()
  const io = source(); io.load.mockResolvedValue({ id: '8', config: { ...config, appearance: { theme: 'dark', textSize: 'large' } } })
  const sync = new ConfigurationSync(io, vi.fn())
  expect((await sync.start(config)).appearance.theme).toBe('dark')
  expect(io.save).not.toHaveBeenCalled()
  sync.update(config)
  const latest = { ...config, appearance: { ...config.appearance, textSize: 'small' as const } }
  sync.update(latest)
  await vi.advanceTimersByTimeAsync(600)
  expect(io.save).toHaveBeenCalledExactlyOnceWith('8', latest)
  expect(io.cache).toHaveBeenLastCalledWith(undefined)
  sync.stop()
})
it('新建结果不确定时先查询原记录再 PUT，不盲目重复 POST', async () => {
  const io = source(); io.save.mockRejectedValueOnce(new Error('网络中断'))
  const changed = vi.fn(); const sync = new ConfigurationSync(io, changed)
  await sync.start(config); sync.update(config); await sync.flush()
  expect(changed).toHaveBeenLastCalledWith(config, { phase: 'error', message: '网络中断' })
  expect(io.cache).toHaveBeenCalledWith(config)
  io.load.mockResolvedValue({ id: '23', config })
  await sync.flush()
  expect(io.save.mock.calls[1]?.[0]).toBe('23')
  sync.stop()
})
it('在途修改不被旧回执覆盖，卸载后不能再保存', async () => {
  const io = source(); const release = Promise.withResolvers<string>()
  io.save.mockImplementationOnce(async () => release.promise)
  const sync = new ConfigurationSync(io, vi.fn()); await sync.start(config); sync.update(config)
  const saving = sync.flush()
  const latest = { ...config, appearance: { ...config.appearance, theme: 'dark' as const } }
  sync.update(latest); release.resolve('2'); await saving
  expect(io.save.mock.calls[1]).toEqual(['2', latest])
  sync.stop(); sync.update(config); await sync.flush()
  expect(io.save).toHaveBeenCalledTimes(2)
})
it('恢复本地待同步内容，拒绝非法版本、主题和个人页', async () => {
  const io = source(); io.pending.mockReturnValue(config)
  const sync = new ConfigurationSync(io, vi.fn())
  expect(await sync.start(config)).toEqual(config)
  expect(parseConfiguration(config)).toEqual(config)
  expect(parseConfiguration({ ...config, schemaVersion: 99 })).toBeUndefined()
  expect(parseConfiguration({ ...config, personalPages: [{}] })).toBeUndefined()
  expect(parseConfiguration({ ...config, appearance: { theme: 'bad', textSize: 'normal' } })).toBeUndefined()
  sync.stop()
})

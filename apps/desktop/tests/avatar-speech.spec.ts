/** 本机中文合成冒烟，只验证内存中的音频，不播放声音。 */
import { expect, it } from 'vitest'
import { createAvatarSpeech } from '../src/avatar-speech.ts'

it('不合成空白或超长输入', async () => {
  const speech = createAvatarSpeech()
  expect(await speech.synthesize(' ')).toBeNull()
  expect(await speech.synthesize('你'.repeat(257))).toBeNull()
})

it.runIf(process.platform === 'darwin')('取消旧句并生成下一句的本地音频', async () => {
  const speech = createAvatarSpeech()
  const first = speech.synthesize('第一句，打断后不播放。')
  speech.cancel()
  expect(await first).toBeNull()
  const audio = await speech.synthesize('你好，今天下午三点开会。')
  expect(Buffer.from(audio ?? []).subarray(0, 4).toString()).toBe('RIFF')
  expect(audio?.length).toBeGreaterThan(1000)
})

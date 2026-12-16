/** 立绘与 VRM 共用形象音色，缺少桌面音频桥时按系统可用音色回退。 */
import type { BrowserVoiceProfile } from '@deepseek-ai/dsh-yuanshu-voice-runtime/client'

/** 形象标识对应系统普通话音色的匹配条件与语速音高。 */
export function browserProfile(id: string): BrowserVoiceProfile {
  switch (id) {
    case 'male-cartoon': return { name: /Eddy|Yunxi/iu, index: 2, rate: 1.04, pitch: 1.06 }
    case 'male-realistic': return { name: /Reed|Yunyang|Kangkang/iu, index: 1, rate: 0.93, pitch: 0.91 }
    case 'female-classic': return { name: /Flo|Xiaoyi/iu, index: 3, rate: 0.96, pitch: 1.05 }
    default: return { name: /Tingting|婷婷|Xiaoxiao/iu, index: 0, rate: 0.99, pitch: 1 }
  }
}

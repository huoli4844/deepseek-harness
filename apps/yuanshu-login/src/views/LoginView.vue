<template>
  <main class="login-wrapper" :class="themeClass">
    <login-star-field />

    <div class="login-topbar">
      <div class="login-topbar__brand">
        <img v-if="systemIconSrc !== '' && !iconFailed" class="login-topbar__icon"
          :src="systemIconSrc" :alt="brandName" @error="iconFailed = true" />
        <span v-else class="login-topbar__mark">元</span>
        <span class="login-topbar__name">{{ brandName }}</span>
      </div>
      <div class="login-topbar__actions">
        <t-button theme="default" shape="square" variant="text" :aria-label="isDark ? '切换浅色主题' : '切换深色主题'" @click="toggleTheme">
          <template #icon><t-icon :name="isDark ? 'sunny' : 'moon'" /></template>
        </t-button>
      </div>
    </div>

    <main class="login-main">
      <div class="login-hero">
        <p class="login-hero__tag">{{ oem.login_tag || '数据 · 知识 · Agent · 流程协同' }}</p>
        <h2>{{ oem.login_title || '智能业务协作平台' }}</h2>
      </div>

      <div class="login-card">
        <div class="login-card__visual">
          <div class="login-card__visual-label">{{ brandName }}</div>
          <login-carousel :slides="slides" />
        </div>

        <section class="login-panel" aria-labelledby="login-title">
          <div class="title-container">
            <p id="login-title" class="title-container__eyebrow">登录</p>
            <div class="sub-title">使用元枢账号进入业务工作台</div>
          </div>

          <login-form />
        </section>
      </div>
    </main>

    <footer class="login-footer">
      <div class="copyright">{{ oem.copyright_text || '© 元枢平台' }}</div>
    </footer>
  </main>
</template>

<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

import { fetchOemPublicConfig, normalizeSlides, resolveSystemIcon, type OemPublicConfig } from '@/api/oem-config'
import { publicHttp } from '@/api/http'
import LoginCarousel from './login/components/LoginCarousel.vue'
import LoginForm from './login/components/LoginForm.vue'
import LoginStarField from './login/components/LoginStarField.vue'

const THEME_KEY = 'yuanshu-login-theme-mode'
const DEFAULT_BRAND = '元枢业务工作台'

const themeMode = ref<'light' | 'dark'>(
  localStorage.getItem(THEME_KEY) === 'dark' ? 'dark' : 'light',
)
const isDark = computed(() => themeMode.value === 'dark')
const themeClass = computed(() => themeMode.value)

document.documentElement.setAttribute('theme-mode', themeMode.value === 'dark' ? 'dark' : '')

function toggleTheme() {
  themeMode.value = themeMode.value === 'dark' ? 'light' : 'dark'
  localStorage.setItem(THEME_KEY, themeMode.value)
  document.documentElement.setAttribute('theme-mode', themeMode.value === 'dark' ? 'dark' : '')
}

// 登录页文案与轮播来自后台公开配置；接口不可用时回退本地默认值，不阻塞登录。
const route = useRoute()
const oem = ref<OemPublicConfig>({})
const iconFailed = ref(false)
const apiOrigin = ((window as unknown as { __YUANSHU_API_URL__?: string }).__YUANSHU_API_URL__
  || import.meta.env.VITE_API_URL || 'https://8-148-158-251.sslip.io').replace(/\/+$/, '')
const tenantCode = computed(() => (typeof route.query.tenant_code === 'string' ? route.query.tenant_code.trim() : ''))
const brandName = computed(() => oem.value.system_name?.trim() || DEFAULT_BRAND)
const slides = computed(() => normalizeSlides(oem.value.carousels))
const systemIconSrc = computed(() => resolveSystemIcon(oem.value.system_icon, tenantCode.value, apiOrigin))

let loadSeq = 0
// 登录页可能早于宿主同源 API 代理就绪，失败时短暂重试，避免回退到单页兜底后不再刷新轮播。
const OEM_RETRY_DELAYS_MS = [400, 800, 1600, 3200] as const

async function loadOem() {
  const seq = ++loadSeq
  iconFailed.value = false
  for (let attempt = 0; attempt <= OEM_RETRY_DELAYS_MS.length; attempt += 1) {
    try {
      const data = await fetchOemPublicConfig(publicHttp.get.bind(publicHttp), tenantCode.value)
      if (seq !== loadSeq) return
      oem.value = data
      if (data.system_name) document.title = data.system_name
      return
    } catch (error) {
      if (seq !== loadSeq) return
      const delay = OEM_RETRY_DELAYS_MS[attempt]
      if (delay === undefined) {
        console.warn('[OEM] 后端接口不可用，使用本地默认值', error)
        oem.value = {}
        return
      }
      await new Promise<void>((resolve) => { window.setTimeout(resolve, delay) })
      if (seq !== loadSeq) return
    }
  }
}

watch(tenantCode, () => { void loadOem() }, { immediate: true })
onBeforeUnmount(() => { loadSeq += 1 })
</script>

<style lang="less" scoped>
.login-wrapper {
  --login-rail: #173d34;
  --login-rail-ink: #f4f7f2;
  --login-rail-muted: rgb(244 247 242 / 66%);
  --login-rule: rgb(31 61 51 / 13%);

  position: relative;
  display: flex;
  min-height: 100dvh;
  flex-direction: column;
  overflow-x: hidden;
  overflow-y: auto;
  background: #eef3ef;
  color: var(--td-text-color-primary);

  &.dark {
    --login-rail: #0a1d18;
    --login-rule: rgb(255 255 255 / 10%);

    background: #0d211c;

    .login-card,
    .login-panel {
      background: #152d27;
    }

    .login-card {
      border-color: rgb(255 255 255 / 10%);
      box-shadow: 0 24px 56px rgb(0 0 0 / 45%);
    }

    :deep(.t-input) {
      background: #102b24;
    }

    :deep(.login-field__label) {
      color: var(--td-text-color-primary);
    }
  }
}

.login-topbar {
  position: relative;
  z-index: 3;
  display: flex;
  align-items: center;
  justify-content: space-between;
  width: min(calc(100% - 96px), 1240px);
  margin: 0 auto;
  /* Desktop window: drop the bar below the traffic lights and let the bar
     drag the window; its controls stay clickable. */
  padding-top: calc(24px + var(--dsh-frame-top-clearance, 0px));
  -webkit-app-region: drag;
}

.login-topbar__actions :deep(.t-button) {
  -webkit-app-region: no-drag;
}

/* Full-width drag strip across the very top so the corners outside the
   centered topbar drag the window too. */
.login-wrapper::before {
  content: '';
  position: absolute;
  top: 0;
  right: 0;
  left: 0;
  height: var(--dsh-frame-top-clearance, 0px);
  z-index: 4;
  -webkit-app-region: drag;
}

.login-topbar__brand {
  display: flex;
  align-items: center;
  gap: 10px;
}

.login-topbar__icon {
  width: 32px;
  height: 32px;
  border-radius: 6px;
  object-fit: contain;
}

.login-topbar__mark {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 32px;
  height: 32px;
  border-radius: 8px;
  background: var(--login-rail);
  color: var(--login-rail-ink);
  font-size: 16px;
  font-weight: 700;
  line-height: 1;
}

.login-topbar__name {
  color: var(--td-text-color-primary);
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.5px;
  line-height: 1;
}

.login-topbar__actions {
  display: flex;
  align-items: center;
  gap: 12px;
}

.login-main {
  position: relative;
  z-index: 3;
  display: flex;
  flex: 1;
  min-height: 0;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  width: min(calc(100% - 96px), 1120px);
  gap: 18px;
  margin: 0 auto;
  padding: 16px 0 48px;
}

.login-hero {
  width: 100%;
  text-align: left;

  &__tag {
    display: inline-block;
    margin: 0 0 8px;
    color: var(--td-brand-color);
    font-size: 12px;
    font-weight: 600;
    letter-spacing: 0.08em;
    line-height: 20px;
  }

  h2 {
    margin: 0;
    color: var(--td-text-color-primary);
    font-size: 28px;
    font-weight: 800;
    letter-spacing: 0.02em;
    line-height: 38px;
  }
}

.login-card {
  display: flex;
  width: 100%;
  min-height: 560px;
  align-items: stretch;
  border: 1px solid var(--login-rule);
  border-radius: 18px;
  background: var(--td-bg-color-container);
  overflow: hidden;
  box-shadow: 0 24px 56px rgb(23 61 52 / 13%);
}

.login-card__visual {
  position: relative;
  display: flex;
  width: 52%;
  min-width: 0;
  flex-direction: column;
  background: var(--login-rail);
  overflow: hidden;

  &::after {
    content: '';
    position: absolute;
    inset: 0;
    pointer-events: none;
    border: 1px solid rgb(255 255 255 / 10%);
    border-radius: inherit;
  }
}

.login-card__visual-label {
  position: absolute;
  z-index: 2;
  top: 26px;
  left: 32px;
  color: rgb(244 247 242 / 56%);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.12em;
  text-transform: uppercase;
}


.login-panel {
  display: flex;
  width: 48%;
  flex-direction: column;
  justify-content: center;
  padding: 40px 56px 32px;
  background: var(--td-bg-color-container);
}

.title-container {
  margin-bottom: 24px;

  &__eyebrow {
    margin: 0;
    color: var(--td-text-color-primary);
    font-size: 30px;
    font-weight: 700;
    letter-spacing: 0;
    line-height: 40px;
  }

  .sub-title {
    margin-top: 8px;
    color: var(--td-text-color-secondary);
    font-size: 14px;
    line-height: 22px;
  }
}

.login-footer {
  position: relative;
  z-index: 3;
  flex: 0 0 auto;
  width: min(calc(100% - 96px), 1120px);
  margin: 0 auto;
  text-align: center;
}

.copyright {
  width: 100%;
  padding: 2px 0 6px;
  color: var(--td-text-color-secondary);
  font-size: 14px;
  line-height: 22px;
  text-align: center;
}

@media screen and (max-height: 720px) {
  .login-card {
    min-height: 480px;
  }

  .login-main {
    padding-bottom: 24px;
  }

  .copyright {
    display: none;
  }
}

@media screen and (max-height: 720px) and (max-width: 1080px) {
  .login-card__visual {
    display: none;
  }
}

@media (width <= 1080px) {
  .login-card {
    flex-direction: column;
    max-width: 440px;
    min-height: 0;
  }

  .login-hero {
    max-width: 440px;
  }

  .login-card__visual {
    display: none;
  }

  .login-panel {
    width: 100%;
    padding: 28px 24px;
  }
}

@media (width <= 900px) {
  .login-topbar,
  .login-main,
  .login-footer {
    width: calc(100% - 48px);
  }

  .login-panel {
    padding: 24px 20px;
  }
}

@media (width <= 760px) {
  .login-hero h2 {
    font-size: 24px;
    line-height: 32px;
  }

  .title-container__eyebrow {
    font-size: 24px;
    line-height: 32px;
  }
}
</style>

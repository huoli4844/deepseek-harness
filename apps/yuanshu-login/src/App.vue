<template>
  <t-config-provider :global-config="componentsLocale">
    <router-view />
  </t-config-provider>
</template>

<script setup lang="ts">
import { computed, onMounted } from 'vue'
import enConfig from 'tdesign-vue-next/es/locale/en_US'
import zhConfig from 'tdesign-vue-next/es/locale/zh_CN'
import { loginLocale } from '@/i18n'

const componentsLocale = computed(() => (loginLocale.value === 'zh' ? zhConfig : enConfig))

onMounted(() => {
  // Apply theme from stored preference
  const mode = localStorage.getItem('yuanshu-login-theme-mode') || 'light'
  document.documentElement.setAttribute('theme-mode', mode === 'dark' ? 'dark' : '')
})
</script>

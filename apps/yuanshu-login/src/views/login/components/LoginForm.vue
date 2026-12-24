<template>
  <t-form
    ref="form"
    class="login-form"
    :data="formData"
    :rules="FORM_RULES"
    label-width="0"
    @submit="onSubmit"
  >
    <div v-if="authorizedTenants.length" class="login-field">
      <label class="login-field__label" for="active-tenant">进入租户</label>
      <select id="active-tenant" v-model="activeTenant" class="login-tenant-select" :disabled="submitting">
        <option :value="undefined" disabled>请选择要进入的租户</option>
        <option v-for="tenant in authorizedTenants" :key="tenant.id" :value="tenant.id">{{ tenant.name }}</option>
      </select>
      <t-button type="button" theme="primary" class="login-tenant-action" :disabled="activeTenant === undefined" :loading="submitting" @click="enterTenant">进入工作台</t-button>
    </div>
    <template v-else>
    <div class="login-field">
      <label class="login-field__label" for="login-tenant">租户</label>
      <t-form-item name="tenantCode">
        <select id="login-tenant" :value="formData.tenantCode" class="login-tenant-select" :disabled="tenantLoading || submitting || showTotpDialog"
          @change="selectLoginTenant">
          <option value="" :disabled="tenantLoading">{{ tenantLoading ? '正在加载租户…' : '平台账号（登录后选择租户）' }}</option>
          <option v-for="tenant in tenants" :key="tenant.code" :value="tenant.code">{{ tenant.name }}</option>
        </select>
        <t-button v-if="tenantError" variant="text" @click="loadTenants">租户列表加载失败，点击重试</t-button>
      </t-form-item>
    </div>
    <div class="login-field">
      <label class="login-field__label" for="login-account">账号</label>
      <t-form-item name="account">
        <t-auto-complete
          v-model="formData.account"
          size="large"
          class="login-account-picker"
          :disabled="submitting || showTotpDialog || tenantLoading"
          :options="accountOptions"
          :filter="filterAccount"
          :input-props="{ id: 'login-account', autocomplete: 'username' }"
          placeholder="请输入或选择账号"
          clearable
          @select="selectRememberedAccount"
        >
          <template #prefix-icon><t-icon name="user" /></template>
          <template #suffix-icon><t-icon name="chevron-down" /></template>
        </t-auto-complete>
      </t-form-item>
    </div>

    <div class="login-field">
      <label class="login-field__label" for="login-password">密码</label>
      <t-form-item name="password">
        <t-input
          id="login-password"
          v-model="formData.password"
          size="large"
          :disabled="submitting || showTotpDialog"
          autocomplete="current-password"
          :type="showPsw ? 'text' : 'password'"
          placeholder="请输入登录密码"
        >
          <template #prefix-icon>
            <t-icon name="lock-on" />
          </template>
          <template #suffix-icon>
            <button
              type="button"
              class="password-toggle"
              :aria-label="showPsw ? '隐藏密码' : '显示密码'"
              @click="showPsw = !showPsw"
            >
              <t-icon :name="showPsw ? 'browse' : 'browse-off'" />
            </button>
          </template>
        </t-input>
      </t-form-item>
    </div>

    <div class="form-options">
      <t-checkbox v-model="formData.remember" :disabled="submitting || showTotpDialog">记住账号</t-checkbox>
      <span class="forgot-link">忘记密码?</span>
    </div>

    <t-form-item class="btn-container">
      <t-button block size="large" type="submit" :loading="submitting">登录</t-button>
    </t-form-item>
    </template>
  </t-form>

  <t-dialog
    v-model:visible="showTotpDialog"
    header="二次验证"
    width="420px"
    :close-on-overlay-click="false"
    :close-btn="false"
    :footer="false"
  >
    <div class="totp-dialog">
      <t-input v-model="totpCode" size="large" maxlength="20" placeholder="请输入 6 位动态码或恢复码">
        <template #prefix-icon>
          <t-icon name="secured" />
        </template>
      </t-input>
      <div class="totp-actions">
        <t-button variant="outline" :disabled="totpLoading" @click="handleTotpCancel">取消</t-button>
        <t-button theme="primary" :loading="totpLoading" @click="handleTotpSubmit">验证</t-button>
      </div>
    </div>
  </t-dialog>
</template>

<script setup lang="ts">
import type { FormInstanceFunctions, FormRule, SubmitContext } from 'tdesign-vue-next'
import { MessagePlugin } from 'tdesign-vue-next'
import { computed, onMounted, ref } from 'vue'
import { http, publicHttp } from '@/api/http'
import { useRouter } from 'vue-router'

import { useSessionStore } from '@/stores/session'
import { tenantLanding } from '@/api/landing'
import { loginAccountOptions, selectedLoginAccount, type LoginAccountOption } from '@/api/account-options'
import { accountsForTenant, readAccountMemory, saveAccountMemory, updateAccountMemory } from '@/api/remembered-accounts'

const session = useSessionStore()

const INITIAL_DATA = {
  tenantCode: '',
  account: '',
  password: '',
  remember: false,
}

const FORM_RULES: Record<string, FormRule[]> = {
  account: [{ required: true, message: '请输入账号', type: 'error' }],
  password: [{ required: true, message: '请输入密码', type: 'error' }],
}

const form = ref<FormInstanceFunctions>()
const formData = ref({ ...INITIAL_DATA })
const accountMemory = ref(readAccountMemory(localStorage))
const rememberedAccounts = computed(() => accountsForTenant(accountMemory.value, formData.value.tenantCode))
const showPsw = ref(false)
const showTotpDialog = ref(false)
const totpLoading = ref(false)
const totpCode = ref('')
const pendingTotpChallengeId = ref('')
const submitting = ref(false)

const router = useRouter()
const tenants = ref<{ code: string; name: string }[]>([])
const tenantLoading = ref(true)
const tenantError = ref(false)
type ActiveTenant = { id: number; code: string; name: string }
const authorizedTenants = ref<ActiveTenant[]>([])
const activeTenant = ref<number>()
const accountOptions = computed(() => loginAccountOptions(accountMemory.value, tenants.value, formData.value.tenantCode))
const filterAccount = (text: string, option: LoginAccountOption) => option.label.toLocaleLowerCase().includes(text.toLocaleLowerCase())

/** 切换租户时只恢复该租户的账号，并清空密码，避免使用上一租户的凭据。 */
function restoreTenantAccount() {
  formData.value.account = rememberedAccounts.value[0] ?? ''
  formData.value.remember = rememberedAccounts.value.length > 0
  formData.value.password = ''
  showPsw.value = false
}

/** 先更新选择，再读取对应账号，避免回填依赖事件监听顺序。 */
function selectLoginTenant(event: Event) {
  if (!(event.target instanceof HTMLSelectElement)) return
  formData.value.tenantCode = event.target.value
  restoreTenantAccount()
}

/** 从账号候选携带的正式租户编码更新登录范围，随后仅提交实际用户名。 */
function selectRememberedAccount(value: string) {
  const option = selectedLoginAccount(accountOptions.value, value)
  if (!option) return
  formData.value.tenantCode = option.tenantCode
  formData.value.account = option.account
  formData.value.password = ''
  formData.value.remember = true
  showPsw.value = false
}

async function loadTenants() {
  tenantLoading.value = true
  tenantError.value = false
  try {
    const { data } = await publicHttp.get<{ list: { code: string; name: string }[] }>('/login/tenants')
    tenants.value = data.list
    if (formData.value.tenantCode && !data.list.some(tenant => tenant.code === formData.value.tenantCode)) {
      formData.value.tenantCode = ''
      restoreTenantAccount()
    }
    tenantError.value = data.list.length === 0
  } catch {
    tenantError.value = true
  } finally {
    tenantLoading.value = false
  }
}

onMounted(() => {
  void loadTenants()
  // 清理历史遗留的非数字租户标识（旧版本写入过租户编码），避免工作台带错误形态的租户头。
  const storedTenant = localStorage.getItem('yuanshu-active-tenant')
  if (storedTenant !== null && !/^[1-9]\d*$/u.test(storedTenant)) localStorage.removeItem('yuanshu-active-tenant')
  // 恢复最近的登录租户，账号按租户分开读取；密码仍需员工输入。
  formData.value.tenantCode = accountMemory.value.lastTenant
  restoreTenantAccount()
})

const onSubmit = async (ctx: SubmitContext) => {
  if (ctx.validateResult !== true || submitting.value || showTotpDialog.value) return
  if (formData.value.tenantCode && !tenants.value.some(tenant => tenant.code === formData.value.tenantCode)) {
    MessagePlugin.error('请选择租户')
    return
  }
  submitting.value = true
  try {
    const result = await session.login(
      formData.value.account,
      formData.value.password,
      '', // captcha_id
      '', // captcha_code
      formData.value.tenantCode,
    )
    if (result.requires_totp && result.totp_challenge_id) {
      pendingTotpChallengeId.value = result.totp_challenge_id
      showTotpDialog.value = true
      return
    }
    await finishLogin()
  } catch (error) {
    MessagePlugin.error(error instanceof Error ? error.message : '登录失败，请检查用户名和密码')
  } finally {
    submitting.value = false
  }
}

const finishLogin = async () => {
  const { data } = await http.get<{ current: ActiveTenant; list: ActiveTenant[] }>('/user/tenants')
  if (!formData.value.tenantCode && data.list.length > 1) {
    authorizedTenants.value = data.list
    // 不预选云端当前租户：业务数据所在租户与云端会话租户可能不同，
    // 必须由用户显式选择，避免一键进入错误租户后加载到别的租户的数据。
    activeTenant.value = undefined
    formData.value.password = ''
    return
  }
  const selected = formData.value.tenantCode
    ? data.list.find(tenant => tenant.code === formData.value.tenantCode)
    : data.list.find(tenant => tenant.id === data.current.id)
  if (!selected) throw new Error('元枢未授权访问所选租户。')
  await handoff(selected)
}

const enterTenant = async () => {
  if (activeTenant.value === undefined) return
  submitting.value = true
  try {
    const { data } = await http.post<{ current: ActiveTenant }>('/user/tenant', { tenant_id: activeTenant.value })
    await handoff(data.current)
  } catch {
    MessagePlugin.error('无法进入所选租户，请重试。')
  } finally {
    submitting.value = false
  }
}

const handoff = async (tenant: ActiveTenant) => {
  // 租户标识必须是正整数 ID：历史版本曾写入租户编码（如 shaoshi），
  // 工作台与后台都按数字 ID 匹配，非数字值会导致解析回退，这里直接拒绝。
  const tenantKey = String(tenant.id)
  if (!/^[1-9]\d*$/u.test(tenantKey)) throw new Error('租户标识无效，请重新登录并选择租户。')
  const token = session.token
  if (token) {
    // Save token to localStorage for browser-side use
    localStorage.setItem('workbench-client-token', token)
    localStorage.setItem('yuanshu-active-tenant', tenantKey)
    localStorage.setItem('yuanshu-active-tenant-code', tenant.code)
    localStorage.setItem('yuanshu-active-tenant-name', tenant.name)
    localStorage.setItem('yuanshu-login-landing', tenantLanding(tenant))
    localStorage.setItem('yuanshu-token', token)
    // 工作台用刷新令牌在 401 时静默轮换；无刷新令牌时清掉旧值避免拿过期令牌重试。
    if (session.refreshToken) localStorage.setItem('workbench-refresh-token', session.refreshToken)
    else localStorage.removeItem('workbench-refresh-token')
    // 平台登录后选业务租户不会改变认证范围，账号按登录时的租户编码记忆。
    accountMemory.value = updateAccountMemory(readAccountMemory(localStorage), formData.value.tenantCode,
      formData.value.account, formData.value.remember)
    if (!saveAccountMemory(localStorage, accountMemory.value)) MessagePlugin.warning('账号记忆未能保存，本次登录不受影响。')
    // Cache the account profile so the Harness sidebar can render the signed-in
    // identity immediately; the server remains the source of truth.
    localStorage.setItem('yuanshu-user', JSON.stringify({
      username: session.username,
      nickname: session.nickname,
    }))

    MessagePlugin.success('登录成功')
  }

  try {
    const response = await fetch('/yuanshu-token', {
      credentials: 'same-origin',
      headers: token ? { authorization: `Bearer ${token}` } : {},
    })
    if (response.status === 401) throw new Error('元枢凭据未被 Harness 接受，请重新登录')
    if (!response.ok) throw new Error(`Harness authentication handoff failed: ${response.status}`)
    const result: unknown = await response.json()
    if (typeof result !== 'object' || result === null || !('url' in result) || typeof result.url !== 'string') {
      throw new Error('Harness authentication handoff returned an invalid URL')
    }
    window.location.href = result.url
  } catch (error) {
    MessagePlugin.error(error instanceof Error ? error.message : '登录成功，但无法返回 Harness，请重新打开应用后重试')
  }
}

const handleTotpSubmit = async () => {
  if (totpLoading.value || !pendingTotpChallengeId.value || !totpCode.value) return
  totpLoading.value = true
  try {
    await session.verifyTotp(pendingTotpChallengeId.value, totpCode.value)
    submitting.value = true
    showTotpDialog.value = false
    pendingTotpChallengeId.value = ''
    totpCode.value = ''
    await finishLogin()
  } catch (error) {
    MessagePlugin.error(error instanceof Error ? error.message : '二次验证失败')
  } finally {
    totpLoading.value = false
    submitting.value = false
  }
}

const handleTotpCancel = () => {
  pendingTotpChallengeId.value = ''
  totpCode.value = ''
  showTotpDialog.value = false
}
</script>

<style lang="less" scoped>
.login-tenant-select {
  display: block;
  width: 100%;
  min-height: 40px;
  padding-inline: 12px;
  border: 1px solid var(--td-border-level-2-color);
  border-radius: var(--td-radius-default);
  background: var(--td-bg-color-specialcomponent);
  color: var(--td-text-color-primary);
}

/* 租户选择步骤：按钮与下拉框同宽，紧凑衔接为一个表单组 */
.login-tenant-action {
  display: flex;
  width: 100%;
  margin-top: 8px;
  min-height: 44px;
  border-radius: 10px;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.04em;
}

.login-form {
  width: 100%;
}

.login-field {
  margin-bottom: 16px;

  &__label {
    display: block;
    margin-bottom: 8px;
    color: var(--td-text-color-primary);
    font-size: 13px;
    font-weight: 600;
    line-height: 20px;
  }
}

.login-account-picker { width: 100%; }

.login-form :deep(.t-form__item) {
  margin-bottom: 0;
}

.login-form :deep(.t-form__controls) {
  flex-direction: column;
}

.login-form :deep(.t-input) {
  min-height: 44px;
  border: 1px solid var(--td-border-level-1-color);
  border-radius: 10px;
  background: #f7faf8;
  font-size: 14px;
  transition:
    border-color 0.18s ease,
    box-shadow 0.18s ease,
    background-color 0.18s ease;
}

.login-form :deep(.t-input:hover) {
  border-color: var(--td-brand-color);
  background: var(--td-bg-color-container);
}

.login-form :deep(.t-input.t-is-focused) {
  border-color: var(--td-brand-color);
  background: var(--td-bg-color-container);
  box-shadow: 0 0 0 3px var(--td-brand-color-focus);
}

.password-toggle {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 24px;
  height: 24px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--td-text-color-placeholder);
  cursor: pointer;
  transition: color 0.18s ease;

  &:hover {
    color: var(--td-brand-color);
  }
}

.form-options {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 2px 0 22px;

  :deep(.t-checkbox) {
    color: var(--td-text-color-secondary);
    font-size: 13px;
  }
}

.forgot-link {
  color: var(--td-text-color-placeholder);
  font-size: 13px;
  cursor: pointer;
  transition: color 0.18s ease;

  &:hover {
    color: var(--td-brand-color);
  }
}

.btn-container {
  margin-bottom: 0;
}

.btn-container :deep(.t-button) {
  min-height: 44px;
  border-radius: 10px;
  font-size: 15px;
  font-weight: 600;
  letter-spacing: 0.04em;
  box-shadow: 0 10px 22px rgb(36 104 242 / 22%);
}

.totp-dialog {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.totp-actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
}
</style>

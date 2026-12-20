import { isAxiosError } from 'axios'
import { http, publicHttp } from './http'
import type { LoginResponse } from '@/stores/session'
import { t } from '../i18n'

export interface LoginRequest {
  username: string
  password: string
  tenant_code?: string
  captcha_id?: string
  captcha_code?: string
}

export async function login(data: LoginRequest): Promise<LoginResponse> {
  try {
    const response = await publicHttp.post<LoginResponse>('/login', {
      captcha_id: '',
      captcha_code: '',
      ...data,
    })
    return response.data
  } catch (error) {
    const status = isAxiosError(error) ? error.response?.status : undefined
    if (status === 401) {
      throw new Error(t('error.loginRejected'))
    }
    if (status === 429) {
      throw new Error(t('error.tooManyAttempts'))
    }
    throw error
  }
}

export async function verifyTotpLogin(data: { challenge_id: string; code: string }): Promise<LoginResponse> {
  const response = await http.post<LoginResponse>('/login/2fa/verify', data)
  return response.data
}

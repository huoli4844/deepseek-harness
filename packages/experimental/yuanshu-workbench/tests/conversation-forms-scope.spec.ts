/** 验证航宇来源与企业表单范围隔离，不读取登录信息或调用后台。 */
import { expect, it } from 'vitest'
import { hasHangyuConversation } from '../src/client/modules/business-forms/conversation-scope.ts'

it('航宇持有的会话不启用企业表单，其他来源和释放后的会话不受影响', () => {
  expect(hasHangyuConversation({ yuanshuHangyu: 1 })).toBe(true)
  expect(hasHangyuConversation({ yuanshuHangyu: 2, workspace: 1 })).toBe(true)
  expect(hasHangyuConversation({ yuanshuHangyu: 0, workspace: 1 })).toBe(false)
  expect(hasHangyuConversation({ yuanshuWorkbench: 1 })).toBe(false)
  expect(hasHangyuConversation(undefined)).toBe(false)
})

/** 验证同源代理在空体失败和登录失效时仍有可理解的反馈。 */
import { expect, it } from 'vitest'
import { readDataResponse } from '../src/client/data-response.ts'

it('优先判断 HTTP 状态，避免空响应体被误报为 JSON 错误', async () => {
  await expect(readDataResponse(new Response(null, { status: 502 }), '订单列表')).rejects.toThrow('接口响应')
  await expect(readDataResponse(new Response(null, { status: 503 }), '订单列表')).rejects.toThrow('数据服务暂不可用')
  await expect(readDataResponse(new Response(null, { status: 401 }), '订单列表')).rejects.toThrow('重新登录')
  await expect(readDataResponse(new Response(null, { status: 404 }), '订单详情')).rejects.toThrow('订单详情不存在')
})

it('成功响应的结构损坏有独立提示', async () => {
  await expect(readDataResponse(new Response('broken', { status: 200 }), '经营概览')).rejects.toThrow('无法解析')
  await expect(readDataResponse(Response.json({ ok: true }), '经营概览')).resolves.toEqual({ ok: true })
})

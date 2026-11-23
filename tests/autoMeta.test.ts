import assert from 'node:assert/strict'
import { test } from 'node:test'
import { titleFromContent } from '../src/lib/autoMeta'
import type { BuilderNode } from '../src/builder/types'

const n = (id: string, type: string, props: Record<string, unknown> = {}, children?: BuilderNode[]): BuilderNode => ({ id, type, props, styles: {}, ...(children ? { children } : {}) })
const page = (...children: BuilderNode[]) => ({ version: 1, root: n('root', 'root', {}, children) })

test('tiêu đề tự đặt: ưu tiên h1, không có thì heading đầu tiên', () => {
  assert.equal(titleFromContent(page(n('a', 'heading', { text: 'Dịch vụ', tag: 'h2' }), n('s', 'section', {}, [n('b', 'heading', { text: '  Giới   thiệu công ty ', tag: 'h1' })]))), 'Giới thiệu công ty')
  assert.equal(titleFromContent(page(n('a', 'paragraph', { text: 'x' }), n('b', 'heading', { text: 'Liên hệ', tag: 'h3' }))), 'Liên hệ')
})

test('tiêu đề tự đặt: bỏ qua chữ mặc định, {{bind}}, nội dung trong hộp thoại; trang trống -> null', () => {
  assert.equal(titleFromContent(page(n('d', 'dialog', {}, [n('x', 'heading', { text: 'Đăng ký', tag: 'h1' })]), n('a', 'heading', { text: 'Tiêu đề của bạn', tag: 'h1' }), n('b', 'heading', { text: '{{name}}', tag: 'h1' }), n('c', 'heading', { text: 'Bảng giá', tag: 'h2' }))), 'Bảng giá')
  assert.equal(titleFromContent(page()), null)
  assert.equal(titleFromContent(null), null)
  assert.equal(titleFromContent(page(n('a', 'heading', { text: 'x'.repeat(300), tag: 'h1' })))?.length, 120)
})

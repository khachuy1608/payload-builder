import assert from 'node:assert/strict'
import { test } from 'node:test'
import { defaultSearchFields, type SourceInfo } from '../src/builder/data'
import { useEditor } from '../src/editor/store'
import type { BuilderNode } from '../src/builder/types'

const team: SourceInfo = {
  slug: 'team-members',
  label: 'Đội ngũ',
  fields: [
    { name: 'name', label: 'Họ tên', type: 'text' },
    { name: 'slug', label: 'Đường dẫn', type: 'text' },
    { name: 'role', label: 'Chức danh', type: 'text' },
    { name: 'order', label: 'Thứ tự', type: 'number' },
    { name: 'bio', label: 'Giới thiệu', type: 'textarea' },
    { name: 'photo', label: 'Ảnh', type: 'upload' },
  ],
}

test('trường tìm kiếm mặc định: ưu tiên tên / tiêu đề / chức danh, bỏ slug, số, ảnh', () => {
  assert.deepEqual(defaultSearchFields(team), ['name', 'role'])
  assert.deepEqual(defaultSearchFields({ fields: [{ name: 'code', label: 'Mã', type: 'text' }, { name: 'n', label: 'Số', type: 'number' }, { name: 'note', label: 'Ghi chú', type: 'textarea' }] }), ['code', 'note'])
  assert.deepEqual(defaultSearchFields(null), [])
})

test('thêm Ô tìm kiếm: bật tham số URL và chọn sẵn trường tìm cho danh sách', () => {
  const list: BuilderNode = { id: 'L', type: 'dataList', props: { data: { collection: 'team-members', mode: 'list', limit: 3 } }, styles: {}, children: [{ id: 'c', type: 'div', props: {}, styles: {}, children: [] }] }
  const s = useEditor.getState()
  s.init({ kind: 'page', pageId: '1', title: 't', slug: 't', status: 'draft', root: { id: 'root', type: 'root', props: {}, styles: {}, children: [list] }, userId: '1' })
  s.setSources([team])
  s.select('L')
  const id = useEditor.getState().insertBlock('searchBox')
  assert.ok(id)
  const data = (useEditor.getState().root.children!.find((n) => n.id === 'L')!.props.data ?? {}) as Record<string, unknown>
  assert.equal(data.urlParams, true)
  assert.deepEqual(data.searchFields, ['name', 'role'])
  // danh sách đã chọn trường tìm: giữ nguyên lựa chọn của người dùng
  useEditor.getState().select('L')
  useEditor.getState().updateProps('L', { data: { ...data, searchFields: ['bio'] } })
  useEditor.getState().insertBlock('searchBox')
  assert.deepEqual((useEditor.getState().root.children!.find((n) => n.id === 'L')!.props.data as Record<string, unknown>).searchFields, ['bio'])
})

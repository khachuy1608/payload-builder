/**
 * Trang tạo thẳng từ Visual Builder (/builder/new) chưa có tiêu đề/slug thật: dùng tạm “Trang mới”,
 * rồi mỗi lần lưu tự đặt tiêu đề theo heading đầu tiên trên trang và slug theo tiêu đề đó
 * (slug chỉ đổi khi trang chưa xuất bản). Người dùng tự sửa tiêu đề/slug thì thôi tự đặt.
 */
import type { Payload } from 'payload'
import type { BuilderNode } from '../builder/types'
import { RESERVED_SLUGS, slugify } from './slug'

export const NEW_PAGE_TITLE = 'Trang mới'
/** chữ mặc định của block Heading: chưa phải tiêu đề thật */
const PLACEHOLDER_HEADINGS = new Set(['tiêu đề của bạn', 'your heading'])
/** nội dung ẩn ban đầu: không lấy làm tiêu đề trang */
const HIDDEN_TYPES = new Set(['dialog', 'popover'])

/** Tiêu đề lấy từ nội dung: heading h1 đầu tiên, không có thì heading đầu tiên. Bỏ qua chữ mặc định và {{bind}} */
export function titleFromContent(content: unknown): string | null {
  const root = (content as { root?: BuilderNode } | null)?.root
  if (!root) return null
  let first: string | null = null
  let h1: string | null = null
  const walk = (n: BuilderNode) => {
    if (h1 || !n || typeof n !== 'object' || HIDDEN_TYPES.has(n.type)) return
    if (n.type === 'heading' && typeof n.props?.text === 'string') {
      const t = n.props.text.replace(/\s+/g, ' ').trim()
      if (t && !t.includes('{{') && !PLACEHOLDER_HEADINGS.has(t.toLowerCase())) {
        if (n.props.tag === 'h1') h1 = t
        else first ??= t
      }
    }
    if (Array.isArray(n.children)) n.children.forEach(walk)
  }
  walk(root)
  const t = (h1 ?? first) as string | null // gán trong walk: TS không theo dõi được
  return t ? t.slice(0, 120).trim() : null
}

/** Slug chưa trang nào dùng (kể cả bản nháp mới nhất của trang khác): base, base-2, base-3… */
export async function uniqueSlug(payload: Payload, input: string, excludeId?: string | number | null): Promise<string> {
  let base = slugify(input) || 'trang'
  if (RESERVED_SLUGS.includes(base)) base = `${base}-trang`
  const match = (field: string) => ({ or: [{ [field]: { equals: base } }, { [field]: { like: `${base}-` } }] })
  const [docs, versions] = await Promise.all([
    payload.find({ collection: 'pages', where: match('slug'), depth: 0, limit: 500, pagination: false, overrideAccess: true, select: { slug: true } }),
    payload.findVersions({ collection: 'pages', where: { and: [{ latest: { equals: true } }, match('version.slug')] }, depth: 0, limit: 500, pagination: false, overrideAccess: true }),
  ])
  const self = String(excludeId ?? '')
  const taken = new Set<string>()
  for (const d of docs.docs) if (String(d.id) !== self) taken.add(String(d.slug))
  for (const v of versions.docs) {
    const parent = v.parent && typeof v.parent === 'object' ? (v.parent as { id: unknown }).id : v.parent
    if (String(parent) !== self && v.version?.slug) taken.add(String(v.version.slug))
  }
  if (!taken.has(base)) return base
  for (let i = 2; ; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`
}

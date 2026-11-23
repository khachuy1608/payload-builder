/**
 * Trang lưu sẵn bản chụp media (url, cỡ ảnh, alt) lúc chọn ảnh trong editor. Khi render trang thật,
 * thay bản chụp bằng dữ liệu mới nhất trong thư viện Media (1 truy vấn cho cả trang) để:
 * - ảnh tải lên trước khi có cỡ mới (vd. 2400px) hoặc vừa sinh lại cỡ ảnh dùng được srcset đầy đủ;
 * - đổi alt / thay file trong thư viện thì trang cập nhật theo.
 * Media đã xoá: giữ nguyên bản chụp.
 */
import type { Payload } from 'payload'
import type { BuilderNode, MediaValue } from '../builder/types'

type Obj = Record<string, unknown>
const MAX_DEPTH = 6

/** Object trông giống media đã chọn (có id + url và thông tin file) */
function isMediaSnapshot(v: unknown): v is MediaValue {
  if (!v || typeof v !== 'object' || Array.isArray(v)) return false
  const o = v as Obj
  return (typeof o.id === 'string' || typeof o.id === 'number') && typeof o.url === 'string' && ('mimeType' in o || 'width' in o || 'filename' in o || 'sizes' in o)
}

function collect(v: unknown, out: Set<string>, depth = 0) {
  if (depth > MAX_DEPTH || !v || typeof v !== 'object') return
  if (isMediaSnapshot(v)) {
    out.add(String(v.id))
    return
  }
  for (const x of Array.isArray(v) ? v : Object.values(v)) collect(x, out, depth + 1)
}

function collectTree(n: BuilderNode, out: Set<string>) {
  collect(n.props, out)
  for (const c of n.children ?? []) collectTree(c, out)
}

/** Thay media trong một giá trị prop; trả về đúng tham chiếu cũ nếu không đổi */
function replace(v: unknown, fresh: Map<string, MediaValue>, depth = 0): unknown {
  if (depth > MAX_DEPTH || !v || typeof v !== 'object') return v
  if (isMediaSnapshot(v)) return fresh.get(String(v.id)) ?? v
  if (Array.isArray(v)) {
    let changed = false
    const arr = v.map((x) => {
      const r = replace(x, fresh, depth + 1)
      if (r !== x) changed = true
      return r
    })
    return changed ? arr : v
  }
  let changed = false
  const out: Obj = {}
  for (const [k, x] of Object.entries(v as Obj)) {
    const r = replace(x, fresh, depth + 1)
    if (r !== x) changed = true
    out[k] = r
  }
  return changed ? out : v
}

function replaceTree(n: BuilderNode, fresh: Map<string, MediaValue>): BuilderNode {
  const props = replace(n.props, fresh) as BuilderNode['props']
  const kids = n.children?.map((c) => replaceTree(c, fresh))
  const kidsChanged = !!kids && kids.some((c, i) => c !== n.children![i])
  return props === n.props && !kidsChanged ? n : { ...n, props, ...(kids ? { children: kids } : {}) }
}

interface MediaDoc {
  id: string | number
  url?: string | null
  alt?: string | null
  width?: number | null
  height?: number | null
  mimeType?: string | null
  filename?: string | null
  filesize?: number | null
  sizes?: Record<
    string,
    {
      url?: string | null
      width?: number | null
      height?: number | null
    } | null
  > | null
}

function toValue(d: MediaDoc): MediaValue | null {
  if (!d.url) return null
  const sizes: NonNullable<MediaValue['sizes']> = {}
  for (const [k, s] of Object.entries(d.sizes ?? {})) if (s?.url && s.width) sizes[k] = { url: s.url, width: s.width, height: s.height ?? null }
  return {
    id: d.id,
    url: d.url,
    alt: d.alt ?? '',
    ...(d.width ? { width: d.width } : {}),
    ...(d.height ? { height: d.height } : {}),
    ...(d.mimeType ? { mimeType: d.mimeType } : {}),
    ...(d.filename ? { filename: d.filename } : {}),
    ...(d.filesize ? { filesize: d.filesize } : {}),
    ...(Object.keys(sizes).length ? { sizes } : {}),
  }
}

/** Làm mới media trong cây trang + các My Block (một truy vấn). Lỗi DB -> giữ bản chụp cũ. */
export async function refreshMedia(payload: Payload, root: BuilderNode, blocks: Map<string, BuilderNode>): Promise<{ root: BuilderNode; blocks: Map<string, BuilderNode> }> {
  const ids = new Set<string>()
  collectTree(root, ids)
  for (const b of blocks.values()) collectTree(b, ids)
  if (!ids.size) return { root, blocks }
  const res = await payload
    .find({
      collection: 'media',
      where: { id: { in: [...ids].slice(0, 500) } },
      limit: 500,
      depth: 0,
      pagination: false,
      overrideAccess: true,
    })
    .catch(() => null)
  if (!res) return { root, blocks }
  const fresh = new Map<string, MediaValue>()
  for (const d of res.docs as unknown as MediaDoc[]) {
    const v = toValue(d)
    if (v) fresh.set(String(d.id), v)
  }
  if (!fresh.size) return { root, blocks }
  return {
    root: replaceTree(root, fresh),
    blocks: new Map([...blocks].map(([k, b]) => [k, replaceTree(b, fresh)])),
  }
}

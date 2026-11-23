/**
 * Tối ưu ảnh trên trang thật (thuần, chạy được ở server và client):
 * - srcset từ các cỡ WebP Payload sinh sẵn; bỏ ảnh gốc khỏi srcset khi đã có cỡ lớn (ảnh gốc thường rất nặng).
 * - sizes suy ra từ chiều rộng của phần tử để trình duyệt tải đúng cỡ theo màn hình.
 * - Ảnh đầu trang (LCP): tải ngay + fetchpriority=high + preload; ảnh còn lại tải chậm (lazy).
 */
import { preload } from 'react-dom'
import { BREAKPOINTS } from './css'
import type { BuilderNode, MediaValue } from './types'

type MediaLike = Pick<MediaValue, 'url' | 'width' | 'height' | 'sizes' | 'mimeType'> | null | undefined
interface Candidate {
  url: string
  width: number
}

/** Cỡ đã sinh đủ lớn để thay ảnh gốc trong srcset */
const BIG_ENOUGH = 1600
/** Cỡ dùng cho lightbox / src dự phòng – đủ nét mà không phải ảnh gốc */
const VIEW_TARGET = 2400

const isRaster = (m: MediaLike) => !m?.mimeType || (m.mimeType.startsWith('image/') && m.mimeType !== 'image/svg+xml' && m.mimeType !== 'image/gif')

function candidates(media: MediaLike): Candidate[] {
  if (!media?.url || !isRaster(media)) return []
  const sized = Object.values(media.sizes ?? {}).filter((s): s is Candidate => !!s?.url && !!s.width && s.width > 0)
  const largest = sized.reduce((m, s) => Math.max(m, s.width), 0)
  const all = [...sized]
  // ảnh gốc chỉ vào srcset khi chưa có cỡ đủ lớn (ảnh nhỏ thì Payload không phóng to -> ảnh gốc là cỡ lớn nhất)
  if (media.width && media.width > largest && largest < BIG_ENOUGH) all.push({ url: media.url, width: media.width })
  const seen = new Set<number>()
  return all.sort((a, b) => a.width - b.width).filter((c) => (seen.has(c.width) ? false : (seen.add(c.width), true)))
}

/** srcset từ các cỡ ảnh tối ưu của media (undefined nếu chỉ có 1 cỡ) */
export function srcSetOf(media: MediaLike): string | undefined {
  const c = candidates(media)
  return c.length > 1 ? c.map((s) => `${s.url} ${s.width}w`).join(', ') : undefined
}

/** URL nhỏ nhất có chiều rộng ≥ target (không có thì cỡ lớn nhất); SVG/GIF dùng ảnh gốc */
export function bestUrl(media: MediaLike, target = VIEW_TARGET): string {
  const c = candidates(media)
  if (!c.length) return media?.url ?? ''
  return (c.find((s) => s.width >= target) ?? c[c.length - 1]).url
}

const BP_MOBILE = BREAKPOINTS.mobile
const BP_TABLET = BREAKPOINTS.tablet

const px = (v: unknown): number | null => {
  const m = typeof v === 'string' ? v.trim().match(/^(\d+(?:\.\d+)?)px$/) : null
  return m ? Math.round(Number(m[1])) : null
}

/** Chiều rộng cố định (px) của một bộ kiểu: width / maxWidth, lấy số nhỏ hơn */
function cap(st: unknown): number | null {
  const o = (st ?? {}) as Record<string, unknown>
  const w = px(o.width)
  const mw = px(o.maxWidth)
  return w && mw ? Math.min(w, mw) : (w ?? mw)
}

/**
 * Thuộc tính sizes theo kiểu của node: rộng/tối đa cố định (px) -> dùng số đó, còn lại theo khung nội dung.
 * @param fallback chiều rộng khi không rõ (px) – thường là khung nội dung 1200px
 */
export function sizesFor(node: Pick<BuilderNode, 'styles'> | null | undefined, fallback = 1200): string {
  // kiểu desktop áp cho mọi màn hình, tablet/mobile ghi đè (max-width) -> kế thừa theo thứ tự đó
  const deskPx = cap(node?.styles?.desktop)
  const tabPx = cap(node?.styles?.tablet) ?? deskPx
  const mobPx = cap(node?.styles?.mobile) ?? tabPx
  // rộng cố định lớn hơn màn hình thì bị max-width:100% chặn lại -> theo chiều rộng màn hình
  const parts = [`(max-width: ${BP_MOBILE}px) ${mobPx && mobPx < BP_MOBILE ? `${mobPx}px` : '100vw'}`, `(max-width: ${BP_TABLET}px) ${tabPx && tabPx < BP_TABLET ? `${tabPx}px` : '100vw'}`, `${deskPx ?? fallback}px`]
  return parts.join(', ')
}

/** Chiều rộng desktop (px) của node: width/maxWidth cố định, không có thì `fallback` */
export function sizesWidth(node: Pick<BuilderNode, 'styles'> | null | undefined, fallback = 1200): number {
  return cap(node?.styles?.desktop) ?? fallback
}

/** Thuộc tính <img> tối ưu cho một media */
export function imgAttrs(media: MediaLike, opts: { sizes?: string; priority?: boolean; lazy?: boolean } = {}) {
  const srcSet = srcSetOf(media)
  return {
    src: candidates(media).length ? bestUrl(media, BIG_ENOUGH) : (media?.url ?? ''),
    srcSet,
    sizes: srcSet ? opts.sizes : undefined,
    width: media?.width || undefined,
    height: media?.height || undefined,
    loading: opts.priority ? ('eager' as const) : opts.lazy === false ? undefined : ('lazy' as const),
    decoding: 'async' as const,
    fetchPriority: opts.priority ? ('high' as const) : undefined,
  }
}

/** Prop đánh dấu ảnh ưu tiên (gắn lúc render trang thật, không lưu) */
export const PRIORITY_PROP = '__imgPriority'
export const isPriority = (node: BuilderNode) => node.props[PRIORITY_PROP] === true

/** Cách tải do người dùng chọn ở block Image: auto (mặc định) | eager (luôn ưu tiên) | lazy (luôn tải chậm) */
const loadingOf = (node: BuilderNode) => (node.props.loading === 'eager' || node.props.loading === 'lazy' ? node.props.loading : 'auto')

const mediaOf = (v: unknown): MediaValue | null => (v && typeof v === 'object' && typeof (v as MediaValue).url === 'string' ? (v as MediaValue) : null)
/** Node có ảnh lớn đáng ưu tiên (ảnh nhỏ như avatar/logo không phải LCP) */
const hasLeadImage = (n: BuilderNode) => (n.type === 'image' || n.type === 'card') && !!mediaOf(n.props.media)?.url && isRaster(mediaOf(n.props.media))
/** Nội dung bị ẩn lúc tải trang: không ưu tiên ảnh bên trong */
const HIDDEN_CONTAINERS = new Set(['dialog', 'popover', 'accordionItem', 'marquee'])

/**
 * Chọn ảnh “đầu trang” để tải ưu tiên: theo thứ tự hiển thị, trong vài section đầu, tối đa `max` ảnh;
 * bỏ qua nội dung ẩn (dialog, popover, tab/slide không phải đầu tiên…). Ảnh chọn “Tải ngay” luôn được ưu tiên.
 * Trả về cây mới (chỉ sao chép nhánh có thay đổi).
 */
export function markPriorityImages(root: BuilderNode, { max = 2, sections = 3 } = {}): BuilderNode {
  let left = max
  const visit = (n: BuilderNode, eligible: boolean): BuilderNode => {
    let next = n
    if (hasLeadImage(n)) {
      const mode = loadingOf(n)
      if (mode === 'eager' || (mode === 'auto' && eligible && left > 0)) {
        if (mode === 'auto') left--
        next = { ...n, props: { ...n.props, [PRIORITY_PROP]: true } }
      }
    }
    if (!n.children?.length) return next
    const childEligible = (i: number) => {
      if (!eligible || HIDDEN_CONTAINERS.has(n.type)) return false
      // tab và slide: chỉ cái đầu tiên hiện khi tải trang
      if ((n.type === 'tabs' || n.type === 'carousel') && i > 0) return false
      if (n.type === 'root' && i >= sections) return false
      return true
    }
    let changed = false
    const kids = n.children.map((c, i) => {
      const r = visit(c, childEligible(i))
      if (r !== c) changed = true
      return r
    })
    return changed ? { ...next, children: kids } : next
  }
  return visit(root, true)
}

/** Báo trình duyệt tải trước ảnh ưu tiên (React đưa <link rel="preload"> lên <head>) */
export function preloadImage(a: ReturnType<typeof imgAttrs>) {
  if (!a.src) return
  preload(a.src, {
    as: 'image',
    imageSrcSet: a.srcSet,
    imageSizes: a.sizes,
    fetchPriority: 'high',
  })
}

import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { bestUrl, markPriorityImages, PRIORITY_PROP, sizesFor, srcSetOf } from '../src/builder/images'
import { PageRenderer } from '../src/builder/Renderer'
import type { BuilderNode, MediaValue } from '../src/builder/types'

const sized = (w: number, h = Math.round(w * 0.6)): MediaValue => ({
  id: w,
  url: `/api/media/file/a-${w}.jpg`,
  width: w,
  height: h,
  mimeType: 'image/jpeg',
  sizes: Object.fromEntries(
    [
      ['thumbnail', 400],
      ['card', 800],
      ['large', 1600],
      ['xlarge', 2400],
    ]
      .filter(([, sw]) => (sw as number) < w)
      .map(([k, sw]) => [k, { url: `/api/media/file/a-${w}-${sw}.webp`, width: sw as number, height: 1 }]),
  ),
})
const n = (id: string, type: string, props: Record<string, unknown> = {}, children?: BuilderNode[], styles: BuilderNode['styles'] = {}): BuilderNode => ({ id, type, props, styles, ...(children ? { children } : {}) })
const img = (id: string, extra: Record<string, unknown> = {}) => n(id, 'image', { media: sized(4000), ...extra })
const prio = (root: BuilderNode) => {
  const out: string[] = []
  const walk = (x: BuilderNode) => {
    if (x.props[PRIORITY_PROP]) out.push(x.id)
    x.children?.forEach(walk)
  }
  walk(markPriorityImages(root))
  return out
}

test('srcset: ảnh gốc lớn không vào srcset khi đã có cỡ WebP lớn; ảnh nhỏ giữ ảnh gốc', () => {
  const big = srcSetOf(sized(4000))!
  assert.doesNotMatch(big, /a-4000\.jpg/)
  assert.match(big, /2400w$/)
  const small = srcSetOf(sized(1000))!
  assert.match(small, /a-1000\.jpg 1000w$/, 'ảnh 1000px: chưa có cỡ ≥1600 -> ảnh gốc là cỡ lớn nhất')
  assert.equal(srcSetOf({ id: 1, url: '/x.svg', width: 100, mimeType: 'image/svg+xml' }), undefined, 'SVG không cần srcset')
})

test('bestUrl: cỡ nhỏ nhất đủ rộng, SVG/GIF dùng ảnh gốc', () => {
  assert.equal(bestUrl(sized(4000)), '/api/media/file/a-4000-2400.webp')
  assert.equal(bestUrl(sized(4000), 700), '/api/media/file/a-4000-800.webp')
  assert.equal(bestUrl({ id: 1, url: '/a.gif', mimeType: 'image/gif' }), '/a.gif')
})

test('sizes theo kiểu của phần tử (desktop -> tablet -> mobile kế thừa)', () => {
  assert.equal(sizesFor(null), '(max-width: 767px) 100vw, (max-width: 1024px) 100vw, 1200px')
  assert.equal(sizesFor({ styles: { desktop: { width: '320px' } } }), '(max-width: 767px) 320px, (max-width: 1024px) 320px, 320px')
  assert.equal(sizesFor({ styles: { desktop: { width: '100%', maxWidth: '900px' }, mobile: { maxWidth: '2000px' } } }), '(max-width: 767px) 100vw, (max-width: 1024px) 900px, 900px')
})

test('ảnh ưu tiên: 2 ảnh đầu trong vài section đầu, bỏ qua nội dung ẩn và lựa chọn của người dùng', () => {
  const root = n('root', 'root', {}, [
    n('hero', 'section', {}, [n('dlg', 'dialog', {}, [img('inDialog')]), img('a'), n('tabs', 'tabs', {}, [n('t1', 'tab', {}, [img('b')]), n('t2', 'tab', {}, [img('hiddenTab')])])]),
    n('s2', 'section', {}, [img('c')]),
    n('s3', 'section', {}, [img('lazyOne', { loading: 'lazy' })]),
    n('s4', 'section', {}, [img('far'), img('forced', { loading: 'eager' })]),
  ])
  assert.deepEqual(prio(root), ['a', 'b', 'forced'])
})

test('render trang thật: ảnh đầu fetchpriority=high + preload, ảnh sau lazy; editor không đánh dấu', () => {
  const content = { version: 1 as const, root: n('root', 'root', {}, [img('a'), n('s', 'div'), n('s2', 'div'), n('s3', 'div', {}, [img('z')])]) }
  const live = renderToStaticMarkup(createElement(PageRenderer, { content, mode: 'live' }))
  assert.match(live, /<link rel="preload"[^>]*as="image"[^>]*imageSrcSet="[^"]*2400w"/i)
  assert.match(live, /<img[^>]*n-a[^>]*fetchPriority="high"[^>]*loading="eager"|<img[^>]*n-a[^>]*loading="eager"[^>]*fetchPriority="high"/i)
  assert.match(live, /<img[^>]*n-z[^>]*loading="lazy"/)
  assert.doesNotMatch(live, /a-4000\.jpg/, 'không tải ảnh gốc 4000px')
  const editor = renderToStaticMarkup(createElement(PageRenderer, { content, mode: 'editor' }))
  assert.doesNotMatch(editor, /fetchPriority/i)
})

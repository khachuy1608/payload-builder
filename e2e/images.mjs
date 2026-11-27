/**
 * E2E tối ưu ảnh trên trang thật: cỡ WebP (kể cả 2400px), srcset/sizes đúng cỡ theo màn hình,
 * ảnh đầu trang tải ưu tiên (preload + fetchpriority), ảnh dưới tải chậm, không tải ảnh gốc,
 * lightbox mở cỡ lớn, trang lưu bản chụp media cũ vẫn có srcset mới. Chạy được trên DB trống.
 *   BASE=http://localhost:3000 node e2e/images.mjs
 */
import sharp from 'sharp'
import { adminSession, assert, BASE, createPage, editorContext, N, node, run, trackErrors } from './lib.mjs'

const admin = await adminSession()
// ảnh JPEG 3200x1800 có chi tiết (không nén quá nhỏ) để mọi cỡ đều được sinh
const W = 3200
const H = 1800
const raw = Buffer.alloc(W * H * 3)
for (let i = 0; i < raw.length; i++) raw[i] = (i * 2654435761) >>> 24
const jpg = await sharp(raw, { raw: { width: W, height: H, channels: 3 } }).jpeg({ quality: 85 }).toBuffer()

const form = new FormData()
form.append('file', new Blob([jpg], { type: 'image/jpeg' }), `anh-lon-${N}.jpg`)
form.append('_payload', JSON.stringify({ alt: 'Ảnh lớn' }))
const up = await (await fetch(`${BASE}/api/media`, { method: 'POST', headers: { Authorization: `JWT ${admin.token}` }, body: form })).json()
const m = up.doc
if (!m?.id) throw new Error('tải ảnh: ' + JSON.stringify(up).slice(0, 300))
const original = m.url
const full = { id: m.id, url: m.url, alt: m.alt, width: m.width, height: m.height, mimeType: m.mimeType, sizes: m.sizes }
// bản chụp cũ như trang lưu trước khi có cỡ 2400 / alt mới
const stale = { id: m.id, url: m.url, alt: 'alt cũ', width: m.width, height: m.height, mimeType: m.mimeType }

const tall = (id) => node(id, 'div', {}, [], { desktop: { height: '1400px' } })
const root = node('root', 'root', {}, [
  node('hero', 'image', { media: stale }, null, { desktop: { width: '100%' } }),
  tall('s1'),
  tall('s2'),
  tall('s3'),
  node('below', 'image', { media: full }, null, { desktop: { width: '480px' } }),
  node('gal', 'lightbox', { images: [{ media: full, caption: 'Ảnh lớn' }], columns: '3' }),
  node('crd', 'card', { media: full }, [], { desktop: { width: '480px' } }),
])
const page = await createPage(admin, { title: 'E2E ảnh', slug: 'e2e-images', root })

await run('images', async (b) => {
  assert(m.sizes?.xlarge?.url?.endsWith('.webp') && m.sizes.xlarge.width === 2400 && m.sizes.large.width === 1600, 'tải lên: sinh cỡ WebP 400/800/1600/2400')
  // ---- desktop ----
  const ctx = await editorContext(b, null, { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 })
  const pg = await ctx.newPage()
  const errs = trackErrors(pg)
  const requested = []
  pg.on('request', (r) => r.resourceType() === 'image' && requested.push(new URL(r.url()).pathname))
  await pg.goto(`${BASE}/${page.slug}`)
  const hero = pg.locator('img.n-hero')
  await hero.waitFor()
  await pg.waitForFunction(() => document.querySelector('img.n-hero')?.complete)
  const h = await hero.evaluate((el) => ({ loading: el.getAttribute('loading'), fp: el.getAttribute('fetchpriority'), srcset: el.getAttribute('srcset'), alt: el.alt, cur: el.currentSrc, w: el.getAttribute('width'), h: el.getAttribute('height') }))
  assert(h.loading === 'eager' && h.fp === 'high', 'ảnh đầu trang: tải ngay + fetchpriority=high')
  assert(h.srcset?.includes('2400w') && !h.srcset.includes(original), 'trang lưu bản chụp cũ: vẫn có srcset mới (2400w), không có ảnh gốc')
  assert(h.alt === 'Ảnh lớn', 'alt lấy từ thư viện Media mới nhất')
  assert(h.cur.endsWith(m.sizes.large.filename), `desktop 1440px: tải cỡ 1600 (${h.cur.split('/').pop()})`)
  assert(h.w === String(W) && h.h === String(H), 'có width/height -> không nhảy bố cục')
  const preload = await pg.locator('head link[rel="preload"][as="image"]').evaluateAll((els) => els.map((e) => ({ srcset: e.getAttribute('imagesrcset'), fp: e.getAttribute('fetchpriority') })))
  assert(preload.some((p) => p.srcset?.includes('2400w') && p.fp === 'high'), 'preload ảnh đầu trang trong <head>')
  const below = await pg.locator('img.n-below').evaluate((el) => ({ loading: el.getAttribute('loading'), sizes: el.getAttribute('sizes'), done: el.complete && el.naturalWidth > 0 }))
  assert(below.loading === 'lazy' && below.sizes.endsWith('480px'), 'ảnh phía dưới: lazy + sizes theo chiều rộng 480px')
  assert(!requested.includes(new URL(original, BASE).pathname), 'không tải ảnh gốc JPEG')
  await pg.locator('img.n-below').scrollIntoViewIfNeeded()
  await pg.waitForFunction(() => document.querySelector('img.n-below')?.complete && document.querySelector('img.n-below').naturalWidth > 0)
  assert((await pg.locator('img.n-below').evaluate((el) => el.currentSrc)).endsWith(m.sizes.card.filename), 'ảnh 480px: tải cỡ 800')
  await pg.locator('.n-gal .b-gallery-item').click()
  await pg.waitForFunction(() => document.querySelector('[data-lightbox-img]')?.getAttribute('src'))
  assert((await pg.locator('[data-lightbox-img]').getAttribute('src')).endsWith(m.sizes.xlarge.filename), 'lightbox mở cỡ 2400 (không phải ảnh gốc)')
  // thuộc tính width/height của ảnh không được ép chiều cao (ảnh Card giữ tỉ lệ 16/9 của CSS)
  const card = await pg.locator('.n-crd .b-card-media').evaluate((el) => el.getBoundingClientRect())
  assert(Math.abs(card.height - (card.width * 9) / 16) < 2, `ảnh Card giữ tỉ lệ 16/9 (${Math.round(card.width)}x${Math.round(card.height)})`)
  const heroBox = await pg.locator('img.n-hero').evaluate((el) => el.getBoundingClientRect())
  assert(Math.abs(heroBox.height - (heroBox.width * H) / W) < 2, 'ảnh rộng 100%: cao theo đúng tỉ lệ ảnh')
  assert(errs.length === 0, 'không lỗi JS ' + errs.join(' | '))
  await ctx.close()

  // ---- điện thoại (390px, màn hình nét x2) ----
  const mctx = await editorContext(b, null, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true })
  const mp = await mctx.newPage()
  await mp.goto(`${BASE}/${page.slug}`)
  await mp.waitForFunction(() => document.querySelector('img.n-hero')?.complete)
  assert((await mp.locator('img.n-hero').evaluate((el) => el.currentSrc)).endsWith(m.sizes.card.filename), 'điện thoại 390px x2: tải cỡ 800')
  await mctx.close()
})

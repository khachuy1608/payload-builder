/**
 * E2E đổi ngôn ngữ nội dung trong admin (Tiếng Việt / English):
 * hỏi trước khi bỏ thay đổi chưa lưu, lưu bản en không đụng bản vi, danh sách theo ngôn ngữ,
 * nút Mở Visual Builder / Xem thử giữ ngôn ngữ, global Cài đặt site, ngày giờ dd/MM/yyyy, ô Có/Không,
 * builder sửa bản en không đổi nội dung vi. Chạy được trên DB trống.
 *   BASE=http://localhost:3000 node e2e/admin-locale.mjs
 */
import { adminSession, assert, BASE, createPage, editorContext, N, node, run, trackErrors } from './lib.mjs'

const admin = await adminSession()
const api = async (path, init) => (await fetch(`${BASE}/api/${path}`, { headers: admin.H, ...init })).json()
const post = (await api('posts?locale=vi', { method: 'POST', body: JSON.stringify({ title: `Bài VI ${N}`, excerpt: 'Tóm tắt VI', published: true }) })).doc
if (!post?.id) throw new Error('tạo bài viết')
const page = await createPage(admin, { title: `Trang VI ${N}`, slug: 'e2e-locale', status: 'draft', root: node('root', 'root', {}, [node('h', 'heading', { text: 'Xin chào', tag: 'h1' })]) })

await run('admin-locale', async (b) => {
  const ctx = await editorContext(b, admin.token)
  const pg = await ctx.newPage()
  const errs = trackErrors(pg)
  const field = (name) => pg.locator(`#field-${name}`)
  const openLocales = async () => {
    await pg.locator('.localizer').first().click()
    await pg.locator('button:has(.localizer__locale-code):visible').first().waitFor()
  }
  const pick = async (code) => {
    await openLocales()
    await pg.locator(`button:has(.localizer__locale-code[data-locale="${code}"]):visible`).first().click()
  }
  const modal = pg.locator('.confirmation-modal', { hasText: 'Bỏ thay đổi chưa lưu?' })

  // ---- bộ chọn ngôn ngữ + chuyển khi chưa sửa: không hỏi ----
  // ngôn ngữ chọn lần trước được Payload nhớ theo người dùng -> mở rõ ?locale=vi
  await pg.goto(`${BASE}/admin/collections/posts/${post.id}?locale=vi`)
  await field('title').waitFor()
  assert((await pg.locator('.localizer').first().innerText()).includes('Tiếng Việt'), 'bộ chọn: Ngôn ngữ: Tiếng Việt')
  await pick('en')
  await pg.waitForURL(/locale=en/)
  await pg.waitForFunction(() => document.querySelector('#field-title')?.value === '')
  assert((await modal.count()) === 0, 'chưa sửa gì: chuyển ngay, không hỏi; bản en trống')

  // ---- có thay đổi chưa lưu: hỏi, “Ở lại” giữ nguyên, “Bỏ thay đổi” mới chuyển ----
  await field('title').fill(`Post EN ${N}`)
  await pick('vi')
  await modal.waitFor()
  assert((await modal.innerText()).includes('English') && (await modal.innerText()).includes('Tiếng Việt'), 'hộp thoại nêu ngôn ngữ đang sửa và ngôn ngữ chuyển tới')
  await modal.getByRole('button', { name: 'Ở lại để lưu' }).click()
  await modal.waitFor({ state: 'hidden' })
  assert(/locale=en/.test(pg.url()) && (await field('title').inputValue()) === `Post EN ${N}`, '“Ở lại để lưu”: giữ nội dung đang gõ')
  await pg.keyboard.press('Escape')
  // lưu bản en
  await field('excerpt').fill('Excerpt EN')
  await pg.keyboard.press('Control+s')
  await pg.locator('.toast-success, .payload-toast-item', { hasText: /thành công/ }).first().waitFor()
  const vi = await api(`posts/${post.id}?locale=vi&depth=0`)
  const en = await api(`posts/${post.id}?locale=en&fallback-locale=none&depth=0`)
  assert(vi.title === `Bài VI ${N}` && vi.excerpt === 'Tóm tắt VI' && en.title === `Post EN ${N}` && en.excerpt === 'Excerpt EN', 'lưu bản en không đụng bản vi')
  // sửa tiếp rồi chọn “Bỏ thay đổi và chuyển”
  await field('title').fill('Sẽ bỏ')
  await pick('vi')
  await modal.getByRole('button', { name: 'Bỏ thay đổi và chuyển' }).click()
  await pg.waitForURL(/locale=vi/)
  await pg.waitForFunction((t) => document.querySelector('#field-title')?.value === t, `Bài VI ${N}`)
  assert((await api(`posts/${post.id}?locale=en&fallback-locale=none&depth=0`)).title === `Post EN ${N}`, '“Bỏ thay đổi và chuyển”: sang bản vi, không lưu thay đổi bị bỏ')

  // ---- danh sách theo ngôn ngữ, ngày giờ, ô Có/Không ----
  await pg.goto(`${BASE}/admin/collections/posts?locale=en&where[id][equals]=${post.id}`)
  const row = pg.locator('table tbody tr').first()
  await row.waitFor()
  // ô ngày hiện “Đang tải...” trong chốc lát
  await pg.waitForFunction(() => !/Đang tải/.test(document.querySelector('table tbody tr')?.textContent ?? 'Đang tải'))
  const rowText = await row.innerText()
  assert(rowText.includes(`Post EN ${N}`), 'danh sách ở en: hiện tiêu đề en')
  assert(/\d{2}\/\d{2}\/\d{4}/.test(rowText) && !/AM|PM|tháng/.test(rowText), 'ngày dạng dd/MM/yyyy: ' + rowText.replace(/\s+/g, ' '))
  assert(/(^|\s)có(\s|$)/i.test(rowText) && !/đúng/i.test(rowText), 'ô tick hiện Có/Không')

  // ---- Trang ở en: nút Mở Visual Builder + Xem thử giữ ngôn ngữ ----
  await pg.goto(`${BASE}/admin/collections/pages/${page.id}?locale=en`)
  await pg.locator('a.pb-open-builder').waitFor()
  assert((await pg.locator('a.pb-open-builder').getAttribute('href')) === `/builder/${page.id}?locale=en`, 'Mở Visual Builder: ?locale=en')
  const preview = pg.locator('a[href*="/preview/enter"]').first()
  assert((await preview.getAttribute('href')).includes('locale=en'), 'Xem thử: &locale=en')

  // ---- global Cài đặt site cũng được hỏi ----
  await pg.goto(`${BASE}/admin/globals/site-settings?locale=en`)
  await field('siteDescription').fill(`EN desc ${N}`)
  await pick('vi')
  await modal.waitFor()
  await modal.getByRole('button', { name: 'Ở lại để lưu' }).click()
  assert(/locale=en/.test(pg.url()), 'Cài đặt site: hỏi trước khi bỏ thay đổi')

  // ---- builder: sửa bản en, bản vi giữ nguyên ----
  await pg.goto(`${BASE}/builder/${page.id}?locale=en`)
  const fr = pg.frameLocator('iframe.ed-iframe')
  await fr.locator('[data-node-id="h"]').waitFor()
  assert((await pg.locator('.ed-locale').inputValue()) === 'en', 'builder mở ở English')
  await fr.locator('[data-node-id="h"]').click()
  await pg.locator('.ed-right textarea').first().fill('Hello')
  await pg.getByRole('button', { name: 'Lưu nháp' }).click()
  let enContent = ''
  for (let t = 0; t < 40 && !enContent.includes('Hello'); t++) {
    await pg.waitForTimeout(500)
    enContent = JSON.stringify((await api(`pages/${page.id}?locale=en&fallback-locale=none&draft=true&depth=0`)).content ?? null)
  }
  assert(enContent.includes('Hello'), 'builder lưu được bản en: ' + enContent.slice(0, 160))
  const viPage = await api(`pages/${page.id}?locale=vi&draft=true&depth=0`)
  assert(JSON.stringify(viPage.content).includes('Xin chào') && !JSON.stringify(viPage.content).includes('Hello'), 'builder lưu bản en, nội dung vi giữ nguyên')
  assert(errs.length === 0, 'không lỗi JS ' + errs.join(' | '))
})

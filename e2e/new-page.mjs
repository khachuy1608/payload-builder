/**
 * E2E “Tạo trang” mở thẳng Visual Builder: nút Tạo mới ở admin -> /builder/new -> /builder/<id>,
 * tiêu đề/slug tự đặt theo heading đầu tiên khi lưu, slug không trùng, đã xuất bản thì giữ slug,
 * tự sửa tiêu đề thì thôi tự đặt. Chạy được trên DB trống.
 *   BASE=http://localhost:3000 node e2e/new-page.mjs
 */
import { adminSession, assert, BASE, editorContext, N, run, trackErrors } from './lib.mjs'

const admin = await adminSession()
const api = async (path) => (await fetch(`${BASE}/api/${path}`, { headers: admin.H })).json()
const draftOf = (id) => api(`pages/${id}?draft=true&depth=0`)

await run('new-page', async (b) => {
  const ctx = await editorContext(b, admin.token)
  const pg = await ctx.newPage()
  const errs = trackErrors(pg)
  const fr = pg.frameLocator('iframe.ed-iframe')
  const pageId = () => pg.url().match(/\/builder\/(\d+)/)?.[1]
  const save = async () => {
    const done = pg.waitForResponse((r) => /\/api\/pages\/\d+/.test(r.url()) && r.request().method() === 'PATCH')
    await pg.getByRole('button', { name: 'Lưu nháp' }).click()
    assert((await done).ok(), 'lưu nháp')
  }
  const setHeading = async (text) => {
    await fr.locator('h1').first().click()
    await pg.locator('.ed-right textarea').first().fill(text)
  }
  const useTemplate = async (id) => {
    await pg.locator(`[data-template="${id}"] .ed-tpl-card`).click()
    await fr.locator('h1').first().waitFor()
  }

  // ---- nút Tạo mới trong danh sách Trang (điều hướng phía client của admin) -> builder ----
  await pg.goto(`${BASE}/admin/collections/pages`)
  const create = pg.locator('a[href$="/collections/pages/create"]:visible').first()
  await create.waitFor()
  // chờ admin hydrate xong (Payload tự thêm ?limit= vào URL danh sách)
  await pg.waitForURL(/limit=/)
  await create.click()
  await pg.waitForURL(/\/builder\/\d+$/, { timeout: 60000 })
  const id1 = pageId()
  let d1 = await draftOf(id1)
  assert(d1.title === 'Trang mới' && /^trang-moi(-\d+)?$/.test(d1.slug) && d1.autoMeta === true && d1._status === 'draft', `Tạo mới: tạo bản nháp “Trang mới” (${d1.slug}) và mở thẳng Visual Builder`)
  await pg.locator('[role="dialog"][aria-label="Mẫu trang"]').waitFor()
  assert(true, 'trang trống: gợi ý chọn mẫu')

  // ---- lưu: tiêu đề + slug theo heading đầu tiên ----
  await useTemplate('about')
  await save()
  d1 = await draftOf(id1)
  assert(d1.title === 'Về chúng tôi' && /^ve-chung-toi(-\d+)?$/.test(d1.slug), `lưu: tiêu đề theo h1 “${d1.title}”, slug ${d1.slug}`)
  assert((await pg.locator('.ed-page-title strong').innerText()) === 'Về chúng tôi', 'thanh trên hiện tiêu đề mới')
  const name = `Công ty ABC ${N}`
  await setHeading(name)
  await save()
  d1 = await draftOf(id1)
  assert(d1.title === name && d1.slug === `cong-ty-abc-${N}`, 'sửa heading: tiêu đề + slug cập nhật theo')

  // ---- trang thứ hai cùng tiêu đề: slug không trùng ----
  await pg.goto(`${BASE}/builder/new`)
  await pg.waitForURL(/\/builder\/\d+$/)
  const id2 = pageId()
  assert(id2 !== id1, 'mỗi lần Tạo mới là một trang mới')
  await useTemplate('about')
  await setHeading(name)
  await save()
  const d2 = await draftOf(id2)
  assert(d2.title === name && d2.slug === `cong-ty-abc-${N}-2`, `trùng tiêu đề: slug thêm -2 (${d2.slug})`)

  // ---- tự sửa tiêu đề trong Cài đặt trang: thôi tự đặt ----
  await pg.keyboard.press('Escape')
  await pg.getByRole('button', { name: 'Cài đặt trang' }).click()
  const titleInput = pg.locator('.ed-right .ed-field', { hasText: 'Tiêu đề trang' }).locator('input')
  await titleInput.fill('Tên tôi đặt')
  await save()
  await setHeading('Heading khác')
  await save()
  const d2b = await draftOf(id2)
  assert(d2b.title === 'Tên tôi đặt' && d2b.autoMeta === false && d2b.slug === `cong-ty-abc-${N}-2`, 'tự đặt tên: giữ nguyên tiêu đề/slug khi heading đổi')

  // ---- trang đã xuất bản: tiêu đề vẫn theo heading, slug giữ nguyên ----
  await pg.goto(`${BASE}/builder/${id1}`)
  await fr.locator('h1').first().waitFor()
  await pg.getByRole('button', { name: 'Xuất bản', exact: true }).click()
  await pg.locator('.ed-toast', { hasText: 'Đã xuất bản' }).waitFor()
  await setHeading(`Đổi sau khi xuất bản ${N}`)
  await save()
  d1 = await draftOf(id1)
  assert(d1.title === `Đổi sau khi xuất bản ${N}` && d1.slug === `cong-ty-abc-${N}`, 'đã xuất bản: tiêu đề cập nhật, đường dẫn giữ nguyên')

  // ---- các lối tạo khác ----
  await pg.goto(`${BASE}/admin/collections/pages/create?locale=en`)
  await pg.waitForURL(/\/builder\/\d+\?locale=en$/)
  await fr.locator('body').waitFor()
  assert((await pg.locator('.ed-locale').inputValue()) === 'en', 'mở thẳng /admin/collections/pages/create?locale=en -> builder ở English')
  await pg.goto(`${BASE}/admin`)
  await pg.locator('.pb-dash__btn--primary').first().waitFor()
  assert((await pg.locator('.pb-dash__btn--primary').first().getAttribute('href')) === '/builder/new', 'Tổng quan: nút tạo trang mở builder')
  assert((await pg.locator('.pb-nav-shortcut', { hasText: 'Thêm trang' }).getAttribute('href')) === '/builder/new', 'menu: Thêm trang mở builder')
  assert(errs.length === 0, 'không lỗi JS ' + errs.join(' | '))
})

'use client'
/**
 * Payload gắn title = tên trường cho ô tick (rê chuột hiện “seo.noIndex”, “select-all”…) và aria-label rỗng.
 * Thay bằng nhãn tiếng Việt của trường để tooltip và trình đọc màn hình đều dễ hiểu.
 */
import { type ReactNode, useEffect } from 'react'

const FIELD_NAME = /^[\w.-]+$/

function labelFor(el: HTMLInputElement): string {
  const name = el.getAttribute('title') ?? ''
  if (name === 'select-all') return 'Chọn tất cả'
  if (el.closest('.select-row, td')) return 'Chọn dòng này'
  const field = el.closest('.field-type')
  return field?.querySelector('.field-label, label')?.textContent?.replace(/\*$/, '').trim() ?? ''
}

function fix(root: ParentNode) {
  for (const el of root.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) {
    const title = el.getAttribute('title')
    // đã sửa (kể cả nhãn một từ như “Email”) -> bỏ qua, tránh vòng lặp với MutationObserver
    if (title && el.dataset.pbTitle === title) continue
    const needs = (title && FIELD_NAME.test(title)) || (!title && !el.getAttribute('aria-label'))
    if (!needs) continue
    const label = labelFor(el)
    if (label) {
      el.dataset.pbTitle = label
      el.setAttribute('title', label)
      el.setAttribute('aria-label', label)
      el.removeAttribute('aria-labelledby')
    } else if (title) el.removeAttribute('title')
  }
}

export function CheckboxTitles({ children }: { children?: ReactNode }) {
  useEffect(() => {
    fix(document)
    let queued = false
    const obs = new MutationObserver(() => {
      if (queued) return
      queued = true
      requestAnimationFrame(() => {
        queued = false
        fix(document)
      })
    })
    obs.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['title'] })
    return () => obs.disconnect()
  }, [])
  return <>{children}</>
}

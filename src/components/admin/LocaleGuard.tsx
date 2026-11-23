'use client'
/**
 * Đổi ngôn ngữ nội dung (bộ chọn “Ngôn ngữ” góc trên) khi form có thay đổi chưa lưu: Payload chuyển ngay
 * và bỏ mất nội dung vừa nhập. Chặn lại, hỏi xác nhận bằng hộp thoại của admin rồi mới chuyển.
 * Gắn vào mọi collection/global qua admin.components.edit.beforeDocumentControls (payload.config.ts).
 */
import { ConfirmationModal, useFormModified, useLocale, useModal } from '@payloadcms/ui'
import { useRouter } from 'next/navigation'
import { useEffect, useRef, useState } from 'react'

const SLUG = 'pb-locale-guard'

export function LocaleGuard() {
  const modified = useFormModified()
  const current = useLocale()
  const { openModal } = useModal()
  const router = useRouter()
  const [target, setTarget] = useState<{ code: string; label: string } | null>(null)
  const state = useRef({ modified })
  state.current.modified = modified

  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const button = (e.target as Element | null)?.closest?.('button')
      // chỉ các mục trong danh sách ngôn ngữ (nút mở danh sách cũng có data-locale)
      const opt = button?.querySelector<HTMLElement>('.localizer__locale-code[data-locale]')
      if (!button || !opt || !state.current.modified) return
      e.preventDefault()
      e.stopPropagation()
      e.stopImmediatePropagation()
      setTarget({ code: opt.dataset.locale ?? '', label: button.textContent?.replace(/\s*\(\w+\)\s*$/, '').trim() ?? '' })
      // đóng danh sách ngôn ngữ (Escape) để không nổi đè lên hộp thoại
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))
      openModal(SLUG)
    }
    // pha capture ở document chạy trước trình xử lý click của React (gắn ở root)
    document.addEventListener('click', onClick, true)
    return () => document.removeEventListener('click', onClick, true)
  }, [openModal])

  // chuyển như bộ chọn của Payload: đổi ?locale= (giữ các tham số khác), không tải lại cả trang
  const go = () => {
    if (!target) return
    const params = new URLSearchParams(window.location.search)
    params.set('locale', target.code)
    setTarget(null)
    router.push(`${window.location.pathname}?${params.toString()}`)
  }

  return (
    <ConfirmationModal
      modalSlug={SLUG}
      heading="Bỏ thay đổi chưa lưu?"
      body={
        <p>
          Bạn đang sửa bản <strong>{typeof current.label === 'string' ? current.label : current.code}</strong> và chưa lưu. Chuyển sang <strong>{target?.label || target?.code}</strong> sẽ bỏ các thay đổi này. Hãy lưu trước nếu muốn giữ lại.
        </p>
      }
      cancelLabel="Ở lại để lưu"
      confirmLabel="Bỏ thay đổi và chuyển"
      onCancel={() => setTarget(null)}
      onConfirm={go}
    />
  )
}

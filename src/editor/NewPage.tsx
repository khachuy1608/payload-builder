'use client'
import { useEffect, useRef, useState } from 'react'
import { NEW_PAGE_TITLE } from '@/lib/autoMeta'
import { DEFAULT_LOCALE } from '@/lib/locale'

/** Tạo một trang nháp “Trang mới” (autoMeta) rồi chuyển vào Visual Builder */
export function NewPage({ locale, canCreate }: { locale: string; canCreate: boolean }) {
  const [error, setError] = useState(canCreate ? '' : 'Tài khoản chỉ xem không tạo được trang.')
  const started = useRef(false)

  useEffect(() => {
    if (!canCreate || started.current) return
    started.current = true
    void (async () => {
      try {
        const res = await fetch(`/api/pages?locale=${encodeURIComponent(locale)}&draft=true&depth=0`, {
          method: 'POST',
          credentials: 'include',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title: NEW_PAGE_TITLE, autoMeta: true, _status: 'draft' }),
        })
        const body = await res.json().catch(() => null)
        const id = body?.doc?.id
        if (!res.ok || id == null) throw new Error(body?.errors?.[0]?.message || `Lỗi ${res.status}`)
        window.location.replace(`/builder/${id}${locale === DEFAULT_LOCALE ? '' : `?locale=${encodeURIComponent(locale)}`}`)
      } catch (err) {
        setError(`Không tạo được trang: ${(err as Error).message}`)
      }
    })()
  }, [canCreate, locale])

  return (
    <div className="ed-newpage" role="status">
      {error ? (
        <>
          <p>{error}</p>
          <a className="ed-btn" href="/admin/collections/pages">
            Về danh sách trang
          </a>
        </>
      ) : (
        <p>Đang tạo trang mới…</p>
      )}
    </div>
  )
}

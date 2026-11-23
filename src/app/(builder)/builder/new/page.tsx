import config from '@payload-config'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { getPayload } from 'payload'
import { NewPage } from '@/editor/NewPage'
import { isStaffUser, roleOf } from '@/lib/access'
import { DEFAULT_LOCALE, isLocale } from '@/lib/locale'

export const dynamic = 'force-dynamic'

type Args = { searchParams: Promise<Record<string, string | string[] | undefined>> }

/** “Tạo trang” (admin, Tổng quan, menu): tạo bản nháp rồi mở thẳng Visual Builder, tiêu đề/slug tự đặt theo nội dung */
export default async function NewBuilderPage({ searchParams }: Args) {
  const sp = await searchParams
  const locale = isLocale(sp.locale) ? sp.locale : DEFAULT_LOCALE
  const payload = await getPayload({ config })
  const { user } = await payload.auth({ headers: await headers() })
  const self = `/builder/new${locale === DEFAULT_LOCALE ? '' : `?locale=${locale}`}`
  if (!user || !isStaffUser(user)) redirect(`/admin/login?redirect=${encodeURIComponent(self)}`)
  // tạo ở trình duyệt bằng POST (không tạo trang khi trình duyệt/bot chỉ tải trước đường dẫn)
  return <NewPage locale={locale} canCreate={roleOf(user) !== 'viewer'} />
}

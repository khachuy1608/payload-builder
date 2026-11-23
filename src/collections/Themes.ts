import type { Access, CollectionConfig } from 'payload'
import { canEdit, loggedIn, roleOf } from '../lib/access'
import { BUTTON_TOKEN_LABELS, COLOR_TOKEN_LABELS, FONT_TOKEN_LABELS, LAYOUT_TOKEN_LABELS, RADIUS_TOKEN_LABELS, SHADOW_TOKEN_LABELS, SPACING_TOKEN_LABELS, TEXT_TOKEN_LABELS, defaultTheme, normalizeTextStyles } from '../builder/theme'
import { revalidatePages } from '../lib/revalidate'

/** Preset chỉ đọc: người dùng nhân bản thành My Theme để chỉnh; viewer không sửa */
const notPreset: Access = ({ req: { user } }) => (user && roleOf(user) !== 'viewer' ? { isPreset: { not_equals: true } } : false)

const text = (name: string, label: string, defaultValue: string, description?: string) => ({
  name,
  label,
  type: 'text' as const,
  required: true,
  defaultValue,
  admin: { description },
})

export const Themes: CollectionConfig = {
  slug: 'themes',
  labels: { singular: 'Theme', plural: 'Theme' },
  admin: {
    group: 'Trang web',
    useAsTitle: 'name',
    defaultColumns: ['name', 'isPreset', 'owner', 'updatedAt'],
    description: 'Bộ màu, font, bo góc và kiểu nút cho cả site. Theme preset chỉ đọc – hãy nhân bản trong Visual Builder để chỉnh.',
  },
  access: { read: loggedIn, create: canEdit, update: notPreset, delete: notPreset },
  fields: [
    { name: 'name', label: 'Tên theme', type: 'text', required: true, maxLength: 80 },
    { name: 'isPreset', label: 'Preset (chỉ đọc)', type: 'checkbox', defaultValue: false, admin: { position: 'sidebar', readOnly: true } },
    { name: 'owner', label: 'Chủ sở hữu', type: 'relationship', relationTo: 'users', admin: { position: 'sidebar', readOnly: true } },
    {
      name: 'colors',
      label: 'Màu',
      type: 'group',
      fields: Object.entries(COLOR_TOKEN_LABELS).map(([k, label]) => text(k, label, defaultTheme.colors[k], 'Mã màu CSS, ví dụ #4f46e5')),
    },
    {
      name: 'fonts',
      label: 'Phông chữ',
      type: 'group',
      fields: Object.entries(FONT_TOKEN_LABELS).map(([k, label]) => text(k, label, defaultTheme.fonts[k], 'Danh sách font CSS, ví dụ "Inter", sans-serif')),
    },
    {
      name: 'fontUrl',
      label: 'Stylesheet font ngoài (https)',
      type: 'text',
      admin: { description: 'Ví dụ link Google Fonts. Để trống nếu dùng font hệ thống.' },
    },
    {
      name: 'radius',
      label: 'Bo góc',
      type: 'group',
      fields: Object.entries(RADIUS_TOKEN_LABELS).map(([k, label]) => text(k, label, defaultTheme.radius[k])),
    },
    {
      name: 'button',
      label: 'Kiểu nút',
      type: 'group',
      fields: [
        text('radius', BUTTON_TOKEN_LABELS.radius, defaultTheme.button.radius, 'Ví dụ 8px hoặc 999px (tròn)'),
        {
          name: 'weight',
          label: BUTTON_TOKEN_LABELS.weight,
          type: 'select',
          required: true,
          defaultValue: '600',
          options: ['400', '500', '600', '700', '800'].map((v) => ({ label: v, value: v })),
        },
        {
          name: 'transform',
          label: BUTTON_TOKEN_LABELS.transform,
          type: 'select',
          required: true,
          defaultValue: 'none',
          options: [
            { label: 'Bình thường', value: 'none' },
            { label: 'IN HOA', value: 'uppercase' },
            { label: 'Viết Hoa Đầu', value: 'capitalize' },
          ],
        },
      ],
    },
    {
      name: 'spacing',
      label: 'Khoảng cách (--space-*)',
      type: 'group',
      fields: Object.entries(SPACING_TOKEN_LABELS).map(([k, label]) => text(k, `${label} (${k})`, defaultTheme.spacing[k])),
    },
    {
      name: 'text',
      label: 'Cỡ chữ (--text-*)',
      type: 'group',
      fields: Object.entries(TEXT_TOKEN_LABELS).map(([k, label]) => text(k, label, defaultTheme.text[k])),
    },
    {
      name: 'shadow',
      label: 'Bóng đổ (--shadow-*)',
      type: 'group',
      fields: Object.entries(SHADOW_TOKEN_LABELS).map(([k, label]) => text(k, label, defaultTheme.shadow[k])),
    },
    {
      name: 'layout',
      label: 'Bố cục',
      type: 'group',
      fields: Object.entries(LAYOUT_TOKEN_LABELS).map(([k, label]) => text(k, label, defaultTheme.layout[k])),
    },
    {
      name: 'textStyles',
      label: 'Kiểu chữ đặt tên (JSON)',
      type: 'json',
      defaultValue: defaultTheme.textStyles,
      admin: { description: 'Mảng { name, label, fontFamily?, fontSize, fontWeight, lineHeight, letterSpacing?, textTransform?, color? }. Chỉnh thuận tiện hơn trong Visual Builder → Theme.' },
    },
  ],
  hooks: {
    afterChange: [
      ({ doc }) => {
        revalidatePages()
        return doc
      },
    ],
    afterDelete: [
      ({ doc }) => {
        revalidatePages()
        return doc
      },
    ],
    beforeChange: [
      ({ data, req, operation }) => {
        if (!data) return data
        if ('textStyles' in data) data.textStyles = normalizeTextStyles(data.textStyles, [])
        // chỉ seed (không có user) mới tạo được preset
        if (req.user) data.isPreset = false
        if (operation === 'create') data.owner = req.user?.id ?? null
        else if ('owner' in data) delete data.owner
        return data
      },
    ],
  },
}

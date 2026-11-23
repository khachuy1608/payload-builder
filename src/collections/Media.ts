import type { CollectionConfig } from 'payload'
import { canEdit } from '../lib/access'
import { revalidatePages } from '../lib/revalidate'
import { DOCUMENT_MIME_TYPES } from '../builder/files'

export const Media: CollectionConfig = {
  slug: 'media',
  labels: { singular: 'Tệp media', plural: 'Thư viện media' },
  admin: { group: 'Trang web' },
  access: {
    read: () => true,
    create: canEdit,
    update: canEdit,
    delete: canEdit,
  },
  upload: {
    staticDir: 'media',
    // ảnh, video và tài liệu (PDF, Excel, Word, CSV…) cho block Xem file
    mimeTypes: ['image/*', 'video/mp4', 'video/webm', ...DOCUMENT_MIME_TYPES],
    // Ảnh tối ưu: sinh sẵn 4 cỡ WebP, block Image/Card/Avatar dùng srcset
    imageSizes: [
      { name: 'thumbnail', width: 400, formatOptions: { format: 'webp', options: { quality: 80 } } },
      { name: 'card', width: 800, formatOptions: { format: 'webp', options: { quality: 80 } } },
      { name: 'large', width: 1600, formatOptions: { format: 'webp', options: { quality: 82 } } },
      // ảnh tràn màn hình trên màn hình nét cao (1440px x2); ảnh gốc nhỏ hơn thì không sinh
      { name: 'xlarge', width: 2400, formatOptions: { format: 'webp', options: { quality: 78 } } },
    ],
    adminThumbnail: 'thumbnail',
  },
  fields: [{ name: 'alt', label: 'Mô tả ảnh (alt)', type: 'text' }],
  hooks: {
    afterChange: [
      ({ doc }) => {
        revalidatePages()
        return doc
      },
    ],
  },
}

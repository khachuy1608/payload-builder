import { withPayload } from '@payloadcms/next/withPayload'

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Tạo bản chạy độc lập (.next/standalone) cho Docker image gọn nhẹ
  output: 'standalone',
  // “Tạo mới” Trang trong admin: mở thẳng Visual Builder (tiêu đề/slug tự đặt theo nội dung, sửa sau)
  async redirects() {
    return [{ source: '/admin/collections/pages/create', destination: '/builder/new', permanent: false }]
  },
  images: {
    remotePatterns: [{ protocol: 'https', hostname: '**' }],
  },
}

export default withPayload(nextConfig, { devBundleServerPackages: false })

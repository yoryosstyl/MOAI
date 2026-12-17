/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  async rewrites() {
    return {
      beforeFiles: [
        // WE/MERGE game lives as a static page in public/we-merge/
        { source: '/we-merge', destination: '/we-merge/index.html' },
      ],
    }
  },
}

module.exports = nextConfig

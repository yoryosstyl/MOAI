/** @type {import('next').NextConfig} */
const nextConfig = {
  // Set by the Dockerfile: a small self-contained server for our own machine.
  output: process.env.NEXT_STANDALONE ? 'standalone' : undefined,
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

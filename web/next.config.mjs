export default {
  compress: false,
  experimental: { cpus: 2, proxyTimeout: 280000 },
  async rewrites() {
    return [
      {
        source: "/api/:path*",
        destination:
          (process.env.INTERNAL_API || "http://127.0.0.1:8000") + "/api/:path*",
      },
    ];
  },
};

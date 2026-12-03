import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  output: 'standalone',
  transpilePackages: ['@cilqe/generated-types'],
  experimental: {
    proxyClientMaxBodySize: '30mb',
  },
};

export default nextConfig;

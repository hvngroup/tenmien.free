/** @type {import('next').NextConfig} */
const nextConfig = {
  // postgres + playwright là server-only; đừng bundle vào client.
  serverExternalPackages: ['postgres', 'playwright'],
};

export default nextConfig;

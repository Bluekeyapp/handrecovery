/** @type {import('next').NextConfig} */
// BASE_PATH lets the same build run at a sub-path, e.g. "/handrecovery" on GitHub Pages.
const basePath = (process.env.BASE_PATH || "").replace(/\/$/, "");

const nextConfig = {
  // Static export: the whole app is client-side and local-first (IndexedDB).
  // No server ever receives personal or medical data.
  output: "export",
  trailingSlash: true,
  basePath,
  env: { NEXT_PUBLIC_BUILD: new Date().toISOString().slice(0, 16).replace("T", " "), NEXT_PUBLIC_BASE_PATH: basePath },
  images: { unoptimized: true },
  reactStrictMode: true,
};
export default nextConfig;

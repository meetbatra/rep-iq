import type { NextConfig } from "next";

const nextConfig: import('next').NextConfig = {
  transpilePackages: ['@mediapipe/tasks-vision']
};

export default nextConfig;

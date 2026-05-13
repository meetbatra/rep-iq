import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  transpilePackages: ['@mediapipe/tasks-vision'],
  // Required by kokoro-js / transformers.js when running in the browser.
  // See: https://huggingface.co/docs/transformers.js/en/tutorials/next
  webpack: (config) => {
    config.resolve.alias = {
      ...config.resolve.alias,
      // Prevent node-only ONNX runtime from being bundled for the browser
      "onnxruntime-node$": false,
      // Prevent sharp (image processing, server-only) from being bundled
      "sharp$": false,
    };
    return config;
  },
};

export default nextConfig;

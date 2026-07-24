import type { NextConfig } from "next";

const config: NextConfig = {
  reactStrictMode: true,
  transpilePackages: ["@ai-quotations/shared"],
  // I sorgenti di packages/shared usano import con estensione .js (convenzione NodeNext) ma i
  // file sono .ts: mappa .js -> .ts così webpack risolve i loro import interni (tsx/vitest lo
  // fanno già da soli). Necessario da quando web consuma shared (T5.1).
  webpack: (webpackConfig) => {
    webpackConfig.resolve.extensionAlias = {
      ".js": [".ts", ".tsx", ".js"],
      ".mjs": [".mts", ".mjs"],
    };
    return webpackConfig;
  },
};

export default config;

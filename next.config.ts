import type { NextConfig } from 'next';

const config: NextConfig = {
  // The dev badge covers the bottom buttons at phone size.
  devIndicators: false,
  agentRules: false,
  // These load their own files at run time, so they must not be bundled.
  serverExternalPackages: ['@electric-sql/pglite', 'pg'],
};
export default config;

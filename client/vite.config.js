import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'FUNMOV_');
  const target = env.FUNMOV_API_TARGET || 'http://127.0.0.1:3000';
  return { server: { proxy: { '/api': target } } };
});

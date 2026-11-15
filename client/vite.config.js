import { defineConfig, loadEnv } from 'vite';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'FUNMOV_');
  return { server: { proxy: { '/api': env.FUNMOV_API_TARGET || 'http://127.0.0.1:3000' } } };
});

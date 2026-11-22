import { defineConfig, loadEnv } from 'vite';
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'MINECRAFTRENTER_');
  return { server: { proxy: { '/api': env.MINECRAFTRENTER_API_TARGET || 'http://127.0.0.1:3306' } } };
});

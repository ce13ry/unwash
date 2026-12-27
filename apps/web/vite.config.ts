import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { validatePublicEnvironment } from './src/environment.js';

export default defineConfig(({ mode }) => {
  const environment = loadEnv(mode, process.cwd(), 'VITE_');
  validatePublicEnvironment(environment);

  return {
    plugins: [react()],
    build: { sourcemap: 'hidden' },
    server: {
      proxy: {
        '/api': `http://127.0.0.1:${process.env.API_PORT ?? '8787'}`,
      },
    },
  };
});

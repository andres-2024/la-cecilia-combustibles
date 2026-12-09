import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = fileURLToPath(new URL('.', import.meta.url));

// base './' → el sitio funciona en cualquier carpeta (GitHub Pages sirve el proyecto en /nombre-del-repo/).
export default defineConfig({
  plugins: [react()],
  base: './',
  build: {
    outDir: process.env.SALIDA || 'dist',
    emptyOutDir: true,
    rollupOptions: {
      // Dos páginas: el sitio (index.html) y el panel de gestión (admin.html).
      input: { index: resolve(__dirname, 'index.html'), admin: resolve(__dirname, 'admin.html') },
      // Librerías en archivos aparte: cambian poco y el navegador las guarda en caché entre versiones del sitio.
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return;
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return 'react';
          if (id.includes('@supabase') || id.includes('node_modules/@supabase')) return 'supabase';
          if (id.includes('qrcode-generator')) return 'qr';
        }
      }
    }
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: './src/test/setup.js',
    css: false
  }
});

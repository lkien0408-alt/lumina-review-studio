import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  build: {
    chunkSizeWarningLimit: 700,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules')) {
            if (id.includes('/three/') || id.includes('\\three\\')) return 'vendor-three';
            if (id.includes('framer-motion') || id.includes('motion-')) return 'vendor-motion';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('/react-dom/') || id.includes('\\react-dom\\') || id.includes('/react/') || id.includes('\\react\\')) {
              return 'vendor-react';
            }
          }
          return undefined;
        },
      },
    },
  },
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:4310',
        changeOrigin: true,
      },
      '/media': {
        target: 'http://localhost:4310',
        changeOrigin: true,
      },
      '/ws': {
        target: 'http://localhost:4310',
        ws: true,
        changeOrigin: true,
      },
    },
  },
});

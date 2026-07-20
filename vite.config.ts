import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, '.', '');
  return {
    plugins: [react(), tailwindcss()],
    define: {
      'process.env.GEMINI_API_KEY': JSON.stringify(env.GEMINI_API_KEY),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
    build: {
      // Configuración de Rollup para optimizar el tamaño de los chunks
      rollupOptions: {
        output: {
          manualChunks: {
            // Separa las librerías principales de la vista y el DOM
            vendor: ['react', 'react-dom', 'react-router-dom'],
            // Separa el motor de animaciones pesadas
            animations: ['framer-motion', 'motion/react'],
            // Aísla los componentes de iconos para que no inflen el bundle principal
            icons: ['lucide-react'],
          },
        },
      },
      // Eleva ligeramente el límite de advertencia si los assets de IA siguen siendo robustos
      chunkSizeWarningLimit: 800,
    },
  };
});
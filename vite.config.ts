import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig, loadEnv} from 'vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // The Mapbox token can arrive as VITE_MAPBOX_PUBLIC_TOKEN or MAPBOX_ACCESS_TOKEN.
  const mapboxToken = (env.VITE_MAPBOX_PUBLIC_TOKEN || env.MAPBOX_ACCESS_TOKEN || process.env.VITE_MAPBOX_PUBLIC_TOKEN || process.env.MAPBOX_ACCESS_TOKEN || '').trim();
  return {
    plugins: [react(), tailwindcss()],
    envPrefix: ['VITE_', 'NEXT_PUBLIC_'],
    define: {
      'process.env.NEXT_PUBLIC_SUPABASE_URL': JSON.stringify(env.NEXT_PUBLIC_SUPABASE_URL || 'https://jglveforpqhioxpambbq.supabase.co'),
      'process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY': JSON.stringify(env.NEXT_PUBLIC_SUPABASE_ANON_KEY || 'sb_publishable_usAlnI8l2JjcgwOIiWbgRw_ZUKVJ2C3'),
      'import.meta.env.VITE_MAPBOX_PUBLIC_TOKEN': JSON.stringify(mapboxToken),
    },
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
      dedupe: ['react', 'react-dom', 'react/jsx-runtime', 'react-dom/client'],
    },
    build: {
      rollupOptions: {
        output: {
          // Split large, rarely changing dependencies into stable vendor chunks.
          // This shrinks the initial entry chunk and keeps vendor files cached across app deploys.
          manualChunks: (id) => {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) return 'vendor-react';
            if (id.includes('@supabase')) return 'vendor-supabase';
            if (id.includes('motion-dom') || id.includes('motion-utils')) return 'vendor-motion';
            if (/node_modules\/motion\//.test(id) || id.includes('framer-motion')) return 'vendor-motion';
            if (id.includes('i18next')) return 'vendor-i18n';
            if (id.includes('lucide-react')) return 'vendor-icons';
            if (id.includes('react-markdown') || /node_modules\/(remark|mdast|micromark|unist|unified|hast)/.test(id)) return 'vendor-markdown';
            return undefined;
          },
          chunkFileNames: (chunkInfo) => {
            let name = chunkInfo.name || '';
            if (name.includes('Error')) {
              name = name.replace(/Error/g, 'Err');
            }
            return `assets/${name}-[hash].js`;
          },
          assetFileNames: (assetInfo) => {
            let name = assetInfo.name || '';
            if (name.includes('Error')) {
              name = name.replace(/Error/g, 'Err');
            }
            return `assets/${name}-[hash].[ext]`;
          }
        }
      }
    },
    server: {
      allowedHosts: true,
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});

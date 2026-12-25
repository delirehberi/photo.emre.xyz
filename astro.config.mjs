// @ts-check
import { defineConfig } from 'astro/config';
import cloudflare from '@astrojs/cloudflare';
import react from '@astrojs/react';
import tailwindcss from '@tailwindcss/vite';
import { ASTRO_CSP_DIRECTIVES } from './src/lib/security/headers.ts';

// https://astro.build/config
export default defineConfig({
  site: 'https://photo.emre.xyz',
  output: 'server',
  experimental: {
    csp: {
      algorithm: 'SHA-256',
      directives: [...ASTRO_CSP_DIRECTIVES],
      scriptDirective: {
        resources: ["'self'"],
        strictDynamic: false,
      },
      styleDirective: {
        resources: ["'self'", "'unsafe-inline'", 'https:'],
      },
    },
  },
  adapter: cloudflare({
    imageService: 'passthrough',
  }),
  i18n: {
    defaultLocale: 'tr',
    locales: ['tr', 'en'],
    routing: {
      prefixDefaultLocale: false,
      redirectToDefaultLocale: false,
    },
  },
  integrations: [react()],
  vite: {
    plugins: [tailwindcss()],
    resolve: {
      alias: {
        '@': '/src',
        'react-dom/server': 'react-dom/server.edge',
      },
    },
    optimizeDeps: {
      include: [
        'zod',
        'nostr-tools',
        'lucide-react',
        'clsx',
        'tailwind-merge',
        'class-variance-authority',
      ],
    },
    ssr: {
      noExternal: ['zod'],
    },
  },
});

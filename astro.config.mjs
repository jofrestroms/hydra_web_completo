// @ts-check
import { defineConfig } from 'astro/config';

export default defineConfig({
  output: 'static',
  site: process.env.PUBLIC_WEB_URL || 'https://hydra-web-completo.onrender.com',
  server: {
    port: 4321,
  },
});

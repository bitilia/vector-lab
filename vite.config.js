import { defineConfig } from 'vite';
import { resolve } from 'node:path';

// "/embed" without the trailing slash would otherwise fall back to the main page
const embedSlash = {
  name: 'embed-slash',
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (req.url === '/embed' || req.url?.startsWith('/embed?')) {
        res.statusCode = 301;
        res.setHeader('Location', req.url.replace('/embed', '/embed/'));
        res.end();
        return;
      }
      next();
    });
  },
};

export default defineConfig({
  base: '/',
  plugins: [embedSlash],
  server: { port: 5173, open: false },
  build: {
    target: 'es2022',
    modulePreload: { polyfill: false },
    rollupOptions: {
      input: { main: resolve(import.meta.dirname, 'index.html'), embed: resolve(import.meta.dirname, 'embed/index.html') },
    },
  },
});

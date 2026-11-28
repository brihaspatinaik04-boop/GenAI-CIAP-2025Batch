import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import dotenv from 'dotenv';
import { handleRestApi } from './server/restRouter';

dotenv.config();

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'minutecraft-rest-api-middleware',
      configureServer(server) {
        server.middlewares.use(async (req, res, next) => {
          if (req.url && req.url.startsWith('/api')) {
            await handleRestApi(req, res, next);
          } else {
            next();
          }
        });
      }
    }
  ],
  server: {
    port: 3000,
    host: true
  }
});

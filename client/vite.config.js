import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    // changeOrigin: false garde l'en-tête Host d'origine (localhost:5173), ce que vérifie le contrôle anti-CSRF du serveur.
    proxy: { '/api': { target: 'http://localhost:4000', changeOrigin: false } },
  },
});

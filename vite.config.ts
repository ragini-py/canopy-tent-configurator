import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    headers: {
      // Explicitly allow embedding in partner storefronts during local/demo testing
      'Access-Control-Allow-Origin': '*',
    },
  },
});

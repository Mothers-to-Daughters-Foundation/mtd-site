import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

// Match the "@/..." import alias from tsconfig.json.
export default defineConfig({
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
});

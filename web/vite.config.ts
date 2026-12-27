import { defineConfig } from 'vite'
import { fileURLToPath } from 'node:url'

export default defineConfig({
  esbuild: { jsx: 'automatic', jsxImportSource: '@gamegod' },
  build: { rollupOptions: { output: {
    manualChunks(id) { if(id.endsWith('/i18n/en.json')) return 'english' },
  } } },
  resolve: { alias: { '@gamegod': fileURLToPath(new URL('./i18n',import.meta.url)) } },
})

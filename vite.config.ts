import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// Chrome loads a content script as one plain file, so it is built by itself, with nothing to import.
const content = {
  publicDir: false as const,
  build: {
    target: 'chrome120',
    emptyOutDir: false,
    lib: { entry: 'src/content.ts', formats: ['iife' as const], name: 'content', fileName: () => 'content.js' },
  },
}

export default defineConfig(({ mode }) =>
  mode === 'content'
    ? content
    : {
        base: './',
        plugins: [react()],
        build: {
          target: 'chrome120',
          modulePreload: false,
          rollupOptions: {
            input: { panel: 'panel.html', background: 'src/background.ts' },
            output: { entryFileNames: '[name].js', assetFileNames: 'assets/[name]-[hash][extname]' },
          },
        },
      },
)

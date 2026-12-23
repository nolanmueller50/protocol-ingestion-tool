import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

export default defineConfig({
  plugins: [react()],
  // Company files live in source-data. Never let the dev server hand them out.
  server: { fs: { deny: ['.env', '.env.*', '**/source-data/**', '**/*.zip', '**/.git/**'] } },
})

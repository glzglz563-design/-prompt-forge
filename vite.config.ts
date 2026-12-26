import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

// base './' 使用相对路径：可部署到 GitHub Pages 子路径，也可本地打开 dist/index.html
export default defineConfig({
  plugins: [react()],
  base: './',
})

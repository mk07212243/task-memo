import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vite'

// 読み込み元と通信先を、使うものだけに絞る。
// apis.google.com と firebaseapp.com は Google ログインのポップアップに必要。
const policy = [
  "default-src 'none'",
  "script-src 'self' https://apis.google.com",
  "style-src 'self'",
  "img-src 'self' data:",
  "manifest-src 'self'",
  "connect-src 'self' https://firestore.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://apis.google.com",
  'frame-src https://task-memo-d7a78.firebaseapp.com',
  "base-uri 'none'",
  "form-action 'none'",
].join('; ')

const contentSecurityPolicy: Plugin = {
  name: 'content-security-policy',
  apply: 'build',
  transformIndexHtml: () => [
    {
      tag: 'meta',
      attrs: { 'http-equiv': 'Content-Security-Policy', content: policy },
      injectTo: 'head-prepend',
    },
  ],
}

export default defineConfig({
  base: './',
  plugins: [react(), contentSecurityPolicy],
  build: {
    target: 'es2023',
    chunkSizeWarningLimit: 800,
    rollupOptions: { input: ['index.html', 'prf-check.html'] },
  },
})

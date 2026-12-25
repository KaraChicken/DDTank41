export default defineNuxtConfig({
  compatibilityDate: '2026-12-25',
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],
  app: { baseURL: '/DDTank41/' },
  nitro: { prerender: { routes: ['/', '/map'] } },
  typescript: { strict: true, typeCheck: true },
})

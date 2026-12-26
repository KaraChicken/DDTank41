export default defineNuxtConfig({
  compatibilityDate: '2026-12-25',
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],
  app: { baseURL: process.env.NUXT_APP_BASE_URL || '/DDTank41/' },
  runtimeConfig: {
    databasePath: '.data/ddtank.sqlite',
  },
  nitro: { prerender: { routes: ['/', '/map'] } },
  typescript: { strict: true, typeCheck: true },
})

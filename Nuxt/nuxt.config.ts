export default defineNuxtConfig({
  compatibilityDate: '2026-12-25',
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],
  app: { baseURL: '/DDTank41/' },
  runtimeConfig: {
    databasePath: process.env.NUXT_DB_PATH || '.data/ddtank.sqlite',
  },
  nitro: { prerender: { routes: ['/', '/map'] } },
  typescript: { strict: true, typeCheck: true },
})

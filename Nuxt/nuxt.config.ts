export default defineNuxtConfig({
  compatibilityDate: '2026-12-25',
  devtools: { enabled: true },
  css: ['~/assets/css/main.css'],
  typescript: {
    strict: true,
    typeCheck: true,
  },
})

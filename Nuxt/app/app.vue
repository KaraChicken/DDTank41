<script setup lang="ts">
const route = useRoute()
const appBaseURL = useRuntimeConfig().app.baseURL.endsWith('/') ? useRuntimeConfig().app.baseURL : useRuntimeConfig().app.baseURL + '/'
</script>

<template>
  <div :style="{ '--legacy-bg-image': 'url(' + appBaseURL + 'legacy-assets/bg.jpg)' }">
    <header v-if="route.path !== '/' && route.path !== '/game'" class="site-header">
      <NuxtLink class="brand" to="/">DDTank41 <span>Nuxt</span></NuxtLink>
      <nav class="site-nav" aria-label="主要導覽">
        <NuxtLink to="/" class="nav-link">首頁</NuxtLink>
        <NuxtLink to="/lobby" class="nav-link">進入遊戲</NuxtLink>
        <NuxtLink to="/map" class="map-button">研究地圖</NuxtLink>
      </nav>
    </header>
    <NuxtPage />
  </div>
</template>

<script setup lang="ts">
const route = useRoute()
</script>

<template>
  <div>
    <header v-if="route.path !== '/'" class="site-header">
      <NuxtLink class="brand" to="/">DDTank41 <span>Nuxt</span></NuxtLink>
      <nav class="site-nav" aria-label="主要導覽">
        <NuxtLink to="/" class="nav-link">首頁</NuxtLink>
        <NuxtLink to="/lobby" class="nav-link">大廳</NuxtLink>
        <NuxtLink to="/guild" class="nav-link">公會</NuxtLink>
        <NuxtLink to="/inventory" class="nav-link">背包</NuxtLink>
        <NuxtLink to="/map" class="map-button">研究地圖</NuxtLink>
      </nav>
    </header>
    <NuxtPage />
  </div>
</template>

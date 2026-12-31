<script setup lang="ts">
await navigateTo('/game', { replace: true })
</script>

<template>
  <main class="page">
    <p class="lead">正在開啟原有 SWF 遊戲客戶端…</p>
    <NuxtLink to="/game">如果沒有自動跳轉，請按此進入遊戲。</NuxtLink>
  </main>
</template>

<script setup lang="ts">
const scope = [
  '以 Nuxt 逐步取代舊有 Web 前端呈現層',
  '保留既有 C# 遊戲服務與 SQL Server 作為現況基準',
  '先盤點舊頁面、路由、登入流程與 API 契約，再逐項移植',
]
</script>

<template>
  <main class="page">
    <section class="hero">
      <p class="eyebrow">DDTank 4.1 · Modernization track</p>
      <h1>DDTank Web 重構實驗</h1>
      <p class="lead">
        這是從 main 分支建立的 Nuxt 平行實作入口。現階段只建立前端骨架，
        尚未連接正式遊戲服務或資料庫。
      </p>
    </section>

    <section class="panel">
      <h2>重構原則</h2>
      <ul>
        <li v-for="item in scope" :key="item">{{ item }}</li>
      </ul>
    </section>

    <p class="notice">
      狀態：初始化完成；既有 API、驗證方式與資料模型仍待原始碼盤點。
    </p>
  </main>
</template>

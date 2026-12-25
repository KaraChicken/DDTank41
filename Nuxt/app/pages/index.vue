<script setup lang="ts">
const surfaces = [
  {
    title: '管理後台',
    source: 'GameAdmin · ASP.NET Web Forms',
    status: '第一候選遷移面',
    description: '先盤點頁面、權限與管理操作，再挑選唯讀頁面做垂直切片。',
  },
  {
    title: '遊戲請求端點',
    source: 'Tank.Request · ASP.NET handlers',
    status: '相容性邊界',
    description: '保留既有請求與 XML 契約；確認行為後才設計新的 server-side API。',
  },
  {
    title: '遊戲入口與客戶端',
    source: 'Tank.Flash · Loading.swf',
    status: '獨立重構議題',
    description: 'Nuxt 可承接入口頁，但不能直接取代 Flash runtime、遊戲畫面與客戶端協定。',
  },
]
</script>

<template>
  <main class="page">
    <section class="hero">
      <p class="eyebrow">DDTank 4.1 · DDT-For-JS</p>
      <h1>前端現代化實驗</h1>
      <p class="lead">
        從 main 分支建立的 Nuxt 平行實作。舊有 C# 服務與 SQL 行為暫時維持不變，
        先建立前端邊界與可驗證的遷移切片。
      </p>
    </section>

    <section class="surface-list" aria-label="Legacy application surfaces">
      <article v-for="surface in surfaces" :key="surface.title" class="panel">
        <div class="panel-heading">
          <h2>{{ surface.title }}</h2>
          <span>{{ surface.status }}</span>
        </div>
        <p class="source">{{ surface.source }}</p>
        <p>{{ surface.description }}</p>
      </article>
    </section>

    <p class="notice">
      目前狀態：Nuxt 骨架與來源盤點已提交；尚未連接正式 API，也未宣稱可取代舊系統。
    </p>
  </main>
</template>

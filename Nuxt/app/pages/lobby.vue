<script setup lang="ts">
interface LobbyResponse {
  data: {
    character: { id: number; nickname: string; grade: number; gp: number; attack: number; defence: number; agility: number; luck: number; guild_name: string | null }
    servers: Array<{ id: number; server_code: string; display_name: string; status: string }>
  }
}

const lobby = ref<LobbyResponse['data'] | null>(null)
const errorMessage = ref('')
onMounted(async () => {
  try { lobby.value = (await $fetch<LobbyResponse>('/api/v1/lobby')).data }
  catch (error) { errorMessage.value = (error as { data?: { statusMessage?: string } }).data?.statusMessage || '大廳資料載入失敗。' }
})
</script>

<template>
  <main class="feature-page">
    <header class="feature-heading"><p class="feature-kicker">GAME CENTER</p><h1>遊戲大廳</h1><p>角色狀態、伺服器入口與社群功能集中在這裡。</p></header>
    <p v-if="errorMessage" class="feature-alert">{{ errorMessage }} <NuxtLink to="/">返回登入</NuxtLink></p>
    <template v-if="lobby">
      <section class="feature-card character-card">
        <div><span class="feature-label">目前角色</span><h2>{{ lobby.character.nickname }}</h2><p>等級 {{ lobby.character.grade }} · GP {{ lobby.character.gp.toLocaleString() }} · {{ lobby.character.guild_name || '尚未加入公會' }}</p></div>
        <div class="character-stats"><span>攻擊 <b>{{ lobby.character.attack }}</b></span><span>防禦 <b>{{ lobby.character.defence }}</b></span><span>敏捷 <b>{{ lobby.character.agility }}</b></span><span>幸運 <b>{{ lobby.character.luck }}</b></span></div>
      </section>
      <section class="feature-actions"><NuxtLink class="feature-tile" to="/guild"><span>公會</span><strong>尋找夥伴與管理公會</strong><small>查看公會、成員及申請</small></NuxtLink><NuxtLink class="feature-tile" to="/inventory"><span>背包</span><strong>查看道具與裝備</strong><small>管理角色裝備欄位</small></NuxtLink><NuxtLink class="feature-tile" to="/game"><span>開始遊戲</span><strong>載入 Ruffle 遊戲</strong><small>使用目前的遊戲連線設定</small></NuxtLink></section>
      <section class="feature-card"><div class="feature-section-head"><div><span class="feature-label">GAME SERVERS</span><h2>伺服器</h2></div><span>{{ lobby.servers.length }} 個可用項目</span></div><div v-if="lobby.servers.length" class="server-list"><div v-for="server in lobby.servers" :key="server.id" class="server-row"><span class="server-dot"/><strong>{{ server.display_name }}</strong><code>{{ server.server_code }}</code><span>{{ server.status }}</span></div></div><p v-else class="feature-empty">目前沒有已啟用的伺服器。</p></section>
    </template>
  </main>
</template>

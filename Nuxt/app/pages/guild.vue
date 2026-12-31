<script setup lang="ts">
interface Character { id: number; nickname: string; guild_id: number | null; guild_name: string | null; guild_role: string | null }
interface Guild { id: number; name: string; description: string; level: number; max_members: number; member_count: number; open_apply: number; owner_name: string }
interface Member { id: number; nickname: string; grade: number; gp: number; role: string }
interface Application { character_id: number; created_at: number; nickname: string; grade: number; gp: number }
const character = ref<Character | null>(null)
const guilds = ref<Guild[]>([])
const members = ref<Member[]>([])
const applications = ref<Application[]>([])
const search = ref('')
const name = ref('')
const description = ref('')
const notice = ref('')
const errorMessage = ref('')
const loading = ref(true)
async function refresh() {
  try {
    const lobby = await $fetch<{ data: { character: Character } }>('/api/v1/lobby')
    character.value = lobby.data.character
    guilds.value = (await $fetch<{ data: { guilds: Guild[] } }>('/api/v1/guilds', { query: { search: search.value } })).data.guilds
    if (character.value.guild_id) {
      members.value = (await $fetch<{ data: { members: Member[] } }>(`/api/v1/guilds/${character.value.guild_id}/members`)).data.members
      if (character.value.guild_role === 'chairman') {
        applications.value = (await $fetch<{ data: { applications: Application[] } }>(`/api/v1/guilds/${character.value.guild_id}/applications`)).data.applications
      } else {
        applications.value = []
      }
    } else {
      members.value = []
      applications.value = []
    }
    errorMessage.value = ''
  } catch (error) { errorMessage.value = (error as { data?: { statusMessage?: string } }).data?.statusMessage || '公會資料載入失敗。' }
  finally { loading.value = false }
}
async function createGuild() {
  notice.value = ''
  try { await $fetch('/api/v1/guilds', { method: 'POST', body: { name: name.value, description: description.value } }); notice.value = '公會已建立。'; name.value = ''; description.value = ''; await refresh() }
  catch (error) { notice.value = (error as { data?: { statusMessage?: string } }).data?.statusMessage || '建立公會失敗。' }
}
async function joinGuild(guild: Guild) {
  try { const result = await $fetch<{ data: { state: string } }>(`/api/v1/guilds/${guild.id}/join`, { method: 'POST' }); notice.value = result.data.state === 'joined' ? '已加入公會。' : '申請已送出，等待會長審核。'; await refresh() }
  catch (error) { notice.value = (error as { data?: { statusMessage?: string } }).data?.statusMessage || '申請加入失敗。' }
}
async function reviewApplication(application: Application, approve: boolean) {
  if (!character.value?.guild_id) return
  try {
    await $fetch(`/api/v1/guilds/${character.value.guild_id}/applications/${application.character_id}/review`, {
      method: 'POST',
      body: { approve },
    })
    notice.value = approve ? `已核准 ${application.nickname} 加入公會。` : `已拒絕 ${application.nickname} 的申請。`
    await refresh()
  } catch (error) {
    notice.value = (error as { data?: { statusMessage?: string } }).data?.statusMessage || '審核申請失敗。'
  }
}
async function leaveGuild() {
  if (!character.value?.guild_id) return
  try { await $fetch(`/api/v1/guilds/${character.value.guild_id}/leave`, { method: 'POST' }); notice.value = '已離開公會。'; await refresh() }
  catch (error) { notice.value = (error as { data?: { statusMessage?: string } }).data?.statusMessage || '離開公會失敗。' }
}
onMounted(refresh)
</script>

<template>
  <main class="feature-page">
    <header class="feature-heading"><p class="feature-kicker">COMMUNITY</p><h1>公會</h1><p>建立公會、搜尋成員，或申請加入其他公會。</p></header>
    <p v-if="errorMessage" class="feature-alert">{{ errorMessage }} <NuxtLink to="/">返回登入</NuxtLink></p>
    <p v-if="notice" class="feature-notice" role="status">{{ notice }}</p>
    <template v-if="!loading && character">
      <section v-if="character.guild_id" class="feature-card"><div class="feature-section-head"><div><span class="feature-label">YOUR GUILD</span><h2>{{ character.guild_name }}</h2></div><span>{{ character.guild_role }}</span></div><p>角色：{{ character.nickname }}</p><div class="member-list"><div v-for="member in members" :key="member.id" class="member-row"><strong>{{ member.nickname }}</strong><span>Lv. {{ member.grade }} · GP {{ member.gp.toLocaleString() }}</span><b>{{ member.role }}</b></div></div><section v-if="character.guild_role === 'chairman'" class="guild-applications"><div class="feature-section-head"><div><span class="feature-label">MEMBERSHIP</span><h3>入會申請</h3></div><span>{{ applications.length }} 件待審核</span></div><p v-if="!applications.length" class="feature-empty">目前沒有待審核申請。</p><div v-else class="member-list"><article v-for="application in applications" :key="application.character_id" class="member-row"><div><strong>{{ application.nickname }}</strong><span>Lv. {{ application.grade }} · GP {{ application.gp.toLocaleString() }}</span></div><div class="guild-review-actions"><button class="feature-button" type="button" @click="reviewApplication(application, true)">核准</button><button class="feature-button danger-button" type="button" @click="reviewApplication(application, false)">拒絕</button></div></article></div></section><button v-if="character.guild_role !== 'chairman'" class="feature-button danger-button" type="button" @click="leaveGuild">離開公會</button><p v-else class="feature-empty">會長須先移交職位才能離開。</p></section>
      <section v-else class="feature-card"><div class="feature-section-head"><div><span class="feature-label">CREATE GUILD</span><h2>建立公會</h2></div></div><form class="guild-form" @submit.prevent="createGuild"><label>公會名稱<input v-model="name" required minlength="2" maxlength="14" placeholder="2 至 14 個字元"></label><label>公會簡介<textarea v-model="description" maxlength="500" rows="3" placeholder="介紹你的公會"></textarea></label><button class="feature-button" type="submit">建立公會</button></form></section>
      <section v-if="!character.guild_id" class="feature-card"><div class="feature-section-head"><div><span class="feature-label">FIND A GUILD</span><h2>公會列表</h2></div><form class="guild-search" @submit.prevent="refresh"><input v-model="search" placeholder="搜尋公會名稱"><button class="feature-button" type="submit">搜尋</button></form></div><p v-if="!guilds.length" class="feature-empty">沒有符合條件的公會。</p><div v-else class="guild-list"><article v-for="guild in guilds" :key="guild.id" class="guild-row"><div><strong>{{ guild.name }}</strong><p>{{ guild.description || '尚未填寫公會簡介' }}</p><small>Lv. {{ guild.level }} · {{ guild.member_count }}/{{ guild.max_members }} 人 · 會長 {{ guild.owner_name }}</small></div><button class="feature-button" type="button" @click="joinGuild(guild)">{{ guild.open_apply ? '加入' : '申請加入' }}</button></article></div></section>
    </template>
  </main>
</template>

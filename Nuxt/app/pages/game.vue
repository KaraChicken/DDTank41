<script setup lang="ts">
import { onMounted, ref } from 'vue'

interface SocketProxy {
  host: string
  port: number
  proxyUrl: string
}

interface GameLaunch {
  user: string
  key: string
  swfUrl: string
  configUrl: string
  socketProxy: SocketProxy[]
}

interface GameLaunchResponse {
  data: GameLaunch
}

const launch = ref<GameLaunch | null>(null)
const isLoading = ref(true)
const isRetrying = ref(false)
const errorMessage = ref('')

function getErrorMessage(error: unknown): string {
  const apiError = error as { data?: { statusMessage?: string } }
  return apiError?.data?.statusMessage || '無法啟動遊戲，請稍後再試。'
}

async function launchGame() {
  isRetrying.value = true
  errorMessage.value = ''
  try {
    const result = await $fetch<GameLaunchResponse>('/api/v1/game/launch', { method: 'POST' })
    launch.value = result.data
  } catch (error) {
    launch.value = null
    errorMessage.value = getErrorMessage(error)
    const apiError = error as { statusCode?: number; status?: number }
    if (apiError.statusCode === 401 || apiError.status === 401) {
      await navigateTo('/')
    }
  } finally {
    isLoading.value = false
    isRetrying.value = false
  }
}

async function logout() {
  try {
    await $fetch('/api/v1/auth/logout', { method: 'POST' })
  } finally {
    await navigateTo('/')
  }
}

onMounted(launchGame)
</script>

<template>
  <main class="game-page">
    <header class="game-toolbar">
      <div>
        <p class="game-kicker">DDTank II ver5.1</p>
        <h1>遊戲大廳</h1>
      </div>
      <div class="game-toolbar-actions">
        <NuxtLink to="/">返回網站</NuxtLink>
        <button type="button" @click="logout">登出</button>
      </div>
    </header>

    <section class="game-content" aria-label="DDTank 遊戲畫面">
      <div v-if="isLoading" class="game-status">正在建立遊戲登入憑證…</div>
      <div v-else-if="errorMessage" class="game-status game-status-error" role="alert">
        <h2>目前無法進入遊戲</h2>
        <p>{{ errorMessage }}</p>
        <button type="button" :disabled="isRetrying" @click="launchGame">
          {{ isRetrying ? '重新連線中…' : '重新連線' }}
        </button>
      </div>
      <GameRuffle
        v-else-if="launch"
        :user="launch.user"
        :game-key="launch.key"
        :swf-url="launch.swfUrl"
        :config-url="launch.configUrl"
        :socket-proxy="launch.socketProxy"
      />
    </section>
  </main>
</template>

<style scoped>
.game-page {
  min-height: 100vh;
  padding: clamp(1rem, 3vw, 2.5rem);
  color: #edf2f7;
  background: radial-gradient(ellipse at top, #26334b 0%, #111827 52%, #080d17 100%);
}

.game-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
  max-width: 1200px;
  margin: 0 auto 1.5rem;
}

.game-kicker {
  margin: 0 0 0.25rem;
  color: #a9b9d2;
  font-size: 0.8rem;
  letter-spacing: 0.12em;
}

.game-toolbar h1 {
  margin: 0;
  font-size: clamp(1.4rem, 3vw, 2rem);
}

.game-toolbar-actions {
  display: flex;
  align-items: center;
  gap: 1rem;
}

.game-toolbar-actions a,
.game-toolbar-actions button,
.game-status button {
  padding: 0.65rem 1rem;
  color: #fff;
  background: #34445f;
  border: 1px solid #60718d;
  border-radius: 8px;
  text-decoration: none;
  cursor: pointer;
}

.game-content {
  width: min(100%, 1200px);
  margin: 0 auto;
}

.game-status {
  display: grid;
  justify-items: center;
  gap: 0.75rem;
  min-height: 360px;
  padding: 3rem 1.5rem;
  text-align: center;
  background: rgba(8, 11, 18, 0.8);
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 12px;
}

.game-status h2,
.game-status p {
  margin: 0;
}

.game-status-error p {
  max-width: 42rem;
  color: #ffb4ab;
}
</style>

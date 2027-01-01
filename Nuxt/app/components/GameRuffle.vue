<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'

interface SocketProxy {
  host: string
  port: number
  proxyUrl: string
}

interface Props {
  user: string
  gameKey: string
  swfUrl: string
  configUrl: string
  socketProxy: SocketProxy[]
}

interface RuffleLoadOptions {
  url: string
  parameters: Record<string, string>
  socketProxy: SocketProxy[]
  autoplay: 'on'
  allowFullscreen: boolean
  allowScriptAccess: boolean
}

interface RufflePlayerElement extends HTMLElement {
  ruffle(): {
    load(options: RuffleLoadOptions): Promise<void>
  }
}

interface RuffleInstance {
  createPlayer(): RufflePlayerElement
}

declare global {
  interface Window {
    RufflePlayer?: {
      newest(): RuffleInstance
    }
  }
}

const props = defineProps<Props>()
const mountPoint = ref<HTMLElement | null>(null)
const errorMessage = ref('')
let player: RufflePlayerElement | null = null
let ruffleScriptPromise: Promise<void> | null = null

function loadRuffleScript(): Promise<void> {
  if (window.RufflePlayer) return Promise.resolve()
  if (ruffleScriptPromise) return ruffleScriptPromise

  const pending: Promise<void> = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://unpkg.com/@ruffle-rs/ruffle@0.8.0'
    script.async = true
    script.dataset.ddtankRuffle = 'true'
    script.onload = () => {
      if (window.RufflePlayer) {
        resolve()
      } else {
        script.remove()
        reject(new Error('Ruffle 腳本已載入，但播放器初始化失敗。'))
      }
    }
    script.onerror = () => {
      script.remove()
      reject(new Error('無法載入 Ruffle 播放器。'))
    }
    document.head.appendChild(script)
  }).catch((error: unknown) => {
    ruffleScriptPromise = null
    throw error
  })

  ruffleScriptPromise = pending
  return pending
}

onMounted(async () => {
  try {
    await loadRuffleScript()
    if (!mountPoint.value || !window.RufflePlayer) return

    player = window.RufflePlayer.newest().createPlayer()
    player.style.width = '100%'
    player.style.height = '100%'
    mountPoint.value.replaceChildren(player)

    await player.ruffle().load({
      url: props.swfUrl,
      parameters: {
        user: props.user,
        key: props.gameKey,
        config: props.configUrl,
      },
      socketProxy: props.socketProxy,
      autoplay: 'on',
      allowFullscreen: true,
      allowScriptAccess: true,
    })
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : '遊戲播放器載入失敗。'
  }
})

onBeforeUnmount(() => {
  player?.remove()
  player = null
})
</script>

<template>
  <div class="game-ruffle-shell">
    <div ref="mountPoint" class="game-ruffle-mount" />
    <p v-if="errorMessage" class="game-ruffle-error" role="alert">{{ errorMessage }}</p>
  </div>
</template>

<style scoped>
.game-ruffle-shell {
  width: 100%;
  aspect-ratio: 5 / 3;
  min-height: 360px;
  overflow: hidden;
  background: #080b12;
  border: 1px solid rgba(255, 255, 255, 0.14);
  border-radius: 12px;
}

.game-ruffle-mount {
  width: 100%;
  height: 100%;
}

.game-ruffle-error {
  padding: 1rem;
  color: #ffb4ab;
  text-align: center;
}
</style>

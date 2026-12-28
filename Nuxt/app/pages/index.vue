<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'

type Panel = 'login' | 'register'
interface Account {
  id: number
  username: string
  email: string
}
interface AuthResponse {
  data: { account: Account | null }
}

const activePanel = ref<Panel>('login')
const loginUsername = ref('')
const loginPassword = ref('')
const registerUsername = ref('')
const registerEmail = ref('')
const registerPassword = ref('')
const registerPasswordConfirm = ref('')
const notice = ref('')
const noticeKind = ref<'error' | 'info'>('info')
const isSubmitting = ref(false)
const currentAccount = ref<Account | null>(null)

const panelTitle = computed(() => activePanel.value === 'login' ? '會員登入' : '快速註冊')

function switchPanel(panel: Panel) {
  activePanel.value = panel
  notice.value = ''
}

function showMessage(message: string, kind: 'error' | 'info' = 'error') {
  notice.value = message
  noticeKind.value = kind
}

function getErrorMessage(error: unknown, fallback: string): string {
  const apiError = error as { data?: { statusMessage?: string } }
  return apiError?.data?.statusMessage || fallback
}

async function submitLogin() {
  if (!loginUsername.value.trim() || !loginPassword.value) {
    showMessage('請輸入帳號及密碼。')
    return
  }

  isSubmitting.value = true
  try {
    const result = await $fetch<AuthResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: {
        identifier: loginUsername.value.trim(),
        password: loginPassword.value,
      },
    })
    currentAccount.value = result.data.account
    await navigateTo('/lobby')
  } catch (error) {
    showMessage(getErrorMessage(error, '登入失敗，請確認帳號及密碼。'))
  } finally {
    isSubmitting.value = false
  }
}

async function submitRegistration() {
  const username = registerUsername.value.trim()
  const email = registerEmail.value.trim()

  if (!/^[A-Za-z0-9_.-]{3,32}$/.test(username)) {
    showMessage('帳號須為 3 至 32 個英數字、底線、句點或連字號。')
    return
  }
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    showMessage('請輸入有效的電子郵件地址。')
    return
  }
  if (registerPassword.value.length < 8 || registerPassword.value.length > 128) {
    showMessage('密碼長度須為 8 至 128 個字元。')
    return
  }
  if (registerPasswordConfirm.value !== registerPassword.value) {
    showMessage('兩次輸入的密碼不一致。')
    return
  }

  isSubmitting.value = true
  try {
    const result = await $fetch<AuthResponse>('/api/v1/auth/register', {
      method: 'POST',
      body: {
        username,
        email,
        password: registerPassword.value,
        passwordConfirm: registerPasswordConfirm.value,
      },
    })
    currentAccount.value = result.data.account
    registerPassword.value = ''
    registerPasswordConfirm.value = ''
    await navigateTo('/lobby')
  } catch (error) {
    showMessage(getErrorMessage(error, '註冊失敗，請稍後再試。'))
  } finally {
    isSubmitting.value = false
  }
}

async function enterGame() {
  await navigateTo('/lobby')
}

async function logout() {
  isSubmitting.value = true
  try {
    await $fetch('/api/v1/auth/logout', { method: 'POST' })
    currentAccount.value = null
    loginPassword.value = ''
    showMessage('已安全登出。', 'info')
  } catch {
    showMessage('登出失敗，請稍後再試。')
  } finally {
    isSubmitting.value = false
  }
}

onMounted(async () => {
  try {
    const result = await $fetch<AuthResponse>('/api/v1/auth/me')
    currentAccount.value = result.data.account
  } catch {
    currentAccount.value = null
  }
})
</script>

<template>
  <main class="legacy-home">
    <div class="legacy-container">
      <header class="legacy-heading">
        <p class="legacy-kicker">DDTank II ver5.1</p>
        <h1>歡迎來到 <span>DDTank II ver5.1</span></h1>
        <p class="legacy-intro">點選<strong>「快速註冊」</strong>，立即加入我們。</p>
      </header>

      <section class="legacy-auth" aria-label="會員登入與註冊">
        <div class="legacy-auth-top">
          <span class="legacy-emblem" aria-hidden="true">DD</span>
          <span class="legacy-current-title">{{ panelTitle }}</span>
        </div>

        <div class="legacy-panel-switch" role="tablist" aria-label="選擇表單">
          <button type="button" :class="{ active: activePanel === 'login' }" role="tab" :aria-selected="activePanel === 'login'" @click="switchPanel('login')">會員登入</button>
          <button type="button" :class="{ active: activePanel === 'register' }" role="tab" :aria-selected="activePanel === 'register'" @click="switchPanel('register')">快速註冊</button>
        </div>

        <div v-if="currentAccount" class="legacy-form">
          <h2>已登入</h2>
          <p class="legacy-switch-copy">目前登入帳號：<strong>{{ currentAccount.username }}</strong></p>
          <button class="legacy-submit" type="button" :disabled="isSubmitting" @click="enterGame">進入大廳</button>
          <button class="legacy-submit" type="button" :disabled="isSubmitting" @click="logout">登出</button>
        </div>

        <form v-else-if="activePanel === 'login'" class="legacy-form" @submit.prevent="submitLogin">
          <h2>會員登入</h2>
          <label for="legacy-username">帳號或電子郵件</label>
          <input id="legacy-username" v-model="loginUsername" name="username" autocomplete="username" required type="text" placeholder="請輸入帳號或電子郵件">
          <label for="legacy-password">密碼</label>
          <input id="legacy-password" v-model="loginPassword" name="password" autocomplete="current-password" required type="password" placeholder="請輸入密碼">
          <div class="legacy-form-meta">
            <span>請輸入你的會員帳號資料</span>
            <span>忘記密碼功能尚未開放</span>
          </div>
          <button class="legacy-submit" type="submit" :disabled="isSubmitting">{{ isSubmitting ? '處理中…' : '登入' }}</button>
          <p class="legacy-switch-copy">還沒有帳號？
            <button type="button" class="legacy-text-button" @click="switchPanel('register')">立即註冊</button>
          </p>
        </form>

        <form v-else class="legacy-form" @submit.prevent="submitRegistration">
          <h2>快速註冊</h2>
          <label for="legacy-register-username">帳號</label>
          <input id="legacy-register-username" v-model="registerUsername" name="username" autocomplete="username" required minlength="3" maxlength="32" type="text" placeholder="3 至 32 個英數字或符號">
          <label for="legacy-register-email">電子郵件</label>
          <input id="legacy-register-email" v-model="registerEmail" name="email" autocomplete="email" required maxlength="254" type="email" placeholder="請輸入電子郵件">
          <label for="legacy-register-password">密碼</label>
          <input id="legacy-register-password" v-model="registerPassword" name="password" autocomplete="new-password" required minlength="8" maxlength="128" type="password" placeholder="至少 8 個字元">
          <label for="legacy-register-confirm">確認密碼</label>
          <input id="legacy-register-confirm" v-model="registerPasswordConfirm" name="password-confirm" autocomplete="new-password" required minlength="8" maxlength="128" type="password" placeholder="請再次輸入密碼">
          <button class="legacy-submit" type="submit" :disabled="isSubmitting">{{ isSubmitting ? '處理中…' : '建立帳號' }}</button>
          <p class="legacy-switch-copy">已經有帳號？
            <button type="button" class="legacy-text-button" @click="switchPanel('login')">返回登入</button>
          </p>
        </form>

        <p v-if="notice" class="legacy-notice" :class="'is-' + noticeKind" role="status">{{ notice }}</p>
      </section>

      <footer class="legacy-footer">
        <span class="legacy-footer-mark">DDTank II</span>
        <div>
          <nav aria-label="頁尾連結">
            <a href="#" @click.prevent>七大道</a><i>|</i>
            <a href="#" @click.prevent>合作夥伴</a><i>|</i>
            <a href="#" @click.prevent>會員福利</a><i>|</i>
            <a href="#" @click.prevent>聯絡我們</a><i>|</i>
            <a href="#" @click.prevent>意見回饋</a><i>|</i>
            <a href="#" @click.prevent>法律聲明</a><i>|</i>
            <a href="#" @click.prevent>網站地圖</a>
          </nav>
          <p>七大道科技有限公司 · Copyright© 2009 www.7road.com All rights reserved.</p>
        </div>
      </footer>
    </div>
  </main>
</template>

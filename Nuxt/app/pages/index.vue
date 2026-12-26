<script setup lang="ts">
import { computed, ref } from 'vue'

type Panel = 'login' | 'register'

const activePanel = ref<Panel>('login')
const loginUsername = ref('')
const loginPassword = ref('')
const registerUsername = ref('')
const registerEmail = ref('')
const registerPassword = ref('')
const registerPasswordConfirm = ref('')
const captchaCode = ref('')
const showCaptcha = ref(false)
const notice = ref('')
const noticeKind = ref<'error' | 'info'>('info')

const panelTitle = computed(() => activePanel.value === 'login' ? 'Đăng nhập' : 'Đăng ký nhanh')

function switchPanel(panel: Panel) {
  activePanel.value = panel
  notice.value = ''
  showCaptcha.value = false
}

function showMessage(message: string, kind: 'error' | 'info' = 'error') {
  notice.value = message
  noticeKind.value = kind
}

function submitLogin() {
  if (!loginUsername.value.trim()) {
    showMessage('Vui lòng nhập tên tài khoản!')
    return
  }
  if (!loginPassword.value) {
    showMessage('Vui lòng nhập mật khẩu!')
    return
  }
  showMessage('Giao diện đã sẵn sàng; dịch vụ đăng nhập đang chờ kết nối API.', 'info')
}

function validateRegistration() {
  if (!registerUsername.value.trim()) {
    showMessage('Vui lòng nhập tên tài khoản!')
    return false
  }
  if (!registerPassword.value) {
    showMessage('Vui lòng nhập mật khẩu!')
    return false
  }
  if (!registerPasswordConfirm.value) {
    showMessage('Vui lòng nhập xác nhận mật khẩu!')
    return false
  }
  if (!registerEmail.value.trim()) {
    showMessage('Vui lòng nhập Email!')
    return false
  }
  if (registerPasswordConfirm.value !== registerPassword.value) {
    showMessage('Mật khẩu không trùng nhau!')
    return false
  }
  if (!/^[a-zA-Z0-9_.+-]+@([a-zA-Z0-9-]+\.)+[a-zA-Z]{2,}$/.test(registerEmail.value.trim())) {
    showMessage('Email không hợp lệ!')
    return false
  }
  return true
}

function submitRegistration() {
  if (!validateRegistration()) return
  notice.value = ''
  showCaptcha.value = true
}

function confirmCaptcha() {
  if (!captchaCode.value.trim()) {
    showMessage('Vui lòng nhập mã bảo mật!')
    return
  }
  showCaptcha.value = false
  captchaCode.value = ''
  showMessage('Biểu mẫu đã được kiểm tra. Dịch vụ đăng ký và xác minh mã bảo mật chưa được kết nối.', 'info')
}

function closeCaptcha() {
  showCaptcha.value = false
  captchaCode.value = ''
}
</script>

<template>
  <main class="legacy-home">
    <div class="legacy-container">
      <header class="legacy-heading">
        <p class="legacy-kicker">Private DDTank II ver5.1</p>
        <h1>Chào mừng bạn đến với <span>Private DDTank II ver5.1</span></h1>
        <p class="legacy-intro">Click <strong>"Đăng ký nhanh"</strong> để tham gia cùng chúng tôi.</p>
      </header>

      <section class="legacy-auth" aria-label="Đăng nhập và đăng ký">
        <div class="legacy-auth-top">
          <span class="legacy-emblem" aria-hidden="true">DD</span>
          <span class="legacy-current-title">{{ panelTitle }}</span>
        </div>

        <div class="legacy-panel-switch" role="tablist" aria-label="Chọn biểu mẫu">
          <button type="button" :class="{ active: activePanel === 'login' }" role="tab" :aria-selected="activePanel === 'login'" @click="switchPanel('login')">Đăng nhập</button>
          <button type="button" :class="{ active: activePanel === 'register' }" role="tab" :aria-selected="activePanel === 'register'" @click="switchPanel('register')">Đăng ký nhanh</button>
        </div>

        <form v-if="activePanel === 'login'" class="legacy-form" @submit.prevent="submitLogin">
          <h2>Đăng nhập</h2>
          <label for="legacy-username">Tài khoản</label>
          <input id="legacy-username" v-model="loginUsername" name="username" autocomplete="username" required type="text" placeholder="vd. account">
          <label for="legacy-password">Mật khẩu</label>
          <input id="legacy-password" v-model="loginPassword" name="password" autocomplete="current-password" required type="password" placeholder="vd. X8df!90EO">
          <div class="legacy-form-meta">
            <span>Nhập thông tin tài khoản của bạn</span>
            <a href="#" @click.prevent="showMessage('Chức năng quên mật khẩu sẽ được chuyển sang API mới.', 'info')">Quên mật khẩu?</a>
          </div>
          <button class="legacy-submit" type="submit">Đăng nhập</button>
          <p class="legacy-switch-copy">Bạn chưa có tài khoản?
            <button type="button" class="legacy-text-button" @click="switchPanel('register')">Đăng ký nhanh</button>
          </p>
        </form>

        <form v-else class="legacy-form" @submit.prevent="submitRegistration">
          <h2>Đăng ký nhanh</h2>
          <label for="legacy-register-username">Tài khoản</label>
          <input id="legacy-register-username" v-model="registerUsername" name="username" autocomplete="username" required type="text" placeholder="vd. myaccount">
          <label for="legacy-register-email">Email</label>
          <input id="legacy-register-email" v-model="registerEmail" name="email" autocomplete="email" required type="email" placeholder="vd. mymail@mail.com">
          <label for="legacy-register-password">Mật khẩu</label>
          <input id="legacy-register-password" v-model="registerPassword" name="password" autocomplete="new-password" required type="password" placeholder="vd. X8df!90EO">
          <label for="legacy-register-confirm">Xác nhận mật khẩu</label>
          <input id="legacy-register-confirm" v-model="registerPasswordConfirm" name="password-confirm" autocomplete="new-password" required type="password" placeholder="vd. X8df!90EO">
          <button class="legacy-submit" type="submit">Đăng ký</button>
          <p class="legacy-switch-copy">Đã có tài khoản.
            <button type="button" class="legacy-text-button" @click="switchPanel('login')">Về trang đăng nhập</button>
          </p>
        </form>

        <p v-if="notice" class="legacy-notice" :class="'is-' + noticeKind" role="status">{{ notice }}</p>
      </section>

      <footer class="legacy-footer">
        <span class="legacy-footer-mark">DDTank II</span>
        <div>
          <nav aria-label="Liên kết chân trang">
            <a href="#" @click.prevent>第七大道</a><i>|</i>
            <a href="#" @click.prevent>合作伙伴</a><i>|</i>
            <a href="#" @click.prevent>成员福利</a><i>|</i>
            <a href="#" @click.prevent>联系方式</a><i>|</i>
            <a href="#" @click.prevent>意见反馈</a><i>|</i>
            <a href="#" @click.prevent>法律声明</a><i>|</i>
            <a href="#" @click.prevent>网站地图</a>
          </nav>
          <p>第七大道科技有限公司 · Copyright© 2009 www.7road.com All rights reserved.</p>
        </div>
      </footer>
    </div>

    <div v-if="showCaptcha" class="legacy-modal-backdrop" role="presentation" @click.self="closeCaptcha">
      <section class="legacy-captcha" role="dialog" aria-modal="true" aria-labelledby="captcha-title">
        <button class="legacy-modal-close" type="button" aria-label="Đóng" @click="closeCaptcha">×</button>
        <h2 id="captcha-title">Mã bảo mật</h2>
        <p>Vui lòng nhập mã xác nhận để tiếp tục đăng ký.</p>
        <div class="legacy-captcha-placeholder">CAPTCHA</div>
        <label for="legacy-captcha-code">Mã bảo vệ</label>
        <input id="legacy-captcha-code" v-model="captchaCode" autocomplete="off" type="text" placeholder="Nhập mã bảo vệ">
        <p class="legacy-captcha-note">Dịch vụ tạo và xác minh mã bảo mật sẽ được kết nối cùng API đăng ký.</p>
        <button class="legacy-submit" type="button" @click="confirmCaptcha">Xác nhận</button>
      </section>
    </div>
  </main>
</template>

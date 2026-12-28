<script setup lang="ts">
interface InventoryItem {
  id: number; template_id: number; item_name: string; category_id: number; slot_id: number; bag_type: number; count: number; place: number; is_bound: number; is_equipped: number; strengthen_level: number; attack_compose: number; defend_compose: number; agility_compose: number; luck_compose: number
}
const items = ref<InventoryItem[]>([])
const loading = ref(true)
const message = ref('')
const errorMessage = ref('')
async function loadItems() {
  loading.value = true
  try { items.value = (await $fetch<{ data: { items: InventoryItem[] } }>('/api/v1/inventory')).data.items; errorMessage.value = '' }
  catch (error) { errorMessage.value = (error as { data?: { statusMessage?: string } }).data?.statusMessage || '背包載入失敗。' }
  finally { loading.value = false }
}
async function setEquipped(item: InventoryItem, equipped: boolean) {
  message.value = ''
  try { await $fetch(`/api/v1/inventory/${item.id}/equip`, { method: 'POST', body: { equipped } }); message.value = equipped ? '裝備已穿上。' : '裝備已卸下。'; await loadItems() }
  catch (error) { message.value = (error as { data?: { statusMessage?: string } }).data?.statusMessage || '更新裝備失敗。' }
}
onMounted(loadItems)
</script>

<template>
  <main class="feature-page">
    <header class="feature-heading"><p class="feature-kicker">CHARACTER ITEMS</p><h1>背包與裝備</h1><p>檢視角色道具，並管理目前穿戴的裝備。</p></header>
    <p v-if="errorMessage" class="feature-alert">{{ errorMessage }} <NuxtLink to="/">返回登入</NuxtLink></p>
    <p v-if="message" class="feature-notice" role="status">{{ message }}</p>
    <section class="feature-card">
      <div class="feature-section-head"><div><span class="feature-label">INVENTORY</span><h2>角色道具</h2></div><span>{{ items.length }} 件</span></div>
      <p v-if="loading" class="feature-empty">正在讀取背包…</p>
      <p v-else-if="!items.length" class="feature-empty">目前背包是空的。取得道具後會顯示在這裡。</p>
      <div v-else class="item-list"><article v-for="item in items" :key="item.id" class="item-row"><div class="item-icon">{{ item.category_id || '道' }}</div><div class="item-info"><strong>{{ item.item_name }}</strong><small>模板 {{ item.template_id }} · 欄位 {{ item.place }} · 數量 {{ item.count }}<span v-if="item.is_bound"> · 綁定</span></small><small>強化 {{ item.strengthen_level }} · 攻 {{ item.attack_compose }} 防 {{ item.defend_compose }} 敏 {{ item.agility_compose }} 幸 {{ item.luck_compose }}</small></div><span v-if="item.is_equipped" class="equipped-tag">已裝備</span><button class="feature-button" type="button" @click="setEquipped(item, !item.is_equipped)">{{ item.is_equipped ? '卸下' : '裝備' }}</button></article></div>
    </section>
  </main>
</template>

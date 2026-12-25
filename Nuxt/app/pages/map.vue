<script setup lang="ts">
import { computed, ref } from 'vue'
import { researchMap } from '~/data/researchMap'
import MapStats from '~/components/map/MapStats.vue'
import MapFilters from '~/components/map/MapFilters.vue'
import ResearchTrack from '~/components/map/ResearchTrack.vue'
const query=ref('')
const filter=ref('all')
const allNodes=computed(()=>researchMap.tracks.flatMap(track=>track.phases.flatMap(phase=>phase.nodes)))
const counts=computed(()=>allNodes.value.reduce<Record<string,number>>((result,node)=>{result[node.status]=(result[node.status]||0)+1;return result},{}))
const visibleTracks=computed(()=>researchMap.tracks.filter(track=>filter.value==='all'||track.id===filter.value))
const visibleCount=computed(()=>visibleTracks.value.reduce((sum,track)=>sum+track.phases.reduce((phaseSum,phase)=>phaseSum+phase.nodes.filter(node=>{const text=[node.title,node.summary,...node.tags].join(' ').toLowerCase();return !query.value||text.includes(query.value.toLowerCase())}).length,0),0))
</script>
<template>
<main class="map-page">
<section class="map-hero"><p class="eyebrow">DDTank41 / Knowledge Atlas</p><h1>研究進度地圖</h1><p>以 AI-KNOWLEDGE 研究文件為依據，呈現原始系統逆向研究與 Nuxt 重構工作的範圍、狀態及待補缺口。此頁是文件導覽與進度視圖，不取代研究文件本身。</p><div class="snapshot"><span class="tag">資料快照：{{researchMap.updated}}</span><span class="tag">研究來源：AI-KNOWLEDGE</span><span class="tag">呈現介面：Nuxt</span></div></section>
<MapStats :counts="counts" :total="allNodes.length"/>
<MapFilters v-model:model-value="query" v-model:filter="filter"/>
<div class="legend"><span><i style="background:#f2c879"/>持續追查</span><span><i style="background:#8db7ff"/>初步分析</span><span><i style="background:#c1a3ff"/>提案草案</span><span><i style="background:#a6b5c9"/>待展開</span><span><i style="background:#87d7a6"/>文件已建立（不代表研究完成）</span></div>
<div class="section-head"><div><h2>研究路線圖</h2><p>節點狀態反映目前文件記錄，不以主觀百分比推算完成度。</p></div><p>顯示 {{visibleCount}} / {{allNodes.length}} 個節點</p></div>
<div v-if="visibleCount" class="tracks"><ResearchTrack v-for="track in visibleTracks" :key="track.id" :track="track" :query="query"/></div><div v-else class="empty">沒有符合條件的研究節點。</div>
<aside class="note"><strong>進度判讀：</strong>「文件已建立」只表示有對應研究文件；「初步分析」表示已有第一輪證據整理；「持續追查」表示仍有明確待追鏈路；「提案草案」表示新架構尚未實作驗證。除非文件明確記錄測試結果，地圖不會將文件存在視為功能完成。</aside>
<footer class="map-footer">DDTank41 Knowledge Atlas · <a href="https://github.com/KaraChicken/DDTank41/tree/AI-KNOWLEDGE">AI-KNOWLEDGE 文件庫</a> · <a href="https://github.com/KaraChicken/DDTank41/tree/DDT-For-JS">Nuxt 開發分支</a></footer>
</main>
</template>

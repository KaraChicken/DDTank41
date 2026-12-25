<script setup lang="ts">
defineProps<{ counts: Record<string, number>; total: number }>()
const labels = [['總研究節點','total'],['持續追查','持續追查'],['初步分析','初步分析'],['提案草案','提案草案'],['待展開','待展開'],['文件已建立','文件已建立']] as const
</script>
<template><section class="stats" aria-label="研究統計"><article v-for="[label,key] in labels" :key="key" class="stat"><strong>{{ key === 'total' ? total : (counts[key] || 0) }}</strong><span>{{ label }}</span></article></section></template>

<script setup lang="ts">
defineProps<{ node: { title:string; summary:string; status:string; kind?:string; tags?:readonly string[]; url:string } }>()
const statusClass:Record<string,string>={'持續追查':'s-active','初步分析':'s-initial','提案草案':'s-draft','待展開':'s-pending','文件已建立':'s-documented'}
</script>
<template>
<article class="node">
<div class="node-top"><div><h4>{{node.title}}</h4><p>{{node.summary}}</p></div><span class="status" :class="statusClass[node.status]||'s-pending'">{{node.status}}</span></div>
<div class="node-meta"><span class="kind">{{node.kind||'研究文件'}}</span><span v-for="tag in node.tags||[]" :key="tag" class="kind">{{tag}}</span></div>
<a :href="node.url" target="_blank" rel="noopener noreferrer">開啟研究文件 ↗</a>
</article>
</template>

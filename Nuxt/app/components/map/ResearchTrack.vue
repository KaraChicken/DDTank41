<script setup lang="ts">
import ResearchNode from './ResearchNode.vue'
defineProps<{track:{id:string;icon:string;name:string;description:string;phases:readonly {name:string;nodes:readonly any[]}[]};query:string}>()
function matches(node:any,query:string){return !query||[node.title,node.summary,...(node.tags||[])].join(' ').toLowerCase().includes(query.toLowerCase())}
</script>
<template>
<section class="track">
<div class="track-head"><div class="track-icon">{{track.icon}}</div><div><h3>{{track.name}}</h3><small>{{track.description}}</small></div></div>
<template v-for="phase in track.phases" :key="phase.name">
<template v-if="phase.nodes.some(node=>matches(node,query))">
<div class="phase">{{phase.name}}</div><div class="nodes">
<ResearchNode v-for="node in phase.nodes.filter(item=>matches(item,query))" :key="node.title" :node="node"/>
</div></template></template>
</section>
</template>

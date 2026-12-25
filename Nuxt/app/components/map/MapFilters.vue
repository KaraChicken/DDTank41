<script setup lang="ts">
defineProps<{ modelValue: string; filter: string }>()
const emit = defineEmits<{ 'update:modelValue': [value: string]; 'update:filter': [value: string] }>()
const options = [{label:'全部路線',value:'all'},{label:'原始逆向研究',value:'reverse'},{label:'Nuxt 重構',value:'modern'}]
</script>
<template>
<div class="toolbar">
<input :value="modelValue" type="search" placeholder="搜尋模組、文件或關鍵字…" aria-label="搜尋研究文件" @input="emit('update:modelValue',($event.target as HTMLInputElement).value)">
<div class="filters" role="group" aria-label="研究路線篩選">
<button v-for="option in options" :key="option.value" type="button" :aria-pressed="filter===option.value" @click="emit('update:filter',option.value)">{{ option.label }}</button>
</div>
</div>
</template>

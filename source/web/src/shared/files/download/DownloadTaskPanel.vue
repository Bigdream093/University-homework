<script setup>
import DownloadTask from './DownloadTask.vue'

defineProps({ downloadTask: { type: Object, required: true } })
</script>

<template>
  <DownloadTask
    :tasks="downloadTask.tasks.value"
    @pause="downloadTask.pause"
    @resume="downloadTask.resume"
    @cancel="downloadTask.cancel"
    @open-folder="downloadTask.openFolder"
    @dismiss="downloadTask.dismiss"
  />
</template>

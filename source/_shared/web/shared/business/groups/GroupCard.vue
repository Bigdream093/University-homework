<script setup>
import GroupMemberList from './GroupMemberList.vue'
defineProps({ group: { type: Object, required: true } })
function orderedMembers(group) {
  return [...group.members].sort(
    (left, right) =>
      Number(right.id === group.leader_id) - Number(left.id === group.leader_id) ||
      String(left.username ?? '').localeCompare(right.username ?? ''),
  )
}
</script>
<template>
  <article class="group-card">
    <div class="group-card-head">
      <div>
        <h4 class="group-title">
          <span v-if="group.group_number != null" class="group-number">
            第 {{ group.group_number }} 组
          </span>
          <span class="group-count">{{ group.members.length }} 人</span>
          <span v-if="group.group_label || group.group_number == null" class="group-name">
            {{ group.group_label || group.name }}
          </span>
        </h4>
      </div>

      <div v-if="$slots.header" class="group-card-actions"><slot name="header" /></div>
    </div>
    <GroupMemberList
      class="group-card-members"
      :members="orderedMembers(group)"
      :leader-id="group.leader_id"
    >
      <template #actions="{ member }"><slot name="actions" :member="member" /></template>
    </GroupMemberList>
    <slot />
  </article>
</template>
<style scoped>
.group-card {
  min-width: 0;
  padding: 16px;
  border: 1px solid var(--color-border);
  border-radius: 14px;
  background: var(--color-surface);
}
.group-card-head {
  display: grid;
  grid-template-columns: minmax(0, 1fr) auto;
  align-items: start;
  gap: 10px;
  margin-bottom: 12px;
}
.group-title {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 8px;
  margin: 0;
  color: var(--color-text);
  font-size: 16px;
  line-height: 1.4;
}
.group-number {
  padding: 2px 7px;
  border-radius: 5px;
  background: var(--color-neutral-bg);
  color: var(--color-neutral-fg);
  font-size: 12px;
  white-space: nowrap;
}
.group-name {
  min-width: 0;
  overflow-wrap: anywhere;
}
.group-count {
  display: inline-block;
  color: var(--color-text-muted);
  font-weight: 400;
  font-size: 12px;
  white-space: nowrap;
}
.group-card-actions {
  display: flex;
  align-items: center;
  gap: 4px;
}
.group-card-actions :slotted(.el-button) {
  margin: 0;
}
.group-card-members {
  grid-template-columns: minmax(0, 1fr);
}
</style>

<script setup>
defineProps({
  members: { type: Array, required: true },
  leaderId: [Number, String],
  leaderLabel: { type: String, default: '组长' },
})
</script>

<template>
  <ul class="group-member-list">
    <li
      v-for="(member, index) in members"
      :key="member.id ?? member.student_id ?? member.username ?? index"
      class="group-member-row"
    >
      <div class="group-member-identity">
        <strong>{{ member.name }}</strong>
        <small v-if="member.username">{{ member.username }}</small>
      </div>
      <div class="group-member-meta">
        <span
          v-if="leaderId != null && (member.id ?? member.student_id) === leaderId"
          class="group-member-badge"
          >{{ leaderLabel }}</span
        >
        <slot name="status" :member="member" />
        <slot name="actions" :member="member" />
      </div>
    </li>
  </ul>
</template>

<style scoped>
.group-member-list {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(205px, 100%), 1fr));
  gap: 8px;
  margin: 0;
  padding: 0;
  list-style: none;
}
.group-member-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  padding: 7px 10px;
  border: 1px solid var(--color-border);
  border-radius: 8px;
  background: var(--color-surface);
}
.group-member-identity {
  display: grid;
  gap: 2px;
  min-width: 0;
  line-height: 1.3;
  overflow-wrap: anywhere;
}
.group-member-identity strong {
  color: var(--color-text);
  font-weight: 600;
}
.group-member-identity small {
  color: var(--color-text-muted);
  font-size: 12px;
}
.group-member-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: 4px 6px;
}
.group-member-meta:empty {
  display: none;
}
.group-member-badge {
  padding: 2px 6px;
  border-radius: 4px;
  background: var(--color-neutral-bg);
  color: var(--color-neutral-fg);
  font-size: 11px;
  line-height: 1.5;
}
</style>

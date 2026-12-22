<template>
  <div class="AssetVersionComparison">
    <strong>{{ $t('localHistory.differences') }}</strong>
    <p v-if="!changes.length">{{ $t('localHistory.identical') }}</p>
    <div
      v-for="(change, index) in changes"
      :key="index"
      class="AssetVersionComparison-change"
    >
      <div class="AssetVersionComparison-caption">
        <span v-if="change.block">{{ change.block }} · </span>
        {{
          change.field === 'props.value'
            ? $t('localHistory.fields.value')
            : change.field.startsWith('props.')
              ? change.field.slice(6)
              : $t('localHistory.fields.' + change.field)
        }}
      </div>
      <div
        v-if="change.before !== undefined"
        class="AssetVersionComparison-old"
      >
        − {{ change.before }}
      </div>
      <div v-if="change.after !== undefined" class="AssetVersionComparison-new">
        + {{ change.after }}
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { AssetForEdit } from '../../../logic/types/AssetsType';
import { versionDifferences } from '../../../logic/types/versionDifferences';

const props = defineProps<{ previous: AssetForEdit; current: AssetForEdit }>();
const changes = computed(() =>
  versionDifferences(props.previous, props.current),
);
</script>

<style scoped lang="scss">
.AssetVersionComparison {
  overflow-wrap: anywhere;
  user-select: text;
}
.AssetVersionComparison-change {
  margin-top: 16px;
}
.AssetVersionComparison-caption {
  color: var(--local-sub-text-color);
  margin-bottom: 6px;
}
.AssetVersionComparison-old,
.AssetVersionComparison-new {
  padding: 6px 10px;
  white-space: pre-wrap;
  border-left: 3px solid;
}
.AssetVersionComparison-old {
  border-color: #d45b57;
  background: rgba(212, 91, 87, 0.12);
}
.AssetVersionComparison-new {
  border-color: #38a579;
  background: rgba(56, 165, 121, 0.12);
}
</style>

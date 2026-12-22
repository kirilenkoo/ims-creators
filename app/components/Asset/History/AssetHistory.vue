<template>
  <div class="AssetHistory">
    <div
      v-if="showHeader && !assetHistory.busy"
      class="AssetHistory-close is-button-icon"
      @click="$emit('close')"
    >
      <i class="ri-close-line"></i>
    </div>
    <div v-if="showHeader" class="AssetHistory-header">
      {{ $t('gddPage.versionsHistory') }}
    </div>
    <div v-if="assetHistory.loadError" class="error-message-block">
      {{ assetHistory.loadError }}
      <button class="is-button" @click="assetHistory.load()">
        {{ $t('localHistory.retry') }}
      </button>
    </div>
    <template v-else>
      <div v-if="assetHistory.local" class="AssetHistory-actions">
        <template v-if="naming">
          <form-input
            :autofocus="true"
            :value="label"
            :placeholder="$t('localHistory.name')"
            @input="label = $event"
          />
          <form-input
            type="textarea"
            :value="note"
            :placeholder="$t('localHistory.note')"
            @input="note = $event"
          />
          <div class="AssetHistory-buttons">
            <button class="is-button" @click="naming = false">
              {{ $t('common.dialogs.cancel') }}
            </button>
            <button
              class="is-button accent"
              :disabled="
                assetHistory.busy ||
                !label.trim() ||
                label.length > 120 ||
                note.length > 2000
              "
              @click="saveCurrent"
            >
              {{ $t('common.dialogs.save') }}
            </button>
          </div>
        </template>
        <template v-else-if="assetHistory.selectedVersionId">
          <button
            class="is-button"
            :disabled="!assetHistory.canRestore"
            @click="assetHistory.comparing = !assetHistory.comparing"
          >
            <i class="ri-contrast-2-line"></i>
            {{
              $t(
                assetHistory.comparing
                  ? 'localHistory.preview'
                  : 'localHistory.compare',
              )
            }}
          </button>
          <button
            class="is-button accent"
            :disabled="!assetHistory.canRestore"
            @click="restoreVersion(assetHistory.selectedVersionId)"
          >
            {{ $t('gddPage.restoreThisVersion') }}
          </button>
        </template>
        <button
          v-else
          class="is-button"
          :disabled="assetHistory.busy || !assetHistory.loadDone"
          @click="naming = true"
        >
          <i class="ri-save-line"></i>
          {{ $t('localHistory.save') }}
        </button>
      </div>
      <div
        v-if="
          !assetHistory.loadDone ||
          (assetHistory.selectedVersionId &&
            assetHistory.local &&
            !assetHistory.preview)
        "
        class="loaderBarFloat"
      ></div>
      <div
        class="AssetHistory-rows tiny-scrollbars"
        :class="{ 'AssetHistory-rows-short': daysLimit }"
      >
        <asset-history-row
          v-for="(historyRow, ind) of assetHistory.history.list"
          :key="historyRow.id"
          class="AssetHistory-row"
          :class="{
            'is-selected':
              assetHistory.selectedVersionId === historyRow.id ||
              (ind === 0 && !assetHistory.selectedVersionId),
          }"
          :history-row="historyRow"
          :current="ind === 0"
          :busy="assetHistory.busy"
          :asset-full="assetHistory.assetFull"
          @click="selectVersion(ind === 0 ? null : historyRow.id)"
          @restore-version="restoreVersion($event)"
          @save-as-copy="saveAsCopy($event)"
        ></asset-history-row>
      </div>

      <div v-if="daysLimit" class="AssetHistory-main-proInfo">
        {{ $t('history.freeVersionLimit', { days: daysLimit }) }}
        <button class="is-button is-button-action accent" @click="upgrade()">
          {{ $t('history.upgradeToPro') }}
        </button>
      </div>
    </template>
  </div>
</template>

<script lang="ts">
import { defineComponent, type PropType } from 'vue';
import UiManager from '../../../logic/managers/UiManager';
import FormInput from '../../Form/FormInput.vue';
import AssetHistoryRow from './AssetHistoryRow.vue';
import ProjectManager from '../../../logic/managers/ProjectManager';
import type { AssetHistoryVM } from '#logic/vm/AssetHistoryVM';
import { openProjectLink } from '#logic/router/routes-helpers';

export default defineComponent({
  name: 'AssetHistory',
  components: {
    AssetHistoryRow,
    FormInput,
  },
  props: {
    assetHistory: {
      type: Object as PropType<AssetHistoryVM>,
      required: true,
    },
    showHeader: {
      type: Boolean,
      default: true,
    },
  },
  emits: ['close'],
  data() {
    return { naming: false, label: '', note: '' };
  },
  computed: {
    daysLimit() {
      if (this.assetHistory.local) return false;
      const project_info = this.$getAppManager()
        .get(ProjectManager)
        .getProjectInfo();
      if (!project_info) return false;
      return project_info.license?.features.changeHistoryDays;
    },
    projectInfo() {
      return this.$getAppManager().get(ProjectManager).getProjectInfo();
    },
  },
  methods: {
    async upgrade() {
      await this.$getAppManager().get(UiManager).showUpgradeDialog();
    },
    selectVersion(id: string | null) {
      if (this.assetHistory.busy) return;
      this.naming = false;
      this.assetHistory.setSelectedVersionId(id);
    },
    async saveCurrent() {
      await this.$getAppManager()
        .get(UiManager)
        .doTask(async () => {
          if (await this.assetHistory.saveCurrent(this.label, this.note)) {
            this.naming = false;
            this.label = '';
            this.note = '';
          }
        });
    },
    async restoreVersion(version_id: string) {
      await this.$getAppManager()
        .get(UiManager)
        .doTask(async () => {
          if (await this.assetHistory.restoreVersion(version_id))
            this.$emit('close');
        });
    },
    async saveAsCopy(version_id: string) {
      await this.$getAppManager()
        .get(UiManager)
        .doTask(async () => {
          const copy_assets = await this.assetHistory.saveAsCopy(version_id);

          if (!copy_assets) return;
          const copy_asset = copy_assets.objects.assetFulls[copy_assets.ids[0]];
          const assetLinkTo = {
            name: 'project-asset-by-id',
            params: {
              assetId: copy_asset.id,
            },
          };
          this.$emit('close');
          if (!this.projectInfo) return;
          openProjectLink(this.$getAppManager(), this.projectInfo, assetLinkTo);
        });
    },
  },
});
</script>

<style lang="scss" rel="stylesheet/scss" scoped>
@use '$style/devices-mixins.scss';
.AssetHistory {
  display: flex;
  flex-direction: column;
  max-width: 800px;
  position: relative;
  height: 100%;
}

.AssetHistory-actions,
.AssetHistory-buttons {
  display: flex;
  gap: 8px;
  margin-bottom: 12px;
}
.AssetHistory-actions {
  flex-direction: column;
}
.AssetHistory-buttons {
  justify-content: flex-end;
}
.AssetHistory-rows {
  overflow: auto;
  flex: 1;
  min-height: 0;
}

.AssetHistory-rows-short {
  margin-bottom: 160px;
}

.AssetHistory-row {
  margin-bottom: 10px;
  cursor: pointer;
  border: 1px solid var(--panel-bg-color);
  &.is-selected {
    background-color: var(--panel-box-color);
    border: 1px solid var(--color-accent);
  }
}
.AssetHistory-row:hover {
  background-color: var(--panel-box-color);
}

.AssetHistory-main-proInfo {
  border: 1px dashed var(--color-accent);
  border-radius: 4px;
  padding: 10px;
  display: flex;
  justify-content: space-between;
  gap: 10px;
  align-items: center;
  margin-bottom: 10px;
  flex-wrap: wrap;
  position: absolute;
  bottom: 0;
  font-size: 12px;

  .is-button {
    flex-shrink: 0;
  }
}
.AssetHistory-header {
  font-weight: bold;
  margin-bottom: 20px;
  display: flex;
  gap: 10px;
}
.AssetHistory-close {
  position: absolute;
  right: -15px;
  top: -6px;
  font-size: 25px;
  cursor: pointer;
}
</style>

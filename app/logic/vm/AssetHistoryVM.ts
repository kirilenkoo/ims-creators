import ConfirmDialog from '#components/Common/ConfirmDialog.vue';
import CreatorAssetManager from '#logic/managers/CreatorAssetManager';
import DialogManager from '#logic/managers/DialogManager';
import UiManager from '#logic/managers/UiManager';
import type { AssetChanger } from '#logic/types/AssetChanger';
import type { AssetHistoryDTO } from '#logic/types/AssetHistory';
import type { ApiResultListWithMore } from '#logic/types/ProjectTypes';
import {
  convertTranslatedTitle,
  type AssetHistoryMode,
} from '#logic/utils/assets';
import { unref } from 'vue';
import type { IAppManager } from '../managers/IAppManager';
import { AssetChangerDefault } from '../types/AssetChangerDefault';
import {
  copyAssetFullData,
  type AssetFullInstanceR,
} from '../types/AssetFullInstance';
import type { SubscriberHandler } from '../types/Subscriber';
import PromptDialog from '#components/Common/PromptDialog.vue';
import type { AssetForEdit, AssetsFullResult } from '#logic/types/AssetsType';

export class AssetHistoryVM {
  appManager: IAppManager;
  loadEpoch: number = 0;
  loadDone: boolean;
  loadError: string | null;
  mode: AssetHistoryMode = 'usual';
  history: ApiResultListWithMore<AssetHistoryDTO>;
  preview: AssetForEdit | null = null;
  comparing = false;
  restored = false;
  busy = false;
  private previewEpoch = 0;

  get local() {
    return this.appManager.get(CreatorAssetManager).localVersions;
  }

  get canRestore() {
    return (
      !this.busy && this.loadDone && !!this.preview && !!this.selectedVersionId
    );
  }

  private _selectedVersionId: string | null;
  assetChanger: AssetChanger;
  private _subscribe: SubscriberHandler | null = null;

  constructor(
    appManager: IAppManager,
    private _assetFull: AssetFullInstanceR,
    private _customProjectId: string | null = null,
  ) {
    this.appManager = appManager;
    this.loadDone = false;
    this.loadError = null;
    this.history = {
      list: [],
      more: true,
    };
    this.assetChanger = new AssetChangerDefault(
      appManager,
      this._assetFull,
      this._customProjectId,
    );
    this._selectedVersionId = null;
  }

  get assetFull() {
    return this._assetFull;
  }

  get openedAssetId() {
    return this._assetFull.id;
  }

  get selectedVersionId() {
    return this._selectedVersionId;
  }

  async init() {
    this._subscribe = this.appManager
      .get(CreatorAssetManager)
      .projectContentEvents.subscribe(async (change_res) => {
        if (change_res.aUpsIds.includes(this.openedAssetId)) {
          await this.load();
        }
      });
  }

  destroy() {
    ++this.loadEpoch;
    ++this.previewEpoch;
    if (this._subscribe) {
      this._subscribe.unsubscribe();
      this._subscribe = null;
    }
  }

  async load() {
    this.loadDone = false;
    this.loadError = null;
    const load_epoch = ++this.loadEpoch;
    try {
      const history = await this.appManager
        .get(CreatorAssetManager)
        .getHistory(this.openedAssetId);
      if (load_epoch === this.loadEpoch) {
        this.history = history;
        const id = this._selectedVersionId;
        await this.setSelectedVersionId(
          history.list.some((row) => row.id === id) ? id : null,
        );
      }
    } catch (err: any) {
      if (load_epoch === this.loadEpoch) {
        this.loadError = err.message;
      }
    } finally {
      if (load_epoch === this.loadEpoch) {
        this.loadDone = true;
      }
    }
  }

  async setSelectedVersionId(version_id: string | null) {
    const epoch = ++this.previewEpoch;
    this._selectedVersionId = version_id;
    if (!this.local) {
      this._loadAssetChangerForSelectedVersion();
      return;
    }
    this.preview = null;
    if (!version_id) {
      this.comparing = false;
      return;
    }
    try {
      const preview = await this.local.preview(this.openedAssetId, version_id);
      if (epoch === this.previewEpoch) this.preview = preview;
    } catch (err: any) {
      if (epoch === this.previewEpoch) {
        this.loadError = err.message;
        this._selectedVersionId = null;
        this.comparing = false;
      }
    }
  }

  async saveCurrent(label: string, note: string) {
    if (!this.local || this.busy) return false;
    this.busy = true;
    try {
      await this.local.save(this.openedAssetId, label, note);
      await this.load();
      return true;
    } finally {
      this.busy = false;
    }
  }

  async restoreVersion(version_id: string | null): Promise<boolean> {
    const local = this.local;
    if (!local) {
      const changer = this._loadAssetChanger(version_id);
      return changer ? changer.saveChanges() : false;
    }
    const head = this.history.list[0]?.id;
    if (
      !version_id ||
      !head ||
      version_id === head ||
      this.busy ||
      !this.loadDone
    )
      return false;
    const row = this.history.list.find((item) => item.id === version_id);
    if (!row) return false;
    this.busy = true;
    try {
      const confirm = await this.appManager
        .get(DialogManager)
        .show(ConfirmDialog, {
          header: this.appManager.$t('gddPage.restoreThisVersion'),
          message: this.appManager.$t('localHistory.confirm', {
            version: row.label || new Date(row.createdAt).toLocaleString(),
          }),
        });
      if (!confirm) return false;
      const result = await local.restore(this.openedAssetId, version_id, head);
      this.restored = true;
      this.appManager.get(CreatorAssetManager).updateFullInstanceCache(result);
      return true;
    } finally {
      this.busy = false;
    }
  }

  async saveAsCopy(
    version_id: string | null,
  ): Promise<AssetsFullResult | undefined> {
    const changed_asset = this.local
      ? version_id
        ? await this.local.preview(this.openedAssetId, version_id)
        : this._assetFull
      : unref(
          this._loadAssetChanger(version_id)?.applyChanges(this._assetFull),
        );
    if (!changed_asset) return;
    const full = copyAssetFullData(changed_asset);
    const new_title = (
      (await this.appManager.get(DialogManager).show(PromptDialog, {
        header: this.appManager.$t('gddPage.saveAsCopy', {
          element: convertTranslatedTitle(full.title ?? '', this.appManager.$t),
        }),
        message: this.appManager.$t('gddPage.inputElementName'),
        yesCaption: this.appManager.$t('gddPage.saveAsCopy'),
        value: full.title ?? '',
      })) ?? ''
    ).trim();
    if (!new_title) return;
    return await this.appManager
      .get(CreatorAssetManager)
      .copyAsset(full, new_title);
  }

  private _loadAssetChangerForSelectedVersion() {
    const asset_changer = this._loadAssetChanger(this._selectedVersionId);
    if (asset_changer) {
      this.assetChanger = asset_changer;
    }
  }

  private _loadAssetChanger(version_id: string | null): AssetChanger | null {
    if (
      !this.openedAssetId ||
      (version_id && !this.history.list.some((row) => row.id === version_id))
    )
      return null;
    const new_asset_changer = new AssetChangerDefault(
      this.appManager,
      this._assetFull,
      this._customProjectId,
    );
    if (version_id) {
      for (const item of this.history.list) {
        if (item.id === version_id) {
          break;
        }
        new_asset_changer.registerChange(this.openedAssetId, item.undo);
      }
    }
    return new_asset_changer;
  }

  async rollbackChange(change_id: string) {
    const historyRecord = this.history.list.find((r) => r.id === change_id);
    if (!historyRecord) return;
    const confirm = await this.appManager
      .get(DialogManager)
      .show(ConfirmDialog, {
        header: this.appManager.$t('common.dialogs.confirm'),
        message: this.appManager.$t('assetHistory.rollbackChangeConfirm'),
      });
    if (!confirm) return;
    await this.appManager.get(UiManager).doTask(async () => {
      await this.appManager.get(CreatorAssetManager).changeAssets({
        where: {
          id: this.openedAssetId,
        },
        set: historyRecord.undo,
      });
      await this.load();
    });
  }
  async revertToState(change_id: string) {
    const historyRecordIndex = this.history.list.findIndex(
      (r) => r.id === change_id,
    );
    if (historyRecordIndex < 0) return;
    const confirm = await this.appManager
      .get(DialogManager)
      .show(ConfirmDialog, {
        header: this.appManager.$t('common.dialogs.confirm'),
        message: this.appManager.$t('assetHistory.revertToStateConfirm'),
      });
    if (!confirm) return;
    await this.appManager.get(UiManager).doTask(async () => {
      throw new Error('NOT IMPLEMENTED');
    });
  }
}

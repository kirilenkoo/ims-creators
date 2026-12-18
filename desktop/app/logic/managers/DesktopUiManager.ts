import { registerChineseIconTitles } from '../../../i18n/assetIconTitles';
import { unref } from 'vue';
import { resolveLanguage, type DesktopLanguage } from '../../../i18n/languages';
import type { RouteLocationNamedRaw } from 'vue-router';
import type { AppManagerContext } from '~ims-app-base/logic/managers/IAppManager';
import UiManager from '~ims-app-base/logic/managers/UiManager';
import DialogManager from '~ims-app-base/logic/managers/DialogManager';
import type { LangStr } from '~ims-app-base/logic/types/ProjectTypes';
import { DesktopTabController } from '../types/DesktopTabController';
import ConfirmDialog from '~ims-app-base/components/Common/ConfirmDialog.vue';

export default class DesktopUiManager extends UiManager {
  public tabController = new DesktopTabController(this.appManager);

  private _closeRequestedHandler: (() => void) | null = null;

  override async init(context: AppManagerContext) {
    registerChineseIconTitles();
    await super.init(context);
    this._setupCloseRequestedListener();
  }

  private _setupCloseRequestedListener() {
    const handler = async () => {
      const can_close = await this.passNavigationGuards();
      if (can_close) {
        await window.imshost.window.forceClose();
      } else {
        const answer = await this.appManager
          .get(DialogManager)
          .show(
            ConfirmDialog,
            {
              header: this.appManager.$t('desktop.confirmCloseUnsavedTitle'),
              message: this.appManager.$t('desktop.confirmCloseUnsaved'),
              yesCaption: this.appManager.$t('common.dialogs.yes'),
              danger: true,
            },
          );
        if (answer) {
          await window.imshost.window.forceClose();
        }
      }
    };
    this._closeRequestedHandler = handler;
    window.subscribeCloseRequested(handler);
  }

  protected override _createBeforeUnloadHandler(): ((event: Event) => void) | null {
    return null;
  }

  // ims-app-base 0.7 narrows LangStr to its three bundled languages.
  // Keep its API at the boundary, and use the full desktop locale for persistence.
  override getLanguage(): LangStr {
    return this.desktopLanguage as LangStr;
  }

  get desktopLanguage(): DesktopLanguage {
    return resolveLanguage(this.$i18n && unref(this.$i18n.locale));
  }

  async loadLanguage() {
    const saved = resolveLanguage(await window.imshost.app.getLanguage());
    if (this.$i18n && this.desktopLanguage !== saved) {
      await this.$i18n.setLocale(saved);
    }
  }

  override async setLanguage(lang: DesktopLanguage) {
    if (!this.$i18n) return;
    const locale = resolveLanguage(lang);
    await this.$i18n.setLocale(locale);
    await window.imshost.app.setLanguage(locale);
  }

  override async openLink(to: RouteLocationNamedRaw, new_tab = false){
    if(new_tab){
      this.tabController.openNewTab(to);
    }
    else {
      await super.openLink(to, new_tab);
    }
  }

  override closePage() {
    const current_tab = this.tabController.currentTab;
    if (current_tab) this.tabController.removeTab(current_tab);
  }

  public async forceCloseApplication(){
      try {
          await this.appManager.destroy();
      }
      catch (err){
          console.log('UiManager::forceCloseApplication', err)
      }
      await window.imshost.app.exit();
  }
}

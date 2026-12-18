import contextMenu, { type Options } from "electron-context-menu";
import { storageGetKey, storageSetKey } from "../electron/storage";
import { app } from 'electron'
import deskI18nEn from '../i18n/locales/en/desktop';
import deskI18nRu from '../i18n/locales/ru/desktop';

import deskI18nDe from '../i18n/locales/de/desktop';
import deskI18nZh from '../i18n/locales/zh/desktop';
import { resolveLanguage, type DesktopLanguage } from '../i18n/languages';

export type MainSupportedLang = DesktopLanguage;
const locales = { en: deskI18nEn, ru: deskI18nRu, de: deskI18nDe, zh: deskI18nZh };

export class MainAppController{
    private _currentLanguage!: MainSupportedLang;
    private _contextMenuDisposer?: () => void;

    private _buildContextMenuLabels(): Options['labels'] {
        const t = locales[this._currentLanguage].desktop.contextMenu;
        return {
            cut: t.cut,
            copy: t.copy,
            paste: t.paste,
            selectAll: t.selectAll,
            saveImage: t.save,
            saveImageAs: t.saveImageAs,
            copyImage: t.copyImage,
            copyImageAddress: t.copyImageAddress,
            saveVideo: t.saveVideo,
            saveVideoAs: t.saveVideoAs,
            copyVideoAddress: t.copyVideoAddress,
            copyLink: t.copyLink,
            saveLinkAs: t.saveLinkAs,
            inspect: t.inspect,
        };
    }

    private _setupContextMenu() {
        if (this._contextMenuDisposer) {
            this._contextMenuDisposer();
        }
        this._contextMenuDisposer = contextMenu({
            showSearchWithGoogle: false,
            labels: this._buildContextMenuLabels(),
        });
    }

    async init(){
        const saved = await storageGetKey<string>('lang');
        this._currentLanguage = resolveLanguage(saved || app.getLocale());
        this._setupContextMenu();
    }


    getLanguage(): MainSupportedLang{
        return this._currentLanguage;
    }

    async setLanguage(lang: MainSupportedLang){
        lang = resolveLanguage(lang);
        await storageSetKey('lang', lang);
        this._currentLanguage = lang;
        this._setupContextMenu();
    }
}

export const MainAppControllerInstance = new MainAppController();

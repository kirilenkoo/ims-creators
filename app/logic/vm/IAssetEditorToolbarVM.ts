import type { ExtendedMenuListItem } from '../types/MenuList';

export interface IAssetEditorToolbarVM {
  readonly canRestoreVersion?: boolean;
  restoreVersion?(): Promise<void>;
  getToolbarActions(): ExtendedMenuListItem[];

  isUndoRedoBusy(): false | 'undo' | 'redo';
  canUndo(): boolean;
  canRedo(): boolean;
  undo(): Promise<void>;
  redo(): Promise<void>;

  isSaving(): boolean;
  getHasChanges(): boolean;
  saveChanges(): Promise<boolean>;
}

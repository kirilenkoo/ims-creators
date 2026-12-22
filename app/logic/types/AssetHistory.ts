import type {
  AssetForEdit,
  AssetsFullResult,
  AssetSetDTO,
  AssetShort,
} from './AssetsType';
import type { ApiResultListWithMore } from './ProjectTypes';
import type { UserWithNameDTO } from './UserType';

export type AssetHistoryUserDTO = {
  AccountId: string;
  Name: string;
};

export type LocalVersionKind =
  | 'initial'
  | 'auto'
  | 'manual'
  | 'beforeRestore'
  | 'restored';

export interface LocalAssetVersions {
  save(assetId: string, label: string, note: string): Promise<string>;
  preview(assetId: string, versionId: string): Promise<AssetForEdit>;
  restore(
    assetId: string,
    versionId: string,
    expectedHead: string,
  ): Promise<AssetsFullResult>;
}

export type AssetHistoryDTO = {
  kind?: LocalVersionKind;
  label?: string | null;
  note?: string | null;
  id: string;
  undo: AssetSetDTO;
  redo: AssetSetDTO;
  user: AssetHistoryUserDTO;
  createdAt: string;
};

export type AssetGlobalHistoryDTO = {
  id: string;
  user: UserWithNameDTO;
  assetIds: string[];
  createdAt: string;
};

export type AssetGlobalHistoryResultObjectsDTO = {
  assetShorts: {
    [key: string]: AssetShort;
  };
};

export type AssetGlobalHistoryResultDTO =
  ApiResultListWithMore<AssetGlobalHistoryDTO> & {
    objects: AssetGlobalHistoryResultObjectsDTO;
    list: AssetGlobalHistoryDTO[];
  };

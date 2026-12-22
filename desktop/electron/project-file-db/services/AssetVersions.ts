import { createHash, randomUUID } from 'node:crypto';
import { gzip, gunzip } from 'node:zlib';
import { promisify } from 'node:util';
import { BLOCK_NAME_META } from '~ims-app-base/logic/constants';
import type { ProjectFileDb, ProjectFileDbAsset } from '../ProjectFileDb';
import { ProjectFileDbTransaction } from '../logic/ProjectFileDbTransaction';
import type { AssetForEdit } from '~ims-app-base/logic/types/AssetsType';
import type { AssetHistoryDTO, LocalVersionKind } from '~ims-app-base/logic/types/AssetHistory';
import { MIN_ASSET_RIGHTS_TO_HISTORY } from '~ims-app-base/logic/types/Rights';

// A version owns content only. Never restore a stale path, id claim, access
// rights, workspace position, comment thread or computed inheritance cache.
function content(asset: ProjectFileDbAsset) {
    return {
        title: asset.title,
        name: asset.name,
        ownIcon: asset.ownIcon,
        isAbstract: asset.isAbstract,
        parentIds: asset.parentIds,
        // JSON files synthesize an empty metadata block on reload.
        blocks: asset.blocks.filter(b => b.name !== BLOCK_NAME_META || b.delete || Object.keys(b.props).length > 0).map(b => ({
            id: b.id, type: b.type, name: b.name, title: b.title,
            index: b.index, own: b.own, ownTitle: b.ownTitle ?? b.title, props: b.props,
            delete: b.delete,
        })),
    };
}
type Snapshot = ReturnType<typeof content>;
type Head = { version_id: string; digest: string; kind: LocalVersionKind; started_at: number };

const MERGE_MS = 60_000;
const compress = promisify(gzip);
const decompress = promisify(gunzip);

export class AssetVersions {
    constructor(private db: ProjectFileDb) {}

    private current(id: string) {
        const asset = this.db.asset.assets.byId.get(id);
        if (!asset || this.db.asset.systemAssets.byId.has(id) || asset.rights < MIN_ASSET_RIGHTS_TO_HISTORY) throw new Error('Asset unavailable');
        return asset;
    }

    // Caller holds the project's write queue. Anchors preserve the initial
    // state, including for projects created before local history existed.
    async record(asset: ProjectFileDbAsset, kind: LocalVersionKind, label?: string, note?: string) {
        const json = JSON.stringify(content(asset));
        const digest = createHash('sha256').update(json).digest('hex');
        const [head]: Head[] = await this.db.dataSource.query(
            'SELECT version_id, digest, kind, started_at FROM asset_versions WHERE asset_id = ? ORDER BY seq DESC LIMIT 1',
            [asset.id],
        );
        if (head?.digest === digest && (kind === 'auto' || kind === 'initial')) return head.version_id;
        const now = Date.now();
        const id = randomUUID();
        const data = await compress(json, { level: 1 });
        // Fixed window, not a sliding timeout: even uninterrupted typing
        // produces a new version each minute. Never replace a pinned version.
        if (kind === 'auto' && head?.kind === 'auto' && now >= head.started_at && now - head.started_at < MERGE_MS) {
            await this.db.dataSource.query(
                'UPDATE asset_versions SET version_id = ?, created_at = ?, digest = ?, snapshot = ? WHERE version_id = ?',
                [id, now, digest, data, head.version_id],
            );
        } else {
            await this.db.dataSource.query(
                'INSERT INTO asset_versions (asset_id, version_id, created_at, started_at, kind, label, note, digest, snapshot) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
                [asset.id, id, now, now, kind, label ?? null, note ?? null, digest, data],
            );
        }
        return id;
    }

    async list(assetId: string) {
        return this.db.runExclusiveWrite(async () => {
            const asset = this.current(assetId);
            await this.record(asset, 'initial');
            const rows: { version_id: string; created_at: number; kind: LocalVersionKind; label: string | null; note: string | null }[] =
                await this.db.dataSource.query(
                    'SELECT version_id, created_at, kind, label, note FROM asset_versions WHERE asset_id = ? ORDER BY seq DESC',
                    [assetId],
                );
            const list: AssetHistoryDTO[] = rows.map(row => ({
                id: row.version_id, createdAt: new Date(row.created_at).toISOString(),
                kind: row.kind, label: row.label, note: row.note,
                user: { AccountId: '', Name: '' }, undo: {}, redo: {},
            }));
            return { list, more: false };
        });
    }

    save(assetId: string, label: string, note: string) {
        return this.db.runExclusiveWrite(async () => {
            if (!label.trim() || label.length > 120 || note.length > 2000) throw new Error('Invalid version description');
            return this.record(this.current(assetId), 'manual', label.trim(), note.trim());
        });
    }

    private async materialize(asset: ProjectFileDbAsset, versionId: string): Promise<ProjectFileDbAsset> {
        const [row] = await this.db.dataSource.query(
            'SELECT snapshot, digest FROM asset_versions WHERE asset_id = ? AND version_id = ?',
            [asset.id, versionId],
        );
        if (!row) throw new Error('Version unavailable');
        const json = (await decompress(row.snapshot)).toString('utf8');
        if (createHash('sha256').update(json).digest('hex') !== row.digest) throw new Error('Damaged version');
        const saved: Snapshot = JSON.parse(json);
        const now = new Date().toISOString();
        return {
            ...asset, title: saved.title, ownTitle: saved.title, name: saved.name,
            ownIcon: saved.ownIcon, icon: saved.ownIcon, parentIds: saved.parentIds,
            isAbstract: saved.isAbstract, updatedAt: now, computedAt: undefined,
            blocks: saved.blocks.map(b => ({
                ...b, createdAt: now, updatedAt: now, computed: {}, inherited: null,
            })),
        };
    }

    preview(assetId: string, versionId: string): Promise<AssetForEdit> {
        return this.db.runExclusiveWrite(async () => {
            const snapshot = await this.materialize(this.current(assetId), versionId);
            const full = await this.db.asset.computeFullAsset(snapshot, null, true);
            return {
                ...full,
                blocks: full.blocks.filter(b => !b.delete).map(b => ({ ...b, rights: full.rights })),
            };
        });
    }

    restore(assetId: string, versionId: string, expectedHead: string) {
        return this.db.runExclusiveWrite(async () => {
            const current = this.current(assetId);
            const restored = await this.materialize(current, versionId);
            const head = await this.record(current, 'initial');
            if (head !== expectedHead || head === versionId) throw new Error('The current version changed. Refresh history and try again.');
            const conflict = restored.name && this.db.asset.assets.byName.get(restored.name);
            if (conflict && conflict.id !== assetId) throw new Error('Asset name already in use');
            for (const id of restored.parentIds) {
                const parent = this.db.asset.assets.byId.get(id);
                if (!parent || id === assetId || parent.typeIds.includes(assetId)) throw new Error('Invalid or missing parent type');
            }
            // Durably save the pre-image BEFORE touching the file. Use the
            // normal transaction for renames, watcher suppression and events.
            await this.record(current, 'beforeRestore');
            const tx = new ProjectFileDbTransaction(this.db);
            tx.changeAsset(current, restored);
            await tx.commit();
            await this.record(restored, 'restored');
            return this.db.asset.assetsGetFull({ where: { id: [assetId] } });
        });
    }
}

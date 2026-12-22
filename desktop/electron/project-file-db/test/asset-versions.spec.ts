import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ProjectFileDb } from '../ProjectFileDb';

vi.mock('@parcel/watcher', () => ({
    default: {
        subscribe: async () => ({ unsubscribe: async () => {} }),
        writeSnapshot: async () => {},
    },
}));

const id = '99999999-9999-4999-8999-999999999999';
const block = '11111111-1111-4111-8111-111111111111';
let db: ProjectFileDb;
let dir: string;
const list = async () => (await db.asset.assetsGetHistory(id)).list;
const rename = (title: string) => db.asset.assetsChangeBatch({ ops: [{ where: { id }, set: { title } }] });
async function reopen() {
    await db.destroy();
    db = new ProjectFileDb(dir);
    await db.init();
}

beforeEach(async () => {
    dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ims-versions-'));
    db = new ProjectFileDb(dir);
    await db.init({ id: 'EWvDFxqn', title: 'Test project', rootWorkspaceId: null });
    await db.asset.assetsCreate({ id, set: { title: '第一版', blocks: {
        ['@' + block]: { type: 'text', name: 'body', title: '正文', props: { value: '原文' }, index: 1 },
    } } });
});
afterEach(async () => {
    vi.restoreAllMocks();
    await db.destroy();
    fs.rmSync(dir, { recursive: true, force: true });
});

test('keeps the initial state, coalesces rapid saves, separates time windows and named versions', async () => {
    const first = await list();
    expect(first).toHaveLength(1);
    await rename('A');
    await rename('B');
    await rename('B');
    expect((await list()).map(row => row.kind)).toEqual(['auto', 'initial']);
    const now = Date.now();
    vi.spyOn(Date, 'now').mockReturnValue(now + 61000);
    await rename('C');
    const named = await db.asset.versions.save(id, '  试玩  ', '降低难度');
    await rename('D');
    const rows = await list();
    expect(rows.map(r => r.kind)).toEqual(['auto', 'manual', 'auto', 'auto', 'initial']);
    expect(rows[1]).toMatchObject({ id: named, label: '试玩', note: '降低难度' });
    expect((await db.asset.versions.preview(id, rows[3].id)).title).toBe('B');
    expect(db.asset.assets.byId.get(id)?.title).toBe('D');
});

test('reopens history, previews without modifying the live cache and restores blocks in both directions', async () => {
    const original = await db.asset.versions.save(id, '命名版', '设计说明');
    await db.asset.assetsChangeBatch({ ops: [{ where: { id }, set: { title: '修改后', blocks: {
        body: { props: { value: '新版', added: 'extra' } },
        '@22222222-2222-4222-8222-222222222222': { type: 'text', name: 'extra', index: 2, props: { value: '新增' } },
    } } }] });
    await reopen();
    const rows = await list();
    expect(rows[0].kind).toBe('auto');
    expect(rows.find(r => r.id === original)?.note).toBe('设计说明');
    const preview = await db.asset.versions.preview(id, original);
    expect(preview.blocks.find(b => b.name === 'body')?.computed.value).toBe('原文');
    expect((await db.asset.getAssetFullById(id))?.title).toBe('修改后');
    await db.asset.versions.restore(id, original, rows[0].id);
    const restored = await db.asset.getAssetFullById(id);
    expect(restored?.title).toBe('第一版');
    expect(restored?.blocks.find(b => b.name === 'body')?.props).toEqual({ value: '原文' });
    expect(restored?.blocks.some(b => b.name === 'extra')).toBe(false);
    const after = await list();
    expect(after.slice(0, 2).map(r => r.kind)).toEqual(['restored', 'beforeRestore']);
    await db.asset.versions.restore(id, after[1].id, after[0].id);
    await reopen();
    const recovered = await db.asset.getAssetFullById(id);
    expect(recovered?.title).toBe('修改后');
    expect(recovered?.blocks.find(b => b.name === 'extra')?.props.value).toBe('新增');
});

test('rejects stale, missing and cross-asset versions without overwriting newer content', async () => {
    const initial = (await list())[0].id;
    await rename('A');
    const oldHead = (await list())[0].id;
    await rename('B');
    await expect(db.asset.versions.restore(id, initial, oldHead)).rejects.toThrow();
    const other = '77777777-7777-4777-8777-777777777777';
    await db.asset.assetsCreate({ id: other, set: { title: 'Other' } });
    await expect(db.asset.versions.preview(other, initial)).rejects.toThrow();
    await expect(db.asset.versions.restore(id, 'bad', (await list())[0].id)).rejects.toThrow();
    expect(db.asset.assets.byId.get(id)?.title).toBe('B');
});

test('an existing project gets a baseline on its first edit even without opening history', async () => {
    await db.dataSource.query('DELETE FROM asset_versions WHERE asset_id = ?', [id]);
    await rename('新版');
    const rows = await list();
    expect(rows.map(r => r.kind)).toEqual(['auto', 'initial']);
    expect((await db.asset.versions.preview(id, rows[1].id)).title).toBe('第一版');
    await expect(db.asset.versions.save(id, '  ', '')).rejects.toThrow();
    expect(await list()).toEqual(rows);
});

test('a failed safety snapshot leaves the live asset untouched', async () => {
    const original = (await list())[0].id;
    await rename('最新版');
    const head = (await list())[0].id;
    await db.dataSource.query(`CREATE TRIGGER fail_history BEFORE INSERT ON asset_versions
        WHEN NEW.kind = 'beforeRestore' BEGIN SELECT RAISE(ABORT, 'no space'); END`);
    await expect(db.asset.versions.restore(id, original, head)).rejects.toThrow('no space');
    expect(db.asset.assets.byId.get(id)?.title).toBe('最新版');
    expect((await list())[0].id).toBe(head);
});

test('preview and restore keep inheritance, without copying resolved values into the child', async () => {
    const child = '77777777-7777-4777-8777-777777777777';
    await db.asset.assetsCreate({ id: child, set: { title: '派生元素', parentIds: [id] } });
    const original = await db.asset.versions.save(child, '继承', '');
    await db.asset.assetsChange({ where: { id: child }, set: { blocks: { body: { props: { value: '覆盖' } } } } });
    const preview = await db.asset.versions.preview(child, original);
    expect(preview.blocks.find(b => b.name === 'body')?.computed.value).toBe('原文');
    expect((await db.asset.getAssetFullById(child))?.blocks.find(b => b.name === 'body')?.computed.value).toBe('覆盖');
    const head = (await db.asset.assetsGetHistory(child)).list[0].id;
    await db.asset.versions.restore(child, original, head);
    const restored = (await db.asset.getAssetFullById(child))?.blocks.find(b => b.name === 'body');
    expect(restored?.props).toEqual({});
    expect(restored?.computed.value).toBe('原文');
});

test('diff reports authored property changes and added/removed blocks, ignoring timestamps', async () => {
    const { versionDifferences } = await import('~ims-app-base/logic/types/versionDifferences');
    const a = await db.asset.versions.preview(id, (await list())[0].id);
    const b = structuredClone(a);
    b.updatedAt = 'later';
    expect(versionDifferences(a, b)).toEqual([]);
    b.blocks[0].props.value = { Str: '改写', Ops: [{ insert: '改写' }] };
    b.blocks.push({ ...b.blocks[0], id: 'new-id', title: '新增' });
    expect(versionDifferences(a, b)).toContainEqual({ field: 'props.value', block: '正文', before: '原文', after: '改写' });
    expect(versionDifferences(a, b)).toContainEqual({ field: 'type', block: '新增', before: undefined, after: 'text' });
    expect(versionDifferences(b, a)).toContainEqual({ field: 'type', block: '新增', before: 'text', after: undefined });
});

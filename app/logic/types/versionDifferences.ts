import type { AssetForEdit } from './AssetsType';

export type VersionDifference = {
  field: string;
  block?: string;
  before?: string;
  after?: string;
};

// Compare authored values, ignoring cache markers, rights and timestamps.
// Properties can contain rich text. Show plain text unless only formatting changed.
export function versionDifferences(
  previous: AssetForEdit,
  current: AssetForEdit,
) {
  const changes: VersionDifference[] = [];
  function add(field: string, a: unknown, b: unknown, block?: string) {
    const rawA = JSON.stringify(a);
    const rawB = JSON.stringify(b);
    if (rawA === rawB) return;
    function display(value: unknown) {
      if (typeof value === 'string') return value || '""';
      if (
        value &&
        typeof value === 'object' &&
        'Str' in value &&
        typeof value.Str === 'string'
      )
        return value.Str;
      return JSON.stringify(value, null, 2);
    }
    const before = display(a);
    const after = display(b);
    changes.push({
      field,
      block,
      before: before === after ? rawA : before,
      after: before === after ? rawB : after,
    });
  }
  for (const field of [
    'title',
    'name',
    'ownIcon',
    'isAbstract',
    'parentIds',
  ] as const) {
    add(field, previous[field], current[field]);
  }
  const oldBlocks = new Map(previous.blocks.map((b) => [b.id, b]));
  const newBlocks = new Map(current.blocks.map((b) => [b.id, b]));
  for (const id of new Set([...oldBlocks.keys(), ...newBlocks.keys()])) {
    const a = oldBlocks.get(id);
    const b = newBlocks.get(id);
    const caption =
      b?.title || a?.title || b?.name || a?.name || b?.type || a?.type || id;
    for (const field of ['type', 'name', 'title', 'index'] as const) {
      if ((!a || !b) && field !== 'type') continue;
      add(field, a?.[field], b?.[field], caption);
    }
    for (const key of new Set([
      ...Object.keys(a?.props ?? {}),
      ...Object.keys(b?.props ?? {}),
    ])) {
      add('props.' + key, a?.props?.[key], b?.props?.[key], caption);
    }
  }
  return changes;
}

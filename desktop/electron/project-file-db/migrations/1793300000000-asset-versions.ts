import type { MigrationInterface, QueryRunner } from 'typeorm';

export class AssetVersions1793300000000 implements MigrationInterface {
    name = 'AssetVersions1793300000000';

    async up(runner: QueryRunner) {
        await runner.query(`CREATE TABLE asset_versions (
            seq INTEGER PRIMARY KEY AUTOINCREMENT,
            asset_id TEXT NOT NULL,
            version_id TEXT NOT NULL UNIQUE,
            created_at INTEGER NOT NULL,
            started_at INTEGER NOT NULL,
            kind TEXT NOT NULL,
            label TEXT,
            note TEXT,
            digest TEXT NOT NULL,
            snapshot BLOB NOT NULL
        )`);
        await runner.query('CREATE INDEX asset_versions_list ON asset_versions(asset_id, seq DESC)');
    }

    async down(runner: QueryRunner) {
        await runner.query('DROP TABLE asset_versions');
    }
}

import type Database from 'better-sqlite3'

export const migration = {
  version: '0004_legacy_account_links',
  up(db: Database.Database) {
    db.exec(`
      CREATE TABLE legacy_account_links (
        id INTEGER PRIMARY KEY,
        account_id INTEGER NOT NULL REFERENCES account_users(id) ON DELETE RESTRICT,
        source_namespace TEXT NOT NULL CHECK (length(trim(source_namespace)) BETWEEN 1 AND 128),
        legacy_subject_id TEXT NOT NULL CHECK (length(trim(legacy_subject_id)) BETWEEN 1 AND 256),
        verification_method TEXT NOT NULL CHECK (
          verification_method IN ('legacy_password', 'one_time_token', 'admin_review', 'verified_data_migration')
        ),
        verified_at INTEGER NOT NULL,
        created_at INTEGER NOT NULL,
        UNIQUE (source_namespace, legacy_subject_id),
        UNIQUE (account_id, source_namespace)
      ) STRICT;

      CREATE INDEX idx_legacy_account_links_account
        ON legacy_account_links(account_id);
    `)
  },
}

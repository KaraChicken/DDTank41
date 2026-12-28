import type Database from 'better-sqlite3'

export interface Migration {
  version: string
  up: (db: Database.Database) => void
}

export const migration: Migration = {
  version: '0003_lobby_guild_inventory',
  up(db) {
    db.exec(`
      CREATE TABLE game_characters (
        id INTEGER PRIMARY KEY,
        account_id INTEGER NOT NULL UNIQUE REFERENCES account_users(id) ON DELETE CASCADE,
        nickname TEXT NOT NULL UNIQUE,
        grade INTEGER NOT NULL DEFAULT 1,
        gp INTEGER NOT NULL DEFAULT 0,
        attack INTEGER NOT NULL DEFAULT 10,
        defence INTEGER NOT NULL DEFAULT 10,
        agility INTEGER NOT NULL DEFAULT 10,
        luck INTEGER NOT NULL DEFAULT 10,
        sex INTEGER NOT NULL DEFAULT 0 CHECK (sex IN (0, 1)),
        colors TEXT NOT NULL DEFAULT '',
        skin TEXT NOT NULL DEFAULT '',
        style TEXT NOT NULL DEFAULT '',
        created_at INTEGER NOT NULL,
        updated_at INTEGER NOT NULL
      ) STRICT;

      CREATE TABLE game_guilds (
        id INTEGER PRIMARY KEY,
        name TEXT NOT NULL UNIQUE COLLATE NOCASE,
        description TEXT NOT NULL DEFAULT '',
        announcement TEXT NOT NULL DEFAULT '',
        level INTEGER NOT NULL DEFAULT 1,
        max_members INTEGER NOT NULL DEFAULT 50,
        open_apply INTEGER NOT NULL DEFAULT 1 CHECK (open_apply IN (0, 1)),
        owner_character_id INTEGER NOT NULL REFERENCES game_characters(id),
        created_at INTEGER NOT NULL
      ) STRICT;

      CREATE TABLE game_guild_members (
        guild_id INTEGER NOT NULL REFERENCES game_guilds(id) ON DELETE CASCADE,
        character_id INTEGER NOT NULL UNIQUE REFERENCES game_characters(id) ON DELETE CASCADE,
        role TEXT NOT NULL DEFAULT 'member' CHECK (role IN ('chairman', 'officer', 'member')),
        joined_at INTEGER NOT NULL,
        PRIMARY KEY (guild_id, character_id)
      ) STRICT;

      CREATE INDEX idx_game_guild_members_guild ON game_guild_members(guild_id, joined_at);

      CREATE TABLE game_guild_applications (
        guild_id INTEGER NOT NULL REFERENCES game_guilds(id) ON DELETE CASCADE,
        character_id INTEGER NOT NULL REFERENCES game_characters(id) ON DELETE CASCADE,
        state TEXT NOT NULL DEFAULT 'pending' CHECK (state IN ('pending', 'approved', 'rejected')),
        created_at INTEGER NOT NULL,
        PRIMARY KEY (guild_id, character_id)
      ) STRICT;

      CREATE TABLE game_inventory_items (
        id INTEGER PRIMARY KEY,
        character_id INTEGER NOT NULL REFERENCES game_characters(id) ON DELETE CASCADE,
        template_id INTEGER NOT NULL,
        item_name TEXT NOT NULL,
        category_id INTEGER NOT NULL DEFAULT 0,
        slot_id INTEGER NOT NULL DEFAULT 0,
        bag_type INTEGER NOT NULL DEFAULT 0,
        count INTEGER NOT NULL DEFAULT 1 CHECK (count >= 0),
        place INTEGER NOT NULL DEFAULT 0,
        is_bound INTEGER NOT NULL DEFAULT 0 CHECK (is_bound IN (0, 1)),
        is_equipped INTEGER NOT NULL DEFAULT 0 CHECK (is_equipped IN (0, 1)),
        valid_days INTEGER NOT NULL DEFAULT 0,
        strengthen_level INTEGER NOT NULL DEFAULT 0,
        attack_compose INTEGER NOT NULL DEFAULT 0,
        defend_compose INTEGER NOT NULL DEFAULT 0,
        agility_compose INTEGER NOT NULL DEFAULT 0,
        luck_compose INTEGER NOT NULL DEFAULT 0,
        color TEXT NOT NULL DEFAULT '',
        skin TEXT NOT NULL DEFAULT '',
        begin_at INTEGER NOT NULL,
        hole1 INTEGER NOT NULL DEFAULT 0,
        hole2 INTEGER NOT NULL DEFAULT 0,
        hole3 INTEGER NOT NULL DEFAULT 0,
        hole4 INTEGER NOT NULL DEFAULT 0,
        hole5 INTEGER NOT NULL DEFAULT 0,
        hole6 INTEGER NOT NULL DEFAULT 0
      ) STRICT;

      CREATE INDEX idx_game_inventory_owner_bag ON game_inventory_items(character_id, bag_type, place);

      INSERT INTO game_characters (account_id, nickname, created_at, updated_at)
      SELECT id, username, created_at, updated_at FROM account_users;
    `)
  },
}

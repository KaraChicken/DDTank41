import { getDatabase } from '../db/connection'

export interface GameServerSummary {
  id: number
  serverCode: string
  displayName: string
  status: 'enabled' | 'disabled' | 'maintenance'
  legacyServerId: string | null
  createdAt: number
  updatedAt: number
}

interface GameServerRow {
  id: number
  server_code: string
  display_name: string
  status: GameServerSummary['status']
  legacy_server_id: string | null
  created_at: number
  updated_at: number
}

export function listEnabledGameServers(): GameServerSummary[] {
  const rows = getDatabase()
    .prepare(`
      SELECT id, server_code, display_name, status,
             legacy_server_id, created_at, updated_at
      FROM game_servers
      WHERE status = 'enabled'
      ORDER BY server_code ASC
    `)
    .all() as GameServerRow[]

  return rows.map(row => ({
    id: row.id,
    serverCode: row.server_code,
    displayName: row.display_name,
    status: row.status,
    legacyServerId: row.legacy_server_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  }))
}

import { listEnabledGameServers } from '../../../repositories/gameServerRepository'

export default defineEventHandler(() => ({
  data: listEnabledGameServers(),
}))

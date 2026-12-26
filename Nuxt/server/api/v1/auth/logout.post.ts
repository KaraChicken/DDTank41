import { destroyAccountSession } from '../../../utils/auth'

export default defineEventHandler((event) => {
  destroyAccountSession(event)
  return { data: { loggedOut: true } }
})

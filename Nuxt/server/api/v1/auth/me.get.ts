import { getAuthenticatedAccount } from '../../../utils/auth'

export default defineEventHandler((event) => ({
  data: {
    account: getAuthenticatedAccount(event),
  },
}))

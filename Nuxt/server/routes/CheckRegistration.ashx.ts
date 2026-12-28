import { createCheckRegistrationPayload } from '../utils/legacyRequestResponses'

export default defineEventHandler((event) => {
  setResponseHeader(event, 'content-type', 'text/plain')
  return createCheckRegistrationPayload()
})

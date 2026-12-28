import {
  createLegacyServerListFailureXml,
  createLegacyServerListXml,
  getLiveCenterServerList,
} from '../services/centerServerCatalog'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'content-type', 'text/plain; charset=utf-8')
  const { centerWcfUrl } = useRuntimeConfig(event)

  try {
    if (!centerWcfUrl) throw new Error('NUXT_CENTER_WCF_URL is not configured.')
    return createLegacyServerListXml(await getLiveCenterServerList(centerWcfUrl))
  } catch (error) {
    console.error('Load CenterService server list failed:', error)
    return createLegacyServerListFailureXml()
  }
})

import {
  createLegacyServerListFailureXml,
  createLegacyServerListXml,
  getLiveCenterServerList,
  getNodeCenterServerList,
} from '../services/centerServerCatalog'

export default defineEventHandler(async (event) => {
  setResponseHeader(event, 'content-type', 'text/plain; charset=utf-8')
  const { centerTcpCatalogUrl, centerWcfUrl } = useRuntimeConfig(event)

  try {
    if (centerTcpCatalogUrl) {
      return createLegacyServerListXml(await getNodeCenterServerList(centerTcpCatalogUrl))
    }
    if (!centerWcfUrl) throw new Error('Neither NUXT_CENTER_TCP_CATALOG_URL nor NUXT_CENTER_WCF_URL is configured.')
    return createLegacyServerListXml(await getLiveCenterServerList(centerWcfUrl))
  } catch (error) {
    console.error('Load CenterService server list failed:', error)
    return createLegacyServerListFailureXml()
  }
})

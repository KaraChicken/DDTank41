import { createServer } from 'node:http'

const port = Number(process.env.MOCK_CENTER_WCF_PORT || 4002)
const responseBody = `<?xml version="1.0"?>
<s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/"><s:Body>
  <GetServerListResponse xmlns="http://tempuri.org/"><GetServerListResult xmlns:a="http://schemas.datacontract.org/2004/07/Center.Server">
    <a:ServerData><a:Id>3</a:Id><a:Ip>127.0.0.1</a:Ip><a:LowestLevel>1</a:LowestLevel><a:MustLevel>10</a:MustLevel><a:Name>DD &amp; Tank</a:Name><a:Online>21</a:Online><a:Port>9569</a:Port><a:State>2</a:State></a:ServerData>
    <a:ServerData><a:Id>4</a:Id><a:Ip>127.0.0.2</a:Ip><a:LowestLevel>1</a:LowestLevel><a:MustLevel>10</a:MustLevel><a:Name>Hidden</a:Name><a:Online>99</a:Online><a:Port>9569</a:Port><a:State>-1</a:State></a:ServerData>
  </GetServerListResult></GetServerListResponse>
</s:Body></s:Envelope>`

createServer((request, response) => {
  if (
    request.method !== 'POST'
    || request.headers.soapaction !== '"http://tempuri.org/ICenterService/GetServerList"'
  ) {
    response.writeHead(400, { 'content-type': 'text/plain' })
    response.end('Unexpected SOAP request')
    return
  }

  response.writeHead(200, { 'content-type': 'text/xml; charset=utf-8' })
  response.end(responseBody)
}).listen(port, '127.0.0.1', () => {
  process.stdout.write(`Mock CenterService BasicHttp endpoint listening on 127.0.0.1:${port}.\n`)
})

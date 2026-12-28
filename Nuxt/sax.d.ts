declare module 'sax' {
  export interface SAXTag {
    name: string
  }

  export interface SAXParser {
    onopentag: ((tag: SAXTag) => void) | null
    onclosetag: ((name: string) => void) | null
    ontext: ((text: string) => void) | null
    write(xml: string): SAXParser
    close(): SAXParser
  }

  const sax: {
    parser(strict: boolean, options?: { trim?: boolean }): SAXParser
  }
  export default sax
}

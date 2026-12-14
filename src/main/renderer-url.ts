export function devRendererUrl(packaged: boolean, value?: string): string | undefined {
  if (packaged || !value || !URL.canParse(value)) return
  const url = new URL(value)
  if (url.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname)) {
    return url.href
  }
}

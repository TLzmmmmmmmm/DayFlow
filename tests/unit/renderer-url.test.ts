import { expect, test } from 'vitest'
import { devRendererUrl } from '../../src/main/renderer-url'

test('packaged windows always load local files, even with a dev URL in the environment', () => {
  expect(devRendererUrl(true, 'http://localhost:5173/')).toBeUndefined()
})

test('only a local development server can replace the built renderer', () => {
  expect(devRendererUrl(false, 'http://localhost:5173/')).toBe('http://localhost:5173/')
  expect(devRendererUrl(false, 'http://localhost.example/')).toBeUndefined()
  expect(devRendererUrl(false, 'file:///tmp/page.html')).toBeUndefined()
  expect(devRendererUrl(false, 'broken')).toBeUndefined()
})

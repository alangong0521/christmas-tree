// 生成可直接双击打开的离线单文件 HTML（内联全部 JS/CSS/字体，不含摄像头手势模型）。
// 用法：npm run build:offline
import { build } from 'vite'
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(fileURLToPath(new URL('..', import.meta.url)))
const outDir = path.join(root, 'dist-offline')
const target = path.join(root, '极光星愿圣诞树-双击打开.html')
const offlineGestures = path.join(root, 'src/gestures/GestureManagerOffline.js')

await build({
  root,
  base: './',
  configFile: false,
  publicDir: false,
  logLevel: 'warn',
  plugins: [
    {
      name: 'offline-gestures',
      enforce: 'pre',
      resolveId(source) {
        if (/(^|[\\/])gestures[\\/]GestureManager\.js$/.test(source)) return offlineGestures
        return null
      },
    },
  ],
  build: {
    outDir,
    emptyOutDir: true,
    assetsInlineLimit: 0,
    cssCodeSplit: false,
    rollupOptions: {
      input: path.join(root, 'index.html'),
      output: {
        inlineDynamicImports: true,
        entryFileNames: 'app.js',
        assetFileNames: 'app[extname]',
      },
    },
  },
})

const read = file => readFile(path.join(outDir, file), 'utf8')
const b64 = async file => (await readFile(path.join(root, file))).toString('base64')
let html = await read('index.html')

const scriptMatch = html.match(/<script[^>]*src="([^"]+)"[^>]*><\/script>/)
const styleMatch = html.match(/<link[^>]*rel="stylesheet"[^>]*>/)
if (!scriptMatch) throw new Error('找不到构建入口脚本')

let js = await read(scriptMatch[1].replace(/^\.\//, ''))
let css = ''
if (styleMatch) {
  const href = styleMatch[0].match(/href="([^"]+)"/)?.[1]
  if (href) css = await read(href.replace(/^\.\//, ''))
}

const fonts = {
  'cormorant.woff2': await b64('public/fonts/cormorant.woff2'),
  'cormorant-italic.woff2': await b64('public/fonts/cormorant-italic.woff2'),
  'noto-serif-headline.woff2': await b64('public/fonts/noto-serif-headline.woff2'),
}
for (const [name, data] of Object.entries(fonts)) {
  const re = new RegExp(`url\\((['"]?)\\/?fonts\\/${name.replace('.', '\\.')}\\1\\)`, 'g')
  css = css.replace(re, () => `url(data:font/woff2;base64,${data})`)
}

js = js.replace(/<\/script/gi, () => '<\\/script')
html = html
  .replace(styleMatch?.[0] ?? '', () => `<style>${css}</style>`)
  .replace(scriptMatch[0], () => `<script type="module">${js}</script>`)

await writeFile(target, html)
console.log('离线单文件 HTML 已生成：', target, (Buffer.byteLength(html) / 1048576).toFixed(2) + ' MB')

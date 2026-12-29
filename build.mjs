// Bundle only Local's public viewer. The CLI and generated snapshots need no packages.
import { build, transform } from 'esbuild'
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { relative, resolve } from 'node:path'

const root = import.meta.dirname
const styles = new Map()
const bundle = await build({
  absWorkingDir: root,
  entryPoints: ['workspace/App.tsx'],
  outfile: 'viewer/app.js',
  write: false,
  bundle: true,
  target: 'es2022',
  platform: 'browser',
  format: 'iife',
  jsx: 'automatic',
  minify: true,
  legalComments: 'none',
  metafile: true,
  define: { 'process.env.NODE_ENV': '"production"' },
  loader: { '.svg': 'dataurl', '.png': 'dataurl', '.webp': 'dataurl' },
  plugins: [
    {
      name: 'static-affectui-styles',
      setup(builder) {
        // Extract the upstream CSS without evaluating component source. One nonce
        // covers all styles, including the ones React would otherwise inject.
        builder.onLoad({ filter: /components[\\/]ui[\\/].+\.tsx$/ }, ({ path }) => {
          const text = readFileSync(path, 'utf8')
          const marker = 'const css = /* css */ ' + String.fromCharCode(96)
          const [code, literal] = text.split(marker)
          if (
            !literal ||
            !literal.trim().endsWith(String.fromCharCode(96) + ';') ||
            literal.includes('$' + '{')
          )
            throw Error('Review component CSS format: ' + path)
          styles.set(relative(root, path), literal.trimEnd().slice(0, -2))
          const contents = code.replace(
            /<style href="ui-[\w-]+" precedence="default">\s*\{css\}\s*<\/style>/g,
            '',
          )
          if (contents.includes('<style') || code === contents)
            throw Error('Unexpected style injection: ' + path)
          return { contents, loader: 'tsx' }
        })
      },
    },
  ],
})
for (const dep of Object.keys(bundle.metafile.inputs)) {
  if (
    dep.startsWith('..') ||
    dep.includes('/node_modules/') ||
    (dep.startsWith('node_modules/') &&
      !/^node_modules\/(?:react|react-dom|scheduler|lucide-react)\//.test(dep))
  ) {
    throw Error('Unexpected viewer dependency ' + dep)
  }
}
const vendor = await transform(
  [...styles]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([, css]) => css)
    .join('\n'),
  { loader: 'css', minify: true },
)
mkdirSync(resolve(root, 'viewer'), { recursive: true })
for (const f of bundle.outputFiles) {
  if (/<\/(?:style|script)\b/i.test(f.text))
    throw Error('Unexpected closing tag in the embedded viewer')
  writeFileSync(f.path, (f.path.endsWith('.css') ? vendor.code : '') + f.text)
}
console.log('Built the offline workspace with ' + styles.size + ' affectUI components')

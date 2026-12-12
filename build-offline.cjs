const {readFileSync, writeFileSync} = require('node:fs');
const path = require('node:path');
const esbuild = require('esbuild');

const local = name => path.join(__dirname, name);
const read = name => readFileSync(local(name), 'utf8');

// V9 characters and effects are procedural, so the old hero and enemy rigs
// stay in the repo but are not embedded in the single-file build.
const drop = new Set([
  'assets/character.glb',
  'assets/hero-sword.glb',
  'assets/hero-shield.glb',
  'assets/enemies/enemy-warrior.glb',
  'assets/enemies/enemy-rogue.glb'
]);

function embeddedModels(html) {
  const marker = 'window.__embeddedModels=';
  const start = html.indexOf(marker);
  if (start < 0) throw Error('找不到内嵌模型');
  let depth = 0;
  const from = start + marker.length;
  let end = from;
  for (; end < html.length; end++) {
    const ch = html[end];
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) { end++; break; }
    }
  }
  const models = JSON.parse(html.slice(from, end));
  for (const key of drop) delete models[key];
  return models;
}

async function main() {
  const bundled = await esbuild.build({
    absWorkingDir: __dirname,
    entryPoints: ['game.js'],
    bundle: true,
    format: 'iife',
    platform: 'browser',
    target: 'es2020',
    write: false,
    legalComments: 'none',
    alias: {three: local('vendor/three.module.min.js')},
    plugins: [{
      name: 'strip-query',
      setup(build) {
        build.onResolve({filter: /\?/}, args => build.resolve(args.path.split('?')[0], {
          resolveDir: args.resolveDir,
          kind: args.kind
        }));
      }
    }]
  });
  const code = bundled.outputFiles[0].text;
  const models = embeddedModels(read('offline.html'));
  let html = read('index.html');
  html = html.replace(
    /<link rel="stylesheet" href="\.\/presentation\.css[^"]*">/,
    '<style>\n' + read('presentation.css') + '\n</style>'
  );
  html = html.replace(/\n\s*<script type="importmap">.*?<\/script>/, '');
  html = html.replace(
    /<script type="module" src="\.\/game\.js[^"]*"><\/script>/,
    '<script>\nwindow.__embeddedModels=' + JSON.stringify(models) + ';\n' + code + '\n</script>'
  );
  if (!html.includes('window.__embeddedModels=') || !html.includes('chibi')) {
    throw Error('离线页未写入模型或 Q 版角色代码');
  }
  writeFileSync(local('offline.html'), html);
  console.log('offline.html', Math.round(html.length / 1024) + 'kb', 'models', Object.keys(models).length);
}

main().catch(error => {
  console.error(error);
  process.exit(1);
});

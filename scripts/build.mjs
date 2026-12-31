// Keep ordered, shared-scope game scripts separate in source, and ship one cacheable bundle.
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { Script } from 'node:vm';
import { fileURLToPath } from 'node:url';
import { bundleEffects } from './effects.mjs';

process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const read = (name) => readFileSync('src/' + name, 'utf8').replace(/\r\n/g, '\n');
const hash = (data) => createHash('sha256').update(data).digest('hex').slice(0, 12);
const scripts = [
  'traffic',
  'landmark-fx',
  'fountain',
  'bridge',
  'landmarks',
  'city',
  'campus-grounds',
  'campus-paths',
  'terrain',
  'campus-architecture',
  'buildings',
  'impact-light',
  'campus-camera',
  'scene',
  'targeting',
  'fusion',
  'tour',
  'tour-records',
  'fusion-play',
  'records',
  'play',
  'save',
  'input',
  'challenge',
  'tour-play',
  'hud',
  'views',
  'fusion-hud',
  'tour-map',
  'tour-hud',
  'campus-ui',
];
const pack = JSON.parse(read('pack.json'));
const js = [
  'const PACK = ' + JSON.stringify(pack) + ';',
  bundleEffects(read),
  ...scripts.map((name) => read(name + '.js')),
  'main();',
].join('\n;\n');
new Script(js);
const style = ['style', 'interface', 'challenge', 'fusion', 'tour', 'campus'].map((name) => read(name + '.css')).join('\n');
const app = 'app.' + hash(js) + '.js',
  css = 'style.' + hash(style) + '.css';
const html = read('index.html').replace('{{APP}}', app).replace('{{STYLE}}', css);
const shell = [
  'index.html',
  'manifest.json',
  'icon.svg',
  'assets/' + css,
  'assets/' + app,
  'assets/three.bc138621.min.js',
  'assets/title.91517944.woff2',
  'assets/Pretendard.f3819283.woff2',
];
const data = [pack.dem, pack.cover, pack.city, pack.fills, pack.infill].map((p) => p.slice(2));
const sw = read('sw.js');
const version = hash(html + sw + readFileSync('manifest.json') + readFileSync('icon.svg'));
mkdirSync('dist/assets', { recursive: true });
for (const file of readdirSync('dist/assets')) {
  if (/^(app|style)\.[0-9a-f]{12}\.(js|css)$/.test(file)) unlinkSync('dist/assets/' + file);
}
for (const file of [...shell.slice(1, 3), ...shell.slice(5), ...data, 'og.jpg']) {
  copyFileSync(file, 'dist/' + file);
}
writeFileSync('dist/assets/' + app, js);
writeFileSync('dist/assets/' + css, style);
writeFileSync('dist/index.html', html);
writeFileSync(
  'dist/sw.js',
  'const CACHE="changwon-smash-' + version + '", PRECACHE=' + JSON.stringify(shell) + ';\n' + sw,
);
console.log('Built dist/', app, css);

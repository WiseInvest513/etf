import fs from 'node:fs';
import { imageSize } from 'image-size';
import { audit, files } from './image-audit.mjs';

const output = process.argv.includes('--dist');
const root = output ? 'dist' : 'public';
const legacy = JSON.parse(fs.readFileSync(new URL('image-legacy.json', import.meta.url)));
// Compare hashed Vite output against the original legacy bytes, never against the filename alone.
if (output) {
  for (const [source, hash] of Object.entries(legacy.formats)) {
    if (source.startsWith('public/')) legacy.formats['dist/' + source.slice(7)] = hash;
  }
}
const rootFiles = new Set(['@Wise 投资有术 (2).png', 'WX.jpg', 'donate.jpg', 'favicon.ico', 'favicon.svg', '电报图片.png', '草料图片.png']);

function limit(file) {
  if (file.startsWith('stocks-preview/assets/')) return 64;
  if (file.startsWith('src/')) return 128;
  if (!file.startsWith(root + '/')) return 0;
  const url = file.slice(root.length + 1);
  if (output && url.startsWith('assets/')) return 128;
  if (/^(brands|crypto|ipo-logos|wiseticks\/(?:brands?|social))\//.test(url)) return 64;
  if (url.startsWith('hold/avatars/')) return 96;
  if (url.startsWith('wiseticks/learning/')) return url.endsWith('-objects.webp') ? 256 : 128;
  if (url.startsWith('wiseticks/community/') && url.endsWith('-preview.webp')) return 24;
  if (rootFiles.has(url) || /^(learn\/etf|onchain|wiseticks\/community)\//.test(url)) return 256;
  return 0;
}

const gate = audit({
  roots: output ? ['dist'] : ['public', 'src', 'stocks-preview', 'api'],
  maxMiB: 6, limit, legacy, output,
  imageSize(data, file) {
    // SVG symbol sheets have viewBoxes on their individual symbols, not on the outer svg.
    if (/(?:^|\/)ipo-art(?:-[\w-]+)?\.svg$/.test(file)) {
      const svg = data.toString();
      const view = svg.match(/<symbol\b[^>]*viewBox="([^"]+)"/);
      if (view && /^\s*<svg\b/.test(svg) && svg.trimEnd().endsWith('</svg>')) {
        const [, , width, height] = view[1].split(/\s+/).map(Number);
        return { type: 'svg', width, height };
      }
    }
    return imageSize(data);
  },
});
if (output) {
  // Vite copies public byte-for-byte. Verify the release artifact, not just inputs.
  for (const file of files('public')) {
    if (!/\.(?:png|jpe?g|svg|gif|webp|ico|avif)$/i.test(file)) continue;
    const built = 'dist/' + file.slice(7);
    if (!fs.existsSync(built) || !fs.readFileSync(file).equals(fs.readFileSync(built)))
      gate.fail(built + ' 发布图片缺失或与 public 不一致，请重新构建');
  }
} else {
  gate.scanCode(['src', 'index.html', 'public/wise-popup.js', 'public/ipo-data', 'stocks-preview']);
  for (const source of ['data/hold/people.json', 'data/hold/fund-profiles.json']) {
    for (const profile of Object.values(JSON.parse(fs.readFileSync(source, 'utf8'))))
      if (profile.avatar) gate.reference('/hold' + profile.avatar, source);
  }
  const carousel = 'src/platform/HomeLearningCarousel.jsx';
  for (const [, name] of fs.readFileSync(carousel, 'utf8').matchAll(/\bcover:\s*['"]([^'"]+)['"]/g))
    gate.reference('/wiseticks/learning/' + name, carousel);
  const { brands } = await import('../src/tools/purchase-path-data.js');
  const { channelLogo } = await import('../src/platform/channel-logo.js');
  const identitySource = 'src/crypto/ChannelIdentity.jsx';
  for (const [, id] of fs.readFileSync(identitySource, 'utf8').matchAll(/\[\s*['"]([a-z]+)['"]\s*,\s*['"]/g))
    gate.reference('/crypto/channels/' + id + '.webp', identitySource);
  for (const id of Object.keys(brands)) gate.reference(channelLogo(id), '渠道 ' + id);
  const ignore = new Set(fs.readFileSync('.vercelignore', 'utf8').split(/\r?\n/).map(line => line.trim()));
  for (const rule of ['assets/source-images/', 'assets/fed-july-2026-illustrations/', 'skills/wiseticks-ui/references/']) {
    if (!ignore.has(rule)) gate.fail('.vercelignore 缺少 ' + rule);
  }
  const config = JSON.parse(fs.readFileSync('vercel.json'));
  const excludes = new Set(config.functions?.['api/index.py']?.excludeFiles?.replace(/[{}]/g, '').split(','));
  for (const dir of ['public', 'dist', 'src', 'skills', 'assets', 'prototypes', 'stocks-preview/assets']) {
    if (!excludes.has(dir + '/**')) gate.fail('vercel.json 的 api/index.py 缺少排除目录 ' + dir + '/**');
  }
}
gate.finish();

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import process from 'node:process';
import { test } from 'node:test';

const repo = file => fileURLToPath(new URL('../../' + file, import.meta.url));
function fixture(t) {
  const cwd = fs.mkdtempSync(path.join(os.tmpdir(), 'ticks-image-'));
  t.after(() => fs.rmSync(cwd, { recursive: true, force: true }));
  function put(file, bytes) {
    const dest = path.join(cwd, file);
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, bytes);
  }
  function run(...args) {
    return spawnSync(process.execPath, [repo('scripts/check-images.mjs'), ...args], { cwd, encoding: 'utf8' });
  }
  return { cwd, put, run };
}

test('a generated IPO poster cannot slip into dist after prebuild', t => {
  const { put, run } = fixture(t);
  const icon = fs.readFileSync(repo('public/brands/binance.svg'));
  put('dist/brands/binance.svg', icon);
  const valid = run('--dist');
  assert.equal(valid.status, 0, valid.stderr);
  put('public/brands/unpublished.svg', icon);
  put('dist/ipo-social/us/example.jpg', icon);
  put('dist/prototypes/tools/example.webp', icon);
  put('dist/ipo-logos/over.png', new Uint8Array(64 * 1024 + 1));
  const result = run('--dist');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /unpublished.svg/);
  assert.match(result.stderr, /ipo-social/);
  assert.match(result.stderr, /prototypes/);
  assert.match(result.stderr, /超过 64 KiB/);
});

test('many individually small web images also have an aggregate budget', t => {
  const { put, run } = fixture(t);
  for (let i = 0; i < 32; i++) {
    put('dist/onchain/' + i + '.svg', '<svg width="10" height="10"><!--' + i + 'x'.repeat(200000) + '--></svg>');
  }
  const result = run('--dist');
  assert.equal(result.status, 1);
  assert.match(result.stderr, /图片合计 .* 超过 6 MiB/);
  assert.doesNotMatch(result.stderr, /无法识别|超过 .* KiB/);
});

test('a missing avatar, duplicate image, fake PNG or missing API exclusion stops prebuild', t => {
  const { cwd, put, run } = fixture(t);
  for (const file of ['.vercelignore', 'vercel.json', 'src/platform/HomeLearningCarousel.jsx', 'src/crypto/ChannelIdentity.jsx',
    'data/hold/people.json', 'data/hold/fund-profiles.json']) put(file, fs.readFileSync(repo(file)));
  for (const dir of ['hold/avatars', 'brands', 'crypto', 'wiseticks/learning', 'wiseticks/brand']) {
    fs.cpSync(repo('public/' + dir), path.join(cwd, 'public', dir), { recursive: true });
  }
  const valid = run();
  assert.equal(valid.status, 0, valid.stderr);
  put('data/hold/people.json', '[{"avatar":"/avatars/missing.jpg"}]');
  put('public/brands/duplicate.svg', fs.readFileSync(repo('public/brands/binance.svg')));
  put('public/brands/error.png', '<html>404</html>');
  put('vercel.json', '{}');
  const result = run();
  assert.equal(result.status, 1);
  for (const reason of ['missing.jpg', '内容重复', '无法识别图片', 'api/index.py 缺少排除目录 public/**']) {
    assert.ok(result.stderr.includes(reason), result.stderr);
  }
});

import assert from 'node:assert/strict';
import {statSync} from 'node:fs';
import {test} from 'node:test';
import {brands} from '../tools/purchase-path-data.js';
import {channelLogo} from './channel-logo.js';
import {FOOTER_NAV_GROUPS} from './platform-model.js';

function imageBytes(path) {
  assert.doesNotMatch(path, /(?:prototypes|source-images)\//);
  const bytes = statSync(new URL('../../public' + path, import.meta.url)).size;
  assert.ok(bytes > 0, path);
  return bytes;
}

test('every purchase channel has a public logo outside the design archive', () => {
  for (const id of Object.keys(brands)) imageBytes(channelLogo(id));
});

test('footer loads a lightweight preview and keeps the original for zoom', () => {
  const {wechat} = FOOTER_NAV_GROUPS.find(group => group.wechat);
  assert.ok(imageBytes(wechat.preview) < imageBytes(wechat.image));
});

test('learning and purchase icon sheets stay under 256 KiB each', () => {
  for (const name of ['learning', 'purchase']) {
    assert.ok(imageBytes('/wiseticks/learning/' + name + '-objects.webp') < 256 * 1024);
  }
});

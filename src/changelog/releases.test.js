import test from 'node:test';
import assert from 'node:assert/strict';
import releases from './releases.json' with {type:'json'};
import { FOOTER_NAV_GROUPS, PLATFORM_PAGE_META, activeSection } from '../platform/platform-model.js';
import { platformFallback } from '../seo/platform-prerender.js';
import { buildSitemapXml } from '../../scripts/generate_sitemap.mjs';

test('release dates are unique, newest first, with dated tool links in static HTML',()=>{
  const page=PLATFORM_PAGE_META.find(p=>p.path==='/changelog');
  const html=platformFallback({page,navHtml:''});
  const dates=releases.map(r=>r.date);
  assert.deepEqual(dates,[...new Set(dates)].sort().reverse());
  for(const {date,title,items} of releases){
    assert.equal(new Date(date).toISOString().slice(0,10),date);
    assert.ok(title && items.length && html.includes('id="'+date+'"'));
    assert.equal(new Set(items.map(item=>item[0])).size,items.length);
    for(const [label,href,text] of items) {
      assert.match(href,/^\/(?!\/)[A-Za-z0-9/_?&=.-]*$/);
      assert.ok(label && text && html.includes(text));
    }
  }
  assert.equal(activeSection('/changelog'),'更新日志');
  assert.equal(FOOTER_NAV_GROUPS.flatMap(group=>group.links).filter(item=>item.href===page.path).length,1);
  const {xml:sitemap}=buildSitemapXml({catalog:{products:[]}});
  assert.ok(sitemap.includes('/changelog</loc>'));
  assert.ok(sitemap.includes('<lastmod>'+dates[0]+'</lastmod>'));
});

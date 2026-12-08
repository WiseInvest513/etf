# WiseTicks — W + market point

User-approved concept C (Orbit), 2026-12-09, shared with Wise Invest. This supersedes concept A. Master geometry: `MyBlog/assets/brand/wise-orbit-c.json`; sync using `node scripts/sync-wise-brand.mjs --etf-dir ../ewxtf` from MyBlog. Compatibility exports use identical geometry. The approved presentation is retained in `MyBlog/assets/brand/wise-orbit-c-approved.png`.

- `wiseticks-mark.svg`: blue W and point; alternate artwork only.
- `wiseticks-icon.svg`: white symbol on blue; canonical icon for all site brand links, header, footer, login, channels and browser tab.
- `wiseticks-wordmark.svg`: updated lettering requested on 2026-12-09. Camel-case `WiseTicks`, navy Wise / blue Ticks, forward-leaning geometry, blue diamond dots and a rising cut on the T terminal. Header, footer and login share `src/platform/WiseWordmark.jsx`. This replaces the previous uppercase system-font lettering; the square icon now uses the shared Orbit C geometry.
- `wiseticks-mark-mono.svg`, `wiseticks-mark-inverse.svg`: monochrome and dark-background variants.
- `favicon-32.png`, `apple-touch-icon.png`: raster exports of the approved icon for browser / home-screen compatibility.
- `wise-invest-signature.png` is the original `@Wise Invest` signature artwork from `MyBlog/public/images/brand/wise-invest-signature.png`, used on the earnings poster masthead.
- Root `favicon.svg`, `favicon.ico` and `learn/etf/wise-etf-mark.svg` are compatibility copies, not separate designs.

Colors: navy #17243E; blue #4164ED. Keep the W geometry and detached point together. Wordmark widths: desktop header 144px, mobile header 138px, footer 160px, with intrinsic proportions. Navigation heights remain unchanged.

The lettering is outlined from the locally bundled Space Grotesk at weight 650 (Copyright 2020 The Space Grotesk Project Authors, SIL Open Font License 1.1), with optical spacing, 0.13 horizontal shear, custom i dots and T terminal. Source: `public/crypto/fonts/SpaceGrotesk-VF.woff2`; license: `public/crypto/fonts/spacegrotesk-OFL.txt`. The SVG contains paths only and needs no webfont request. The local before/after proportion board is at `/prototypes/wiseticks-wordmark/index.html`; it is a design reference, not a separate production brand.

/**
 * Renders public/og/har-og.png (1200×630) from inline HTML with Playwright.
 * Run manually when the design changes: npx tsx scripts/render-og.ts (uses installed Chrome locally).
 */
import { chromium } from '@playwright/test';

const html = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;width:1200px;height:630px;background:#080F1C;color:#F1F5F9;font-family:'Apple SD Gothic Neo','Noto Sans KR',system-ui,sans-serif;overflow:hidden;position:relative}
.g{position:absolute;inset:0;background:radial-gradient(700px 400px at 85% 15%,rgba(96,165,250,.14),transparent 60%),radial-gradient(600px 400px at 0% 100%,rgba(251,191,36,.10),transparent 60%)}
.wrap{position:absolute;left:80px;top:78px;right:80px}
.k{font:600 18px ui-monospace,Menlo,monospace;letter-spacing:.16em;color:#8A9BB2;text-transform:uppercase}
h1{font-size:86px;line-height:1;margin:26px 0 22px;letter-spacing:-.04em;font-weight:800}
h1 span{color:#8A9BB2;font-weight:300}
p{font-size:30px;margin:0;color:#A7B6C9}
.r{position:absolute;left:80px;bottom:70px;right:80px;display:flex;justify-content:space-between;align-items:flex-end}
.t{font-size:26px;font-weight:700}.t small{display:block;font-weight:500;color:#A7B6C9;font-size:20px;margin-top:8px}
.b{font:600 15px ui-monospace,Menlo,monospace;letter-spacing:.1em;border:1px solid #24344F;border-radius:999px;padding:8px 14px;color:#34D399;margin-left:10px}
.b.w{color:#FB7185}
svg{position:absolute;right:70px;top:60px}
</style></head><body><div class="g"></div>
<svg width="260" height="260" viewBox="0 0 520 520"><circle cx="260" cy="260" r="168" fill="none" stroke="#24344F" stroke-width="3"/>
<circle cx="260" cy="92" r="26" fill="#080F1C" stroke="#FBBF24" stroke-width="4"/><circle cx="260" cy="92" r="9" fill="#FBBF24"/>
<circle cx="428" cy="260" r="26" fill="#080F1C" stroke="#60A5FA" stroke-width="4"/><circle cx="428" cy="260" r="9" fill="#60A5FA"/>
<circle cx="260" cy="428" r="26" fill="#080F1C" stroke="#34D399" stroke-width="4"/><circle cx="260" cy="428" r="9" fill="#34D399"/>
<circle cx="92" cy="260" r="26" fill="#080F1C" stroke="#F8FAFC" stroke-width="4"/><circle cx="92" cy="260" r="9" fill="#F8FAFC"/></svg>
<div class="wrap"><div class="k">An open archive of thought, action and outcomes</div>
<h1>HUMAN <span>×</span> AI <span>×</span><br>REALITY</h1><p>생각만으로 끝내지 않는다. 실행하고, 관측하고, 공유한다.</p></div>
<div class="r"><div class="t">Research 01 · The Learning Paradox of Better Machines<small>기술의 발전이 물리 학습을 어렵게 만드는 역설</small></div>
<div><span class="b">INTERACTIVE DEMO</span><span class="b w">SYNTHETIC DATA</span></div></div></body></html>`;

const browser = await chromium.launch(process.env['CI'] ? {} : { channel: 'chrome' });
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 });
await page.setContent(html);
await page.screenshot({ path: 'public/og/har-og.png' });
await browser.close();
console.log('wrote public/og/har-og.png');

// Weekly job: pulls the Whole Foods South Windsor sales flyer and current shelf prices
// into data/deals.json and data/prices.json. Runs in GitHub Actions (Node 20+, no dependencies).
import fs from 'node:fs';

const STORE = process.env.WFM_STORE_ID || '10794'; // Whole Foods Market South Windsor, CT
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';
const HTML_HEADERS = { 'User-Agent': UA, Accept: 'text/html,application/xhtml+xml', 'Accept-Language': 'en-US,en;q=0.9' };
const root = new URL('..', import.meta.url);
const file = (p) => new URL(p, root);

async function flyer() {
  const r = await fetch(`https://www.wholefoodsmarket.com/sales-flyer?store-id=${STORE}`, { headers: HTML_HEADERS });
  if (!r.ok) throw new Error(`flyer page returned ${r.status}`);
  const html = await r.text();
  const m = html.match(/<script id="__NEXT_DATA__" type="application\/json"[^>]*>([\s\S]*?)<\/script>/);
  if (!m) throw new Error('flyer page had no embedded data');
  const pp = JSON.parse(m[1]).props.pageProps;
  const items = (pp.promotions || []).map((p) => ({
    n: p.productName, b: p.originBrandName || '', r: p.regularPrice || '', s: p.salePrice || '', p: p.primePrice || '',
    a: p.asinsList || [], f: (p.startDate || '').slice(0, 10), t: (p.endDate || '').slice(0, 10),
    img: (p.productImage || '').replace('https://m.media-amazon.com/images/I/', ''),
  }));
  if (items.length < 5) throw new Error(`only ${items.length} promotions found`);
  return { v: 1, source: 'wfm', storeId: String(pp.storeId || STORE), storeName: pp.storeName || 'South Windsor', fetched: new Date().toISOString(), items };
}

// Product prices depend on the shopper's location, which Whole Foods keeps in the browsing
// session. A fresh session gets some default store, so first set the session to pickup at
// South Windsor, the same way the website does, then ask for prices.
async function storeSession() {
  const jar = new Map();
  const absorb = (r) => {
    for (const c of r.headers.getSetCookie?.() || []) {
      const kv = c.split(';')[0], i = kv.indexOf('=');
      if (i > 0) jar.set(kv.slice(0, i).trim(), kv.slice(i + 1).trim());
    }
  };
  const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  jar.set('wfm_store_d8', Buffer.from(JSON.stringify({ id: STORE })).toString('base64'));
  absorb(await fetch(`https://www.wholefoodsmarket.com/sales-flyer?store-id=${STORE}`, { headers: { ...HTML_HEADERS, Cookie: cookie() } }));
  const c = await fetch('https://www.wholefoodsmarket.com/api/csrf', { headers: { 'User-Agent': UA, Accept: 'application/json', Cookie: cookie() } });
  absorb(c);
  const token = c.ok ? (await c.json()).token : null;
  if (!token) throw new Error(`could not start a session (csrf ${c.status})`);
  const s = await fetch('https://www.wholefoodsmarket.com/api/wwos/synccustomerlocation', {
    method: 'POST',
    headers: { 'User-Agent': UA, Accept: 'application/json', 'Content-Type': 'application/json', 'x-amzn-csrf': token, Cookie: cookie() },
    body: JSON.stringify({ isPickup: true, programType: 'GROCERY', storeId: STORE }),
  });
  absorb(s);
  const body = await s.text();
  if (!s.ok) throw new Error(`store sync returned ${s.status}: ${body.slice(0, 200)}`);
  let info = {};
  try { info = JSON.parse(body); } catch { /* not JSON */ }
  const pref = info.cateringStoreContext?.storePreference;
  if (String(pref?.buid) !== String(STORE)) throw new Error(`store sync landed on ${pref?.storeName || 'an unknown store'}, not ${STORE}`);
  console.log(`store set to ${pref.storeName} (${pref.buid}) for pickup`);
  return cookie;
}

// Convert an API offer into the price the catalog item is sold at.
// sold 'lb' = price per pound; sold 'pack' = price for one catalog pack.
function packPrice(p, item) {
  const pr = p.offerDetails?.price;
  if (!pr || pr.priceAmount == null) return null;
  let price = pr.priceAmount, basis = pr.basisPriceAmount || null, save = pr.primeBenefit?.savingsAmount || 0;
  const vu = p.variableUnitOfMeasure;
  const byPound = vu?.pricingUom?.unit === 'POUNDS';
  let ratio = 1;
  if (byPound && item?.sold !== 'lb') {
    if (vu?.sellingUom?.unit === 'UNITS' && vu.selectorItemList?.[0]) {
      ratio = vu.selectorItemList[0].selectorPrice.priceAmount / price; // one piece
    } else if (item?.pack?.g) {
      ratio = item.pack.g / 453.592; // a weighed pack, e.g. a quarter-pound piece of ginger
    }
  }
  const r2 = (x) => +(x * ratio).toFixed(2);
  return [r2(price), basis ? r2(basis) : null, r2(save)];
}

async function prices(items) {
  const byAsin = new Map(items.filter((i) => i.wfm?.asin).map((i) => [i.wfm.asin, i]));
  const asins = [...byAsin.keys()];
  const cookie = await storeSession();
  const out = {};
  for (let i = 0; i < asins.length; i += 20) {
    const batch = asins.slice(i, i + 20);
    const url = `https://www.wholefoodsmarket.com/api/wwos/products?asins=${batch.join('%2C')}&programType=GROCERY&offerListingDiscriminator=A11J`;
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', 'Accept-Language': 'en-US,en;q=0.9', Cookie: cookie() } });
    if (!r.ok) throw new Error(`price check returned ${r.status}`);
    for (const p of await r.json()) {
      const v = packPrice(p, byAsin.get(p.asin));
      if (v) out[p.asin] = v;
    }
    await new Promise((res) => setTimeout(res, 400));
  }
  return { out, total: asins.length };
}

let failed = false;
try {
  const d = await flyer();
  fs.writeFileSync(file('data/deals.json'), JSON.stringify(d));
  console.log(`deals: ${d.items.length} promotions for ${d.storeName}`);
} catch (e) { failed = true; console.error(`deals: ${e.message}`); }

try {
  const cat = JSON.parse(fs.readFileSync(file('data/catalog.json'), 'utf8'));
  const { out: p, total } = await prices(cat.items);
  const n = Object.keys(p).length;
  if (n < total * 0.5) throw new Error(`only ${n} of ${total} prices returned`);
  fs.writeFileSync(file('data/prices.json'), JSON.stringify({ v: 2, store: STORE, fetched: new Date().toISOString(), p }));
  console.log(`prices: ${n} of ${total} products`);
  const missing = cat.items.filter((i) => i.wfm?.asin && !p[i.wfm.asin]).map((i) => i.key);
  if (missing.length) console.log(`no price this week: ${missing.join(', ')}`);
} catch (e) { failed = true; console.error(`prices: ${e.message}`); }

process.exit(failed ? 1 : 0);

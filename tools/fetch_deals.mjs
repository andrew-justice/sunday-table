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

async function prices(asins) {
  const cookie = 'wfm_store_d8=' + Buffer.from(JSON.stringify({ id: STORE, name: 'South Windsor', tlc: 'SWR', path: 'southwindsor', state: 'CT' })).toString('base64');
  const out = {};
  for (let i = 0; i < asins.length; i += 20) {
    const batch = asins.slice(i, i + 20);
    const url = `https://www.wholefoodsmarket.com/api/wwos/products?asins=${batch.join('%2C')}&programType=GROCERY&offerListingDiscriminator=A11J`;
    const r = await fetch(url, { headers: { 'User-Agent': UA, Accept: 'application/json', 'Accept-Language': 'en-US,en;q=0.9', Cookie: cookie } });
    if (!r.ok) throw new Error(`price check returned ${r.status}`);
    for (const p of await r.json()) {
      const pr = p.offerDetails?.price;
      if (!pr || pr.priceAmount == null) continue;
      let price = pr.priceAmount, basis = pr.basisPriceAmount || null, save = pr.primeBenefit?.savingsAmount || 0;
      const vu = p.variableUnitOfMeasure;
      // produce priced by the pound but sold each: use the price for one
      if (vu?.pricingUom?.unit === 'POUNDS' && vu?.sellingUom?.unit === 'UNITS' && vu.selectorItemList?.[0]) {
        const each = vu.selectorItemList[0].selectorPrice.priceAmount;
        const ratio = each / price;
        price = each;
        if (basis) basis = +(basis * ratio).toFixed(2);
        save = +(save * ratio).toFixed(2);
      }
      out[p.asin] = [price, basis, save];
    }
    await new Promise((res) => setTimeout(res, 400));
  }
  return out;
}

let failed = false;
try {
  const d = await flyer();
  fs.writeFileSync(file('data/deals.json'), JSON.stringify(d));
  console.log(`deals: ${d.items.length} promotions for ${d.storeName}`);
} catch (e) { failed = true; console.error(`deals: ${e.message}`); }

try {
  const cat = JSON.parse(fs.readFileSync(file('data/catalog.json'), 'utf8'));
  const asins = [...new Set(cat.items.map((i) => i.wfm?.asin).filter(Boolean))];
  const p = await prices(asins);
  const n = Object.keys(p).length;
  if (n < asins.length * 0.5) throw new Error(`only ${n} of ${asins.length} prices returned`);
  fs.writeFileSync(file('data/prices.json'), JSON.stringify({ v: 1, store: STORE, fetched: new Date().toISOString(), p }));
  console.log(`prices: ${n} of ${asins.length} products`);
} catch (e) { failed = true; console.error(`prices: ${e.message}`); }

process.exit(failed ? 1 : 0);

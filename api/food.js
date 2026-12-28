// Looks up packaged products in Open Food Facts (open, community-maintained). GET /api/food?q=<name or barcode>
const FIELDS = 'code,product_name,product_name_he,brands,nutriments,serving_quantity';
const UA = { 'User-Agent': 'PlateMate-DEKEL/1.0 (family nutrition planner)' };
const num = (v) => { const n = Number(v); return v === undefined || v === null || v === '' || !Number.isFinite(n) || n < 0 ? null : Math.round(n * 100) / 100; };

function toFood(p) {
  const n = p.nutriments || {};
  const kj = num(n.energy_100g);
  const kcal = num(n['energy-kcal_100g']) ?? (kj === null ? null : Math.round(kj / 4.184));
  const name = p.product_name_he || p.product_name;
  if (!name || kcal === null) return null;
  return {
    name: String(name), brand: String(Array.isArray(p.brands) ? p.brands[0] || '' : (p.brands || '').split(',')[0]).replace(/^[a-z]{2}:/, '').trim(),
    kcal, protein: num(n.proteins_100g), carbs: num(n.carbohydrates_100g), fat: num(n.fat_100g), fiber: num(n.fiber_100g),
    unitGrams: num(p.serving_quantity) || null, unitName: 'יחידה',
    source: 'Open Food Facts', code: String(p.code || ''),
  };
}
async function getJson(url) {
  const r = await fetch(url, { headers: UA, signal: AbortSignal.timeout(7000) });
  if (r.status === 404) return {};
  if (!r.ok) throw new Error('HTTP ' + r.status);
  return r.json();
}

export default async function handler(req, res) {
  const q = String(req.query.q || '').trim().slice(0, 80);
  if (q.length < 2) return res.status(400).json({ error: 'חיפוש קצר מדי' });
  try {
    let list;
    if (/^\d{8,14}$/.test(q)) {
      const d = await getJson(`https://world.openfoodfacts.org/api/v2/product/${q}.json?fields=${FIELDS}`);
      list = d.product ? [d.product] : [];
    } else {
      const e = encodeURIComponent(q);
      try {
        const d = await getJson(`https://search.openfoodfacts.org/search?q=${e}&langs=he,en&page_size=20&fields=${FIELDS}`);
        list = d.hits || [];
      } catch {
        const d = await getJson(`https://world.openfoodfacts.org/cgi/search.pl?search_terms=${e}&search_simple=1&action=process&json=1&page_size=20&fields=${FIELDS}`);
        list = d.products || [];
      }
    }
    res.setHeader('Cache-Control', 's-maxage=86400, stale-while-revalidate=604800');
    return res.status(200).json({ foods: list.map(toFood).filter(Boolean).slice(0, 15) });
  } catch {
    return res.status(502).json({ error: 'מאגר המוצרים לא זמין כרגע' });
  }
}

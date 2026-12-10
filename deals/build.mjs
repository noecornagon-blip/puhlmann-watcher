// Collecte les annonces de toutes les sources et écrit deals/data.json (lu par deals/index.html).
// Usage : node deals/build.mjs [--quick]   (--quick : 1 page par recherche, pour tester)
import { readFile, writeFile } from 'node:fs/promises';
import { SOURCES, CATEGORIES, categorize, sleep } from './sources.mjs';

const here = (f) => new URL(f, import.meta.url);
const read = async (f, fb) => { try { return JSON.parse(await readFile(here(f), 'utf8')); } catch { return fb; } };
const QUICK = process.argv.includes('--quick');
const now = new Date().toISOString();

// ---------- taux de change (BCE), avec repli ----------
async function fxRates(prev) {
  try {
    const r = await fetch('https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml', { signal: AbortSignal.timeout(20000) });
    const x = await r.text();
    const rates = { EUR: 1 };
    for (const m of x.matchAll(/currency='([A-Z]{3})' rate='([\d.]+)'/g)) rates[m[1]] = +m[2];
    rates.BGN ||= 1.95583;
    if (rates.PLN) return { date: x.match(/time='([\d-]+)'/)?.[1], perEUR: rates };
  } catch (e) { console.warn('BCE indisponible :', e.message); }
  return prev?.fx || { date: null, perEUR: { EUR: 1, PLN: 4.25, RON: 5.05, BGN: 1.95583, CHF: 0.94 } };
}

// ---------- géocodage des codes postaux allemands (Nominatim, avec cache) ----------
async function geocode(items) {
  const cache = await read('geocache.json', {});
  let calls = 0;
  for (const it of items) {
    if (it.lat || !it.postcode) continue;
    const key = `${it.country}:${it.postcode}`;
    if (!(key in cache) && calls < 120) {
      calls++;
      try {
        const r = await fetch(`https://nominatim.openstreetmap.org/search?postalcode=${it.postcode}&countrycodes=${it.country}&format=json&limit=1`, {
          headers: { 'user-agent': 'equipment-deals-map/1.0 (static page generator)' }, signal: AbortSignal.timeout(20000),
        });
        const j = await r.json();
        cache[key] = j[0] ? [+(+j[0].lat).toFixed(4), +(+j[0].lon).toFixed(4)] : null;
      } catch { /* on réessaiera à la prochaine exécution */ }
      await sleep(1100); // politique d'usage de Nominatim : 1 requête / seconde
    }
    if (cache[key]) [it.lat, it.lon] = cache[key];
  }
  await writeFile(here('geocache.json'), JSON.stringify(cache));
  if (calls) console.log(`géocodage : ${calls} code(s) postal(aux) interrogé(s)`);
}

const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

async function main() {
  const prev = await read('data.json', null);
  const fx = await fxRates(prev);
  const prevItems = new Map((prev?.items || []).map((i) => [i.key, i]));
  const prevBySource = {};
  for (const it of prev?.items || []) (prevBySource[it.source] ||= []).push(it);

  const status = [];
  const collected = (await Promise.all(SOURCES.map(async (s) => {
    const t = Date.now(), got = [], errors = [];
    for (const c of CATEGORIES) {
      for (const term of c.terms[s.market] || []) {
        try { got.push(...await s.search(term, { pages: QUICK ? 1 : 2 })); } catch (e) { errors.push(`${term} : ${e.message}`); }
        await sleep(900);
      }
    }
    const ok = got.length > 0;
    const old = prevBySource[s.id] || [];
    status.push({ id: s.id, name: s.name, country: s.market, ok, count: 0, stale: !ok && old.length > 0, errors: errors.slice(0, 3) });
    console.log(`${ok ? '✔' : '✘'} ${s.name.padEnd(14)} ${String(got.length).padStart(4)} résultats bruts (${((Date.now() - t) / 1000).toFixed(0)}s)${errors.length ? ` — ${errors.length} erreur(s) : ${errors[0]}` : ''}`);
    return ok ? got : old; // source en panne : on garde les annonces précédentes
  }))).flat();

  // dédoublonnage + catégorisation
  const byKey = new Map();
  for (const it of collected) {
    const key = it.key || `${it.source}:${it.id}`;
    if (byKey.has(key)) continue;
    const cat = it.cat || categorize(it.title);
    if (!cat) continue;
    byKey.set(key, { ...it, key, cat });
  }
  const items = [...byKey.values()];

  // prix en euros
  for (const it of items) {
    const rate = fx.perEUR[it.currency] || (it.currency === 'EUR' ? 1 : null);
    it.priceEUR = it.priceNum && rate ? Math.round(it.priceNum / rate) : null;
    // les prix symboliques (1 €, 10 €…) sont en réalité des « prix sur demande »
    if (it.priceEUR > 150000) it.drop = true; // biens immobiliers, flottes entières…
    if (it.priceEUR != null && it.priceEUR < 30) { it.priceEUR = null; it.priceText ||= 'Prix sur demande'; }
    it.photos = (it.photos || []).slice(0, 8);
    it.desc = (it.desc || '').slice(0, 1200);
    it.firstSeen = prevItems.get(it.key)?.firstSeen || (prev ? now : (it.published || now));
  }

  for (let i = items.length - 1; i >= 0; i--) if (items[i].drop) items.splice(i, 1);
  await geocode(items);

  // indice « bonne affaire » : prix rapporté à la médiane de la catégorie (annonces d'occasion ou d'état inconnu)
  const cats = CATEGORIES.map((c) => {
    const list = items.filter((i) => i.cat === c.id);
    const med = median(list.filter((i) => i.priceEUR && i.cond !== 'new').map((i) => i.priceEUR));
    const BROKEN = /defekt|defect|kapot|uszkodz|avaria|para pe[çc]as|pour pi[èe]ces|bastler|ersatzteilspender|не работи|nu func/i;
    for (const it of list) {
      it.broken = BROKEN.test(`${it.title} ${it.desc}`.slice(0, 600)) || undefined;
      if (it.broken) { it.ratio = null; it.deal = null; continue; }
      it.ratio = it.priceEUR && med ? +(it.priceEUR / med).toFixed(3) : null;
      it.deal = it.ratio == null ? null : it.ratio < 0.2 ? 'check' : it.ratio <= 0.5 ? 'super' : it.ratio <= 0.75 ? 'good' : null;
    }
    return { id: c.id, label: c.label, icon: c.icon, count: list.length, median: med ? Math.round(med) : null };
  });

  for (const s of status) s.count = items.filter((i) => i.source === s.id).length;
  items.sort((a, b) => (b.firstSeen || '').localeCompare(a.firstSeen || ''));

  const data = { generated: now, fx, sources: status, categories: cats, items };
  await writeFile(here('data.json'), JSON.stringify(data));
  console.log(`→ ${items.length} annonces retenues (${cats.map((c) => `${c.icon} ${c.count}`).join('  ')}), ${items.filter((i) => i.lat).length} géolocalisées`);
}

main().catch((e) => { console.error(e); process.exit(1); });

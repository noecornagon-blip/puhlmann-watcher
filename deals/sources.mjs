// Sources européennes d'annonces de matériel pro : chambres de pousse, chambres froides, machines à laver.
// Chaque source renvoie des annonces normalisées :
// { source, sourceName, country, id, title, priceNum, currency, priceText, url, photos[], desc,
//   city, lat, lon, pro, seller, cond, published }

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export async function get(url, { json = false, retries = 2, headers = {} } = {}) {
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(url, {
        headers: { 'user-agent': UA, 'accept-language': 'fr,en;q=0.8,de;q=0.6', accept: json ? 'application/json' : 'text/html,*/*', ...headers },
        signal: AbortSignal.timeout(40000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status} ${url}`);
      return json ? await r.json() : await r.text();
    } catch (e) {
      if (i >= retries || /HTTP 4\d\d/.test(e.message)) throw e;
      await sleep(2000 * (i + 1));
    }
  }
}

const decode = (s = '') => s
  .replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
  .replace(/&#0?39;|&apos;/g, "'").replace(/&nbsp;/g, ' ')
  .replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16)))
  .replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(+n));
export const clean = (s = '') => decode(String(s).replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, ' '))
  .replace(/[ \t\r\f\v]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{2,}/g, '\n').trim();

// ------------------------------------------------------------------
// Catégories : mots-clés de recherche par marché + filtre de pertinence sur le titre
// ------------------------------------------------------------------
export const CATEGORIES = [
  {
    id: 'pousse', label: 'Chambres de pousse', icon: '🥖',
    terms: {
      de: ['gärschrank', 'gärunterbrecher', 'gärraum', 'gärvollautomat'],
      nl: ['rijskast', 'rijskast bakkerij', 'gistkast'],
      be: ['chambre de pousse', 'rijskast', 'armoire de fermentation'],
      pl: ['komora fermentacyjna', 'garownia'],
      pt: ['câmara de fermentação', 'estufa de fermentação'],
      ro: ['dospitor', 'camera de dospire'],
      bg: ['расстоечна камера'],
    },
    // le titre doit évoquer une étuve / armoire de fermentation
    match: /g(?:ä|ae)r(schrank|unterbrecher|raum|vollautomat|zelle|kammer|automat|kabinett)|rijs(kast|cel|kamer)|gistkast|pousse|fermenta(tion|teur|cyjn|ção|ção)|levage|garown|garownic|dospi|proof(er|ing)|retarder|расстоеч|расточ|estufa (de )?ferment|câmara de (fermenta|levedação)|camera de dospire/i,
  },
  {
    id: 'froid', label: 'Chambres froides', icon: '❄️',
    terms: {
      de: ['kühlzelle', 'tiefkühlzelle', 'kühlraum', 'kühlzelle gastro'],
      nl: ['koelcel', 'vriescel', 'koelcel compleet'],
      be: ['chambre froide', 'koelcel', 'vriescel'],
      pl: ['komora chłodnicza', 'komora mroźnicza'],
      pt: ['câmara frigorífica'],
      ro: ['camera frigorifica'],
      bg: ['хладилна камера'],
    },
    match: /k[üu]hl(zelle|raum|kammer|haus)|tiefk[üu]hl(zelle|raum)|gefrier(zelle|raum)|koel(cel|ruimte)|vries(cel|ruimte)|chambre[s]? (froide|n[ée]gative|positive|frigorifique)|komor[ay] (chłodnicz|mroźnicz|chlodnicz|mroznicz)|chłodni[ae]|câmara[s]? (frigorífica|de frio|frigorifica|de congela)|camer[aă] frigorific|хладилн[аи] камер|фризерн[аи] камер|cold ?room|walk[- ]in/i,
  },
  {
    id: 'laver', label: 'Machines à laver pro', icon: '🧺',
    terms: {
      de: ['industriewaschmaschine', 'gewerbewaschmaschine', 'waschschleudermaschine', 'miele professional waschmaschine'],
      nl: ['industriële wasmachine', 'professionele wasmachine', 'wasserij machine'],
      be: ['machine à laver industrielle', 'lave-linge professionnel', 'industriële wasmachine'],
      pl: ['pralnica przemysłowa', 'pralka przemysłowa', 'pralnicowirówka'],
      pt: ['máquina de lavar industrial', 'máquina lavar roupa industrial'],
      ro: ['masina de spalat industriala', 'masina de spalat profesionala'],
      bg: ['индустриална перална машина', 'професионална перална машина'],
    },
    match: /(industrie|gewerbe|profi|gastro|hotel|wäscherei)[- ]?wasch(maschine|automat)|waschschleuder|wasch(maschine|automat).{0,40}(gewerb|industr|profi|professional|\d{2,3} ?kg)|(miele|electrolux|primus|girbau|ipso|unimac|speed ?queen|danube|lavamac|kannegiesser|jensen|imesa|grandimpianti|schulthess|wascomat).{0,40}(wasch|was|lav|pral|spal|перал|washer|w\d)|(industri[eë]le|professionele|wasserij)[- ]?wasmachine|wasmachine.{0,40}(industri|professione|\d{2,3} ?kg)|(machine[s]? à laver|lave[- ]linge|laveuse).{0,30}(industriel|professionnel|pro\b|\d{2,3} ?kg)|pral(nic|k[aię]).{0,30}(przemysł|profesjon|przemysl)|pralnicowir|pralnica|m[áa]quina[s]? (de )?lavar.{0,30}(industrial|profissional)|ma[sș]in[aă] de sp[aă]lat.{0,30}(industrial|profesional)|(индустриална|професионална) перална|washer[- ]extractor|industrial wash/i,
  },
];
// à exclure : pièces détachées, recherches (« suche », « gezocht »…), véhicules frigorifiques, location
const EXCLUDE = /\b(suche|gesucht|kaufe|gezocht|zoek|cherche|recherche|szukam|kupię|kupie|procuro|caut|търся|wanted)\b|dichtung|türdichtung|ersatzteil|onderde(e)?l|pi[èe]ce[s]? d[ée]tach|joint de porte|części|uszczelk|pe[çc]as|piese|резервн|thermostat\b|kühlkoffer|kühlaufbau|kühlfahrzeug|lkw|transporter|sprinter|ducato|iveco|vrachtwagen|bestelwagen|aanhang|remorque|camion|fourgon|furgon|przyczep|samoch[oó]d|ciężar|cami[aã]o|reboque|furgoneta|autoutilitar|камион|ремарке|vermiet|verhuur|location\b|wynajem|aluguer|închiri|наем|reparat|reparac|naprawa|serwis|assistência|t[ée]cnico|frigorist|montaj|монтаж|ремонт|^\W*(хладилна врата|врата|drzwi|deur|porte|usa|ușa|uşa|porta)\b|dzwi|drzwi|samozamyk|pojemnik|fermenter|wiadro|potenset|maia|p[aâ]ine de casa|loiça|louça|vaisselle|geschirr|vaatwas|zmywark|съдомиял|antiek|accessoire|zubehör|akcesor|halle\b|lagerhalle|immobilie|wohnung|grundstück|büro|renault|master|ford|transit|mercedes|\bvw\b|fiat|opel|peugeot|citro[eë]n|\bman\b|daf\b|scania|volvo|izoterm|thermo ?king|carrier transicold|miniatur|spielzeug|speelgoed|jouet|zabawk/i;

// pièce détachée / sous-ensemble quand le titre commence par l'un de ces mots (« Aggregat für Kühlzelle »…)
const PART_FIRST = /^\W*(?:#?\d+\s+)?(aggregat|agregat|agregado|verdampfer|verdamper|verdampers|evaporat|parownik|condens|kondensator|compressor|kompressor|sprężark|compresor|компресор|агрегат|schakelkast|schaltkasten|schaltschrank|steuerung|regler|regelaar|controller|sterownik|panele?|paneel|panelen|sandwich|isolierpaneel|kühlzellenpaneel|t[üu]r|deur|porte|drzwi|porta|usa|ușa|врата|vitrine|vitrin|witryn|backofen|oven|four|piec|forno|cuptor|фурна|etagenofen|ladenbau|lüfter|ventilat|wentylat|motor|pomp|pumpe|trommel|drum|boben|programmator)/i;
export function categorize(title) {
  if (EXCLUDE.test(title) || PART_FIRST.test(title)) return null;
  for (const c of CATEGORIES) if (c.match.test(title)) return c.id;
  return null;
}

const NEW_RE = /\b(neu|neuwertig nie benutzt|nieuw|neuf|nowa|nowy|nowe|novo|nova|nou[aă]?|нов[аио]?)\b|\bOVP\b|\b(new|brand new)\b/i;
const inferCond = (t) => (NEW_RE.test(t) ? 'new' : null);

const MONTHS = { jan: 1, janv: 1, feb: 2, fév: 2, fev: 2, févr: 2, mrt: 3, mars: 3, mar: 3, apr: 4, avr: 4, mei: 5, mai: 5, jun: 6, juin: 6, jul: 7, juil: 7, aug: 8, août: 8, aout: 8, sep: 9, sept: 9, okt: 10, oct: 10, nov: 11, dec: 12, déc: 12 };
function parseShortDate(s = '') { // « 6 déc. 26 », « 30 nov 26 »
  const m = s.match(/(\d{1,2})\s+([a-zéû]+)\.?\s+(\d{2,4})/i);
  if (!m) return null;
  const mo = MONTHS[m[2].toLowerCase()] || MONTHS[m[2].toLowerCase().slice(0, 3)];
  if (!mo) return null;
  const y = m[3].length === 2 ? 2000 + +m[3] : +m[3];
  return new Date(Date.UTC(y, mo - 1, +m[1], 12)).toISOString();
}

// ------------------------------------------------------------------
// Kleinanzeigen (Allemagne) — HTML de la page de résultats
// ------------------------------------------------------------------
async function kleinanzeigen(term, { pages = 2 } = {}) {
  const slug = encodeURIComponent(term.replace(/\s+/g, '-'));
  const out = [];
  for (let p = 1; p <= pages; p++) {
    const url = `https://www.kleinanzeigen.de/${p > 1 ? `s-seite:${p}/` : 's-'}${slug}/k0`;
    const h = await get(url);
    const arts = h.split(/(?=<article [^>]*data-adid=)/).slice(1);
    for (const raw of arts) {
      const a = raw.slice(0, raw.indexOf('</article>') + 10 || raw.length);
      const id = a.match(/data-adid="(\d+)"/)?.[1];
      const href = a.match(/data-href="([^"]+)"/)?.[1];
      if (!id || !href) continue;
      let ld = {};
      try { ld = JSON.parse(a.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)?.[1] || '{}'); } catch {}
      const title = clean(a.match(/<h2[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/)?.[1] || a.match(/<h3[^>]*>\s*<a[^>]*>([\s\S]*?)<\/a>/)?.[1] || ld.title || '');
      const desc = clean(ld.description || a.match(/<p[^>]*>([\s\S]*?)<\/p>/)?.[1] || '');
      // texte visible sans balises pour retrouver prix / lieu / date
      const txt = a.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<svg[\s\S]*?<\/svg>/g, '');
      const spans = [...txt.matchAll(/<(?:span|p)[^>]*>([^<]{1,80})<\/(?:span|p)>/g)].map((m) => decode(m[1]).trim()).filter(Boolean);
      const loc = spans.find((s) => /^\d{5}\s/.test(s)) || '';
      const priceTxt = spans.find((s) => /€|^VB$|verschenken/i.test(s)) || '';
      const pm = priceTxt.match(/([\d.]+)\s*€/);
      const priceNum = pm ? +pm[1].replace(/\./g, '') : null;
      const dateTxt = spans.find((s) => /^(Heute|Gestern|\d{2}\.\d{2}\.\d{4})/.test(s)) || '';
      const dm = dateTxt.match(/(\d{2})\.(\d{2})\.(\d{4})/);
      const published = dm ? new Date(Date.UTC(+dm[3], +dm[2] - 1, +dm[1], 12)).toISOString()
        : /^Heute/.test(dateTxt) ? new Date().toISOString()
          : /^Gestern/.test(dateTxt) ? new Date(Date.now() - 864e5).toISOString() : null;
      const isPro = /ResultsAdStoreClick|>PRO</.test(a);
      const shop = isPro ? clean(a.match(/title="Zum shop ([^"]+)"/)?.[1] || '') : '';
      const img = ld.contentUrl || a.match(/<img[^>]+src="([^"]+)"/)?.[1];
      out.push({
        source: 'kleinanzeigen', sourceName: 'Kleinanzeigen', country: 'de', id, title, desc,
        priceNum: priceNum > 0 ? priceNum : null, currency: 'EUR',
        priceText: /VB/.test(priceTxt) ? (priceNum ? 'à négocier' : 'Prix à négocier') : /verschenken/i.test(priceTxt) ? 'Gratuit' : '',
        url: `https://www.kleinanzeigen.de${href}`,
        photos: img ? [img.replace(/\?rule=\$_\d+\.AUTO/, '?rule=$_59.AUTO')] : [],
        city: loc.replace(/^\d{5}\s+/, ''), postcode: loc.match(/^\d{5}/)?.[0] || null, lat: null, lon: null,
        pro: isPro, seller: shop || null, cond: inferCond(title), published,
      });
    }
    if (arts.length < 20) break;
    await sleep(1200);
  }
  return out;
}

// ------------------------------------------------------------------
// Marktplaats (Pays-Bas) et 2ememain / 2dehands (Belgique) — même API JSON
// ------------------------------------------------------------------
function adevinta(host, source, sourceName, country) {
  return async (term, { pages = 2 } = {}) => {
    const out = [];
    for (let p = 0; p < pages; p++) {
      const d = await get(`https://${host}/lrp/api/search?query=${encodeURIComponent(term)}&limit=100&offset=${p * 100}`, { json: true });
      for (const l of d.listings || []) {
        const pi = l.priceInfo || {};
        const priceNum = pi.priceCents > 0 ? pi.priceCents / 100 : null;
        const cond = (l.extendedAttributes || []).find((x) => x.key === 'condition')?.value || '';
        const loc = l.location || {};
        out.push({
          source, sourceName, country, id: l.itemId, title: clean(l.title),
          desc: clean(l.categorySpecificDescription || l.description || ''),
          priceNum, currency: 'EUR',
          priceText: { BID: 'Enchères', FAST_BID: 'Enchères', MIN_BID: 'Enchères', SEE_DESCRIPTION: 'Voir description', RESERVED: 'Réservé', NOTK: 'Prix à négocier', EXCHANGE: 'Échange', FREE: 'Gratuit' }[pi.priceType] || '',
          url: `https://${host}${l.vipUrl}`,
          photos: (l.pictures?.length ? l.pictures.map((x) => x.extraExtraLargeUrl || x.largeUrl || x.url) : (l.imageUrls || []).map((u) => 'https:' + u)).slice(0, 8),
          city: loc.cityName || '', lat: loc.latitude || null, lon: loc.longitude || null,
          pro: (l.traits || []).includes('ADMARKT_CONSOLE') || !!l.sellerInformation?.sellerWebsiteUrl,
          seller: l.sellerInformation?.sellerName || null,
          cond: /nieuw|neuf|nouveau|new/i.test(cond) ? 'new' : /gebruikt|utilis|occasion|used|zo goed/i.test(cond) ? 'used' : inferCond(l.title),
          published: parseShortDate(l.date), reserved: !!l.reserved,
        });
      }
      if ((d.listings || []).length < 100) break;
      await sleep(800);
    }
    return out.filter((x) => !x.reserved);
  };
}

// ------------------------------------------------------------------
// OLX (Pologne, Portugal, Roumanie, Bulgarie) — état pré-rendu de la page
// ------------------------------------------------------------------
function olx(tld, country) {
  const path = { pl: 'oferty', pt: 'ads', ro: 'oferte', bg: 'ads' }[tld];
  return async (term, { pages = 2 } = {}) => {
    const out = [];
    for (let p = 1; p <= pages; p++) {
      const slug = encodeURIComponent(term.replace(/\s+/g, '-'));
      const h = await get(`https://www.olx.${tld}/${path}/q-${slug}/${p > 1 ? `?page=${p}` : ''}`);
      const m = h.match(/window\.__PRERENDERED_STATE__\s*=\s*("(?:[^"\\]|\\.)*")/);
      if (!m) break;
      const st = JSON.parse(JSON.parse(m[1]));
      const ads = st?.listing?.listing?.ads || [];
      for (const a of ads) {
        const rp = a.price?.regularPrice;
        const condParam = (a.params || []).find((x) => x.key === 'state')?.normalizedValue;
        out.push({
          source: `olx-${tld}`, sourceName: `OLX ${tld.toUpperCase()}`, country, id: String(a.id), title: clean(a.title),
          desc: clean(a.description || '').slice(0, 900), priceNum: rp?.value > 0 ? rp.value : null, currency: rp?.currencyCode || 'EUR',
          priceText: a.price?.free ? 'Gratuit' : a.price?.exchange ? 'Échange' : rp?.negotiable ? 'à négocier' : '',
          url: a.url, photos: (a.photos || []).slice(0, 8),
          city: a.location?.cityName || '', lat: a.map?.lat || null, lon: a.map?.lon || null,
          pro: !!a.isBusiness, seller: a.user?.name || null,
          cond: condParam === 'new' ? 'new' : condParam === 'used' ? 'used' : inferCond(a.title),
          published: a.createdTime || null,
        });
      }
      if (ads.length < 40) break;
      await sleep(1000);
    }
    return out;
  };
}

// Sources scrapées : id, pays (code utilisé pour choisir les mots-clés), fonction de recherche
export const SOURCES = [
  { id: 'kleinanzeigen', name: 'Kleinanzeigen', market: 'de', search: kleinanzeigen },
  { id: 'marktplaats', name: 'Marktplaats', market: 'nl', search: adevinta('www.marktplaats.nl', 'marktplaats', 'Marktplaats', 'nl') },
  { id: '2ememain', name: '2ememain', market: 'be', search: adevinta('www.2ememain.be', '2ememain', '2ememain', 'be') },
  { id: 'olx-pl', name: 'OLX Pologne', market: 'pl', search: olx('pl', 'pl') },
  { id: 'olx-pt', name: 'OLX Portugal', market: 'pt', search: olx('pt', 'pt') },
  { id: 'olx-ro', name: 'OLX Roumanie', market: 'ro', search: olx('ro', 'ro') },
  { id: 'olx-bg', name: 'OLX Bulgarie', market: 'bg', search: olx('bg', 'bg') },
];

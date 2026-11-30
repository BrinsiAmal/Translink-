import { useEffect, useState } from 'react';
import { api } from './auth.jsx';

let cache;
const POPULAR = ['FR', 'IT', 'DE', 'BE', 'LY'];

// Charge gouvernorats, pays (noms traduits par le navigateur) et types de marchandises
export function useGeo() {
  const [g, setG] = useState(cache || null);
  useEffect(() => {
    if (cache) return;
    api('/api/geo').then((d) => {
      const dn = new Intl.DisplayNames(['fr'], { type: 'region' });
      const col = new Intl.Collator('fr');
      const countries = d.countries.map((code) => ({ code, name: dn.of(code) })).sort((a, b) => {
        const pa = POPULAR.indexOf(a.code), pb = POPULAR.indexOf(b.code);
        return pa >= 0 || pb >= 0 ? (pa < 0 ? 99 : pa) - (pb < 0 ? 99 : pb) : col.compare(a.name, b.name);
      });
      cache = {
        governorates: d.governorates, goods: d.goods, countries,
        byCode: Object.fromEntries(countries.map((c) => [c.code, c.name])),
        govName: Object.fromEntries(d.governorates.map((x) => [x.id, x.name])),
      };
      setG(cache);
    }).catch(() => {});
  }, []);
  return g;
}

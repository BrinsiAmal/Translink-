import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, useAuth } from '../auth.jsx';
import { useGeo } from '../geo.js';
import OfferView, { ROLE_LABEL, passesBy } from '../OfferView.jsx';

const uid = () => Math.random().toString(36).slice(2);
const newStep = (kind, role) => ({ k: uid(), kind, governorate: kind === 'tn' ? 'tunis' : undefined, country: kind === 'abroad' ? '' : undefined, city: '', role, datetime: '', remark: '' });

function CountryInput({ geo, value, onChange }) {
  const [txt, setTxt] = useState(value ? geo.byCode[value] : '');
  const set = (v) => {
    setTxt(v);
    const c = geo.countries.find((x) => x.name.toLowerCase() === v.trim().toLowerCase());
    onChange(c ? c.code : '');
  };
  return (
    <>
      <input list="countries" value={txt} onChange={(e) => set(e.target.value)} placeholder="Tapez le pays (ex. Fra…)" required />
      {txt && !value && <span className="field-err">Choisissez un pays dans la liste.</span>}
    </>
  );
}

export default function PublishOffer() {
  const geo = useGeo();
  const { user } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({
    direction: 'tn_to_abroad', steps: [newStep('tn', 'depart'), newStep('abroad', 'arrivee')],
    pricePerKg: '', currency: 'TND', minWeight: '', capacityKg: '', departureDate: '', goods: [], notes: '',
  });
  const [preview, setPreview] = useState(false);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (!geo) return <p className="center">Chargement…</p>;

  const today = new Date().toLocaleDateString('en-CA');
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }));
  const setStep = (i, p) => set('steps', f.steps.map((s, j) => (j === i ? { ...s, ...p } : s)));
  const move = (i, d) => { const a = [...f.steps], j = i + d; if (j < 0 || j >= a.length) return; [a[i], a[j]] = [a[j], a[i]]; set('steps', a); };
  const setDir = (dir) => {
    if (dir === f.direction) return; // inverse l'ordre et échange départ/arrivée
    const swap = { depart: 'arrivee', arrivee: 'depart' };
    setF((s) => ({ ...s, direction: dir, steps: [...s.steps].reverse().map((x) => ({ ...x, role: swap[x.role] || x.role })) }));
  };
  const toggleGood = (g) => set('goods', f.goods.includes(g) ? f.goods.filter((x) => x !== g) : [...f.goods, g]);
  const payload = () => ({ ...f, pricePerKg: Number(f.pricePerKg), minWeight: Number(f.minWeight), capacityKg: f.capacityKg === '' ? null : Number(f.capacityKg) });

  const toPreview = (e) => {
    e.preventDefault(); setErr('');
    if (f.steps.some((s) => s.kind === 'abroad' && !s.country)) return setErr('Choisissez un pays dans la liste pour chaque étape à l’étranger.');
    setPreview(true); window.scrollTo(0, 0);
  };
  const publish = async () => {
    setErr(''); setBusy(true);
    try { const d = await api('/api/offers', 'POST', payload()); nav('/offres/' + d.offer.id); }
    catch (x) { setErr(x.message); setPreview(false); } finally { setBusy(false); }
  };

  if (preview) {
    const o = { ...payload(), transporteur: { id: user.id, name: user.name, company: user.company, verified: user.verified } };
    return (
      <div className="wrap narrow" style={{ maxWidth: 760 }}>
        <div className="info" style={{ marginBottom: 14 }}>Prévisualisation : voici ce que verront les clients.</div>
        <OfferView offer={o} geo={geo}>
          <div className="row" style={{ marginTop: 16 }}>
            <button className="btn btn-outline" onClick={() => setPreview(false)}>← Modifier</button>
            <button className="btn btn-accent" onClick={publish} disabled={busy}>{busy ? 'Publication…' : 'Publier l’offre'}</button>
          </div>
        </OfferView>
      </div>
    );
  }

  return (
    <div className="wrap narrow" style={{ maxWidth: 760 }}>
      <p><Link to="/espace">← Mon espace</Link></p>
      <h1>Publier une offre</h1>
      <datalist id="countries">{geo.countries.map((c) => <option key={c.code} value={c.name} />)}</datalist>
      <form className="form" onSubmit={toPreview}>
        {err && <div className="alert" role="alert">{err}</div>}

        <div className="card form">
          <h3>1. Sens du trajet</h3>
          <div className="tabs">
            <button type="button" className={'pill' + (f.direction === 'tn_to_abroad' ? ' pill-on' : '')} onClick={() => setDir('tn_to_abroad')}>Tunis → Autre pays</button>
            <button type="button" className={'pill' + (f.direction === 'abroad_to_tn' ? ' pill-on' : '')} onClick={() => setDir('abroad_to_tn')}>Autre pays → Tunis</button>
          </div>
        </div>

        <div className="card form">
          <h3>2. Itinéraire détaillé</h3>
          <p className="small">Ajoutez les étapes dans l’ordre du trajet (au moins une en Tunisie et une à l’étranger). {f.direction === 'tn_to_abroad' ? 'Les étapes tunisiennes viennent en premier.' : 'Les étapes tunisiennes viennent en dernier.'}</p>
          {f.steps.map((s, i) => (
            <div className="step" key={s.k}>
              <div className="row" style={{ justifyContent: 'space-between' }}>
                <strong>Étape {i + 1}</strong>
                <span className="row">
                  <button type="button" className="mini" onClick={() => move(i, -1)} disabled={i === 0} aria-label="Monter l’étape">↑</button>
                  <button type="button" className="mini" onClick={() => move(i, 1)} disabled={i === f.steps.length - 1} aria-label="Descendre l’étape">↓</button>
                  <button type="button" className="mini" onClick={() => set('steps', f.steps.filter((_, j) => j !== i))} disabled={f.steps.length <= 2} aria-label="Supprimer l’étape">✕</button>
                </span>
              </div>
              <div className="grid4">
                <label>Lieu
                  <select value={s.kind} onChange={(e) => setStep(i, e.target.value === 'tn' ? { kind: 'tn', governorate: 'tunis', country: undefined } : { kind: 'abroad', country: '', governorate: undefined })}>
                    <option value="tn">Tunisie</option><option value="abroad">Étranger</option>
                  </select>
                </label>
                <label>{s.kind === 'tn' ? 'Gouvernorat' : 'Pays'}
                  {s.kind === 'tn'
                    ? <select value={s.governorate} onChange={(e) => setStep(i, { governorate: e.target.value })}>{geo.governorates.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}</select>
                    : <CountryInput geo={geo} value={s.country} onChange={(c) => setStep(i, { country: c })} />}
                </label>
                <label>Ville / lieu (facultatif)<input value={s.city} maxLength={60} onChange={(e) => setStep(i, { city: e.target.value })} /></label>
                <label>Rôle<select value={s.role} onChange={(e) => setStep(i, { role: e.target.value })}>{Object.entries(ROLE_LABEL).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                <label>Date / heure (facultatif)<input type="datetime-local" value={s.datetime} onChange={(e) => setStep(i, { datetime: e.target.value })} /></label>
                <label>Remarque (facultatif)<input value={s.remark} maxLength={200} placeholder="Point de rendez-vous…" onChange={(e) => setStep(i, { remark: e.target.value })} /></label>
              </div>
            </div>
          ))}
          <div className="row">
            <button type="button" className="btn btn-outline" onClick={() => set('steps', [...f.steps, newStep('tn', 'passage')])}>+ Étape en Tunisie</button>
            <button type="button" className="btn btn-outline" onClick={() => set('steps', [...f.steps, newStep('abroad', 'passage')])}>+ Étape à l’étranger</button>
          </div>
          <p className="small">Traversés : {passesBy({ steps: f.steps.filter((s) => (s.kind === 'tn' ? s.governorate : s.country)) }, geo) || '—'}</p>
        </div>

        <div className="card form">
          <h3>3. Prix et poids</h3>
          <div className="grid4">
            <label>Prix du kilo<input type="number" min="0.01" step="0.01" required value={f.pricePerKg} onChange={(e) => set('pricePerKg', e.target.value)} /></label>
            <label>Devise<select value={f.currency} onChange={(e) => set('currency', e.target.value)}><option>TND</option><option>EUR</option></select></label>
            <label>Poids minimum (kg)<input type="number" min="0.1" step="0.1" required value={f.minWeight} onChange={(e) => set('minWeight', e.target.value)} /></label>
            <label>Capacité max. (kg) (facultatif)<input type="number" min="1" value={f.capacityKg} onChange={(e) => set('capacityKg', e.target.value)} /></label>
            <label>Date de départ<input type="date" min={today} required value={f.departureDate} onChange={(e) => set('departureDate', e.target.value)} /></label>
          </div>
        </div>

        <div className="card form">
          <h3>4. Marchandises et informations</h3>
          <div className="row">{geo.goods.map((g) => <label key={g} className="check"><input type="checkbox" checked={f.goods.includes(g)} onChange={() => toggleGood(g)} /> {g}</label>)}</div>
          <label>Informations complémentaires (facultatif)<textarea rows={4} maxLength={1000} value={f.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Point de collecte, conditions…" /></label>
          <p className="small">Marchandises interdites : armes, drogues, produits dangereux, contrefaçons. Toute offre concernée peut être supprimée et le compte suspendu.</p>
        </div>

        <button className="btn btn-primary">Prévisualiser l’offre</button>
      </form>
    </div>
  );
}

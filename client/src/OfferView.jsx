import Badge from './Badge.jsx';

export const ROLE_LABEL = { depart: 'Départ', collecte: 'Collecte', passage: 'Passage', livraison: 'Livraison', arrivee: 'Arrivée' };
export const place = (s, geo) => (s.kind === 'tn' ? geo.govName[s.governorate] : geo.byCode[s.country]) + (s.city ? ` – ${s.city}` : '');
export const fmtDate = (d) => new Date(d).toLocaleDateString('fr-FR', { day: '2-digit', month: 'long', year: 'numeric' });
const uniq = (a) => [...new Set(a)];

export function offerTitle(o, geo) {
  const cs = uniq(o.steps.filter((s) => s.kind === 'abroad').map((s) => geo.byCode[s.country])).join(', ');
  return o.direction === 'tn_to_abroad' ? `Tunisie → ${cs}` : `${cs} → Tunisie`;
}
export const passesBy = (o, geo) => uniq(o.steps.map((s) => (s.kind === 'tn' ? geo.govName[s.governorate] : geo.byCode[s.country]))).join(', ');

export default function OfferView({ offer: o, geo, children }) {
  return (
    <article className="card">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <Badge verified={o.transporteur?.verified} />
        <span className="small">Départ : {fmtDate(o.departureDate)}</span>
      </div>
      <h1 style={{ marginTop: 10 }}>{offerTitle(o, geo)}</h1>
      <p className="small">Transporteur : {o.transporteur?.company || o.transporteur?.name}</p>
      <div className="facts">
        <div><span className="small">Prix du kilo</span><b className="price">{o.pricePerKg} {o.currency}</b></div>
        <div><span className="small">Poids minimum</span><b>{o.minWeight} kg</b></div>
        {o.capacityKg ? <div><span className="small">Capacité</span><b>{o.capacityKg} kg</b></div> : null}
      </div>
      <h3>Itinéraire</h3>
      <ol className="timeline">
        {o.steps.map((s, i) => (
          <li key={i}>
            <strong>{place(s, geo)}</strong> <span className="tag-role">{ROLE_LABEL[s.role]}</span>
            {s.datetime && <div className="small">{new Date(s.datetime).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' })}</div>}
            {s.remark && <div className="small">{s.remark}</div>}
          </li>
        ))}
      </ol>
      {o.goods?.length > 0 && <p><strong>Marchandises acceptées :</strong> {o.goods.join(', ')}</p>}
      {o.notes && <p style={{ whiteSpace: 'pre-wrap' }}>{o.notes}</p>}
      {children}
    </article>
  );
}

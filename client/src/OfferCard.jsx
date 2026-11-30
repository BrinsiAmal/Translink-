import { Link } from 'react-router-dom';
import Badge from './Badge.jsx';
import { fmtDate, offerTitle, passesBy } from './OfferView.jsx';

export default function OfferCard({ offer: o, geo }) {
  if (!geo) return null;
  return (
    <article className="card">
      <div className="row" style={{ justifyContent: 'space-between' }}>
        {o.transporteur?.verified ? <Badge verified /> : <span className="tag" style={{ marginLeft: 0 }}>Nouveau</span>}
        <span className="small">Départ : {fmtDate(o.departureDate)}</span>
      </div>
      <h3 style={{ marginTop: 10 }}>{offerTitle(o, geo)}</h3>
      <p className="small">Passe par : {passesBy(o, geo)}</p>
      <div className="facts">
        <div><span className="small">Prix du kilo</span><b className="price">{o.pricePerKg} {o.currency}</b></div>
        <div><span className="small">Minimum</span><b>{o.minWeight} kg</b></div>
      </div>
      <Link to={`/offres/${o.id}`} className="btn btn-primary" style={{ display: 'block' }}>Voir l’offre</Link>
    </article>
  );
}

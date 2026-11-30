import { useEffect, useState } from 'react';
import { api } from '../auth.jsx';
import { useGeo } from '../geo.js';
import OfferCard from '../OfferCard.jsx';

export default function Offres() {
  const geo = useGeo();
  const [offers, setOffers] = useState(null);
  useEffect(() => { api('/api/offers').then((d) => setOffers(d.offers)).catch(() => setOffers([])); }, []);
  return (
    <div className="wrap section">
      <h1>Offres de transport</h1>
      {offers && offers.length === 0 && <p className="card empty">Aucune offre active pour le moment.</p>}
      <div className="grid3">{offers?.map((o) => <OfferCard key={o.id} offer={o} geo={geo} />)}</div>
    </div>
  );
}

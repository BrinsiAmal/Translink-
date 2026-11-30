import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, useAuth } from '../auth.jsx';
import { useGeo } from '../geo.js';
import OfferView from '../OfferView.jsx';

export default function OfferDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const nav = useNavigate();
  const geo = useGeo();
  const [offer, setOffer] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/api/offers/' + id).then((d) => setOffer(d.offer)).catch((e) => setErr(e.message)); }, [id]);

  const contact = async () => {
    if (!user) return nav('/connexion');
    try { const d = await api('/api/conversations', 'POST', { transporteurId: offer.transporteur.id }); nav('/messages/' + d.conversation.id); }
    catch (e) { setErr(e.message); }
  };

  if (err) return <div className="wrap narrow"><div className="alert">{err}</div><p><Link to="/offres">← Toutes les offres</Link></p></div>;
  if (!offer || !geo) return <p className="center">Chargement…</p>;
  return (
    <div className="wrap narrow" style={{ maxWidth: 760 }}>
      <p><Link to="/offres">← Toutes les offres</Link></p>
      <OfferView offer={offer} geo={geo}>
        {offer.status !== 'active' && <div className="info">Cette offre n’est plus visible des clients ({offer.status}).</div>}
        {(!user || user.role === 'client') && offer.status === 'active' && <button className="btn btn-accent" onClick={contact}>Contacter le transporteur</button>}
      </OfferView>
    </div>
  );
}

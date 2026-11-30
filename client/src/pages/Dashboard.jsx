import { useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { api, useAuth } from '../auth.jsx';
import Badge from '../Badge.jsx';
import { useGeo } from '../geo.js';
import { fmtDate, offerTitle } from '../OfferView.jsx';

const CARDS = {
  transporteur: [['offres', 'Offres actives'], ['messages', 'Messages non lus'], ['objectifsAtteints', 'Objectifs atteints']],
  client: [['favoris', 'Mes favoris'], ['messages', 'Messages non lus']],
};
const STATUS = { none: 'Non vérifié', pending: 'En cours de vérification', approved: 'Vérifié', rejected: 'Dossier refusé' };
const OFFER_STATUS = { active: 'Active', disabled: 'Désactivée', done: 'Objectif atteint', expired: 'Expirée' };

function MyOffers({ onChange }) {
  const geo = useGeo();
  const [offers, setOffers] = useState(null);
  const [err, setErr] = useState('');
  const load = () => api('/api/my/offers').then((d) => setOffers(d.offers)).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, []);
  const act = async (fn, confirmMsg) => {
    if (confirmMsg && !window.confirm(confirmMsg)) return;
    setErr('');
    try { await fn(); await load(); onChange(); } catch (e) { setErr(e.message); }
  };
  return (
    <div className="card" style={{ marginTop: 22 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}>
        <h3>Mes offres</h3>
        <Link to="/espace/offres/nouvelle" className="btn btn-accent">Publier une offre</Link>
      </div>
      {err && <div className="alert" role="alert">{err}</div>}
      {offers && offers.length === 0 && <p className="small">Vous n’avez pas encore publié d’offre.</p>}
      {geo && offers?.map((o) => (
        <div className="myoffer" key={o.id}>
          <div>
            <Link to={`/offres/${o.id}`}><strong>{offerTitle(o, geo)}</strong></Link>
            <div className="small">Départ {fmtDate(o.departureDate)} · {o.pricePerKg} {o.currency}/kg · <b>{OFFER_STATUS[o.status]}</b></div>
          </div>
          <div className="row">
            {o.status === 'active' && <button className="btn btn-outline" onClick={() => act(() => api(`/api/offers/${o.id}/status`, 'POST', { action: 'disable' }))}>Désactiver</button>}
            {o.status === 'disabled' && <button className="btn btn-outline" onClick={() => act(() => api(`/api/offers/${o.id}/status`, 'POST', { action: 'enable' }))}>Réactiver</button>}
            {['active', 'disabled'].includes(o.status) && <button className="btn btn-primary" onClick={() => act(() => api(`/api/offers/${o.id}/done`, 'POST'), 'Confirmer que votre objectif est atteint ? L’offre sera retirée de l’interface client, action définitive.')}>Objectif atteint</button>}
            <button className="btn btn-outline" onClick={() => act(() => api(`/api/offers/${o.id}`, 'DELETE'), 'Supprimer cette offre ?')}>Supprimer</button>
          </div>
        </div>
      ))}
    </div>
  );
}

export default function Dashboard() {
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const isAdmin = user.role === 'admin';
  const loadStats = () => api(`/api/${user.role}/dashboard`).then((d) => setStats(d.stats)).catch(() => {});
  useEffect(() => { if (!isAdmin) loadStats(); }, [user.role]);
  if (isAdmin) return <Navigate to="/admin" replace />;
  const isT = user.role === 'transporteur';

  return (
    <div className="wrap section">
      <p className="eyebrow dark">{isT ? 'Espace transporteur' : 'Espace client'}</p>
      <h1>Bonjour {user.name} <Badge verified={user.verified} /></h1>
      <div className="grid3">
        {CARDS[user.role].map(([k, label]) => (
          <div className="card" key={k}><div className="small">{label}</div><div className="big">{stats ? stats[k] : '–'}</div></div>
        ))}
      </div>
      {isT && (
        <div className="card" style={{ marginTop: 22 }}>
          <h3>Badge « Profil vérifié »</h3>
          <p>Statut : <strong>{STATUS[user.verificationStatus]}</strong></p>
          {user.verificationStatus !== 'approved' && <Link to="/espace/verification" className="btn btn-primary">{user.verificationStatus === 'pending' ? 'Voir ma demande' : 'Obtenir le badge'}</Link>}
        </div>
      )}
      {isT ? <MyOffers onChange={loadStats} /> : (
        <div className="card" style={{ marginTop: 22 }}>
          <h3>Trouver un transporteur</h3>
          <p>Parcourez les offres ou contactez directement un transporteur.</p>
          <div className="row"><Link to="/offres" className="btn btn-primary">Voir les offres</Link><Link to="/transporteurs" className="btn btn-outline">Transporteurs</Link></div>
        </div>
      )}
    </div>
  );
}

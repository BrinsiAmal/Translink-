import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, useAuth } from '../auth.jsx';
import { useGeo } from '../geo.js';
import OfferCard from '../OfferCard.jsx';

const POPULAR = ['France', 'Italie', 'Allemagne', 'Belgique', 'Libye'];
const STEPS = [
  ['Le transporteur publie', 'Trajet, gouvernorats et pays traversés, prix du kilo, poids minimum et date de départ.'],
  ['Vous recherchez', 'Filtrez par pays de destination, gouvernorat, date, poids et prix.'],
  ['Vous le contactez', 'Messagerie directe dans le site pour convenir des détails ensemble.'],
];

export default function Home() {
  const { user } = useAuth();
  const geo = useGeo();
  const [offers, setOffers] = useState(null);
  useEffect(() => { api('/api/offers?limit=6').then((d) => setOffers(d.offers)).catch(() => setOffers([])); }, []);
  return (
    <>
      <section className="hero">
        <div className="wrap">
          <p className="eyebrow">Transport de marchandises Tunisie ↔ monde entier</p>
          <h1>Trouvez un transporteur pour vos colis, au meilleur prix du kilo</h1>
          <p className="lead">Les transporteurs publient leurs trajets. Vous choisissez l’offre qui vous convient et vous les contactez directement.</p>
          {!user && (
            <div className="row">
              <Link to="/inscription?role=client" className="btn btn-accent">Je suis client</Link>
              <Link to="/inscription?role=transporteur" className="btn btn-light">Je suis transporteur</Link>
            </div>
          )}
        </div>
      </section>

      <section className="wrap search-wrap" aria-label="Recherche d’offres">
        <form className="card search" onSubmit={(e) => e.preventDefault()}>
          <div className="row">
            <button type="button" className="pill pill-on">Tunis → Autre pays</button>
            <button type="button" className="pill">Autre pays → Tunis</button>
          </div>
          <div className="grid4">
            <label>Destination<input placeholder="Ex. France" /></label>
            <label>Gouvernorat en Tunisie<select><option>Tous les gouvernorats</option></select></label>
            <label>Date de départ<input type="date" /></label>
            <label>Poids (kg)<input type="number" min="1" placeholder="Ex. 20" /></label>
            <button className="btn btn-accent">Rechercher</button>
          </div>
          <p className="small">Destinations fréquentes : {POPULAR.map((p) => <span key={p} className="tag">{p}</span>)}</p>
        </form>
      </section>

      <section id="offres" className="wrap section">
        <h2>Dernières offres publiées</h2>
        {offers && offers.length === 0 && <p className="card empty">Aucune offre pour le moment.</p>}
        <div className="grid3">{offers?.map((o) => <OfferCard key={o.id} offer={o} geo={geo} />)}</div>
        {offers?.length > 0 && <p><Link to="/offres">Voir toutes les offres →</Link></p>}
      </section>

      <section id="comment" className="band">
        <div className="wrap">
          <h2 className="ctr">Comment ça marche ?</h2>
          <div className="grid3">
            {STEPS.map(([t, d], i) => (
              <div className="card" key={t}><div className={'num' + (i === 2 ? ' num-accent' : '')}>{i + 1}</div><h3>{t}</h3><p>{d}</p></div>
            ))}
          </div>
        </div>
      </section>

      {!user && (
        <section className="wrap section">
          <div className="cta">
            <div><h2>Vous êtes transporteur ?</h2><p>Remplissez vos trajets en publiant votre offre en quelques minutes.</p></div>
            <Link to="/inscription?role=transporteur" className="btn btn-accent">Créer mon compte transporteur</Link>
          </div>
        </section>
      )}
    </>
  );
}

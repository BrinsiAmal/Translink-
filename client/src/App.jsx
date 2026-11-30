import { useEffect, useState } from 'react';
import { Link, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { api, useAuth } from './auth.jsx';
import Home from './pages/Home.jsx';
import Login from './pages/Login.jsx';
import Register from './pages/Register.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Transporteurs from './pages/Transporteurs.jsx';
import Messages from './pages/Messages.jsx';
import Verification from './pages/Verification.jsx';
import Admin from './pages/Admin.jsx';
import Offres from './pages/Offres.jsx';
import OfferDetail from './pages/OfferDetail.jsx';
import PublishOffer from './pages/PublishOffer.jsx';

const LABEL = { client: 'client', transporteur: 'transporteur', admin: 'admin' };

function Header() {
  const { user, logout } = useAuth();
  const nav = useNavigate();
  const [unread, setUnread] = useState(0);
  const chatUser = user && user.role !== 'admin';

  useEffect(() => {
    if (!chatUser) return setUnread(0);
    const load = () => api('/api/unread-count').then((d) => setUnread(d.count)).catch(() => {});
    load();
    const t = setInterval(load, 8000);
    return () => clearInterval(t);
  }, [chatUser]);

  return (
    <header className="header">
      <Link to="/" className="logo" aria-label="TransLink Tunisie – accueil">
        <svg width="34" height="34" viewBox="0 0 34 34" aria-hidden="true">
          <rect width="34" height="34" rx="9" fill="#1F3A5F" />
          <path d="M8 22h14l-4-4m4 4-4 4M26 12H12l4-4m-4 4 4 4" stroke="#F4A261" strokeWidth="2.2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
        <span>TransLink <b>Tunisie</b></span>
      </Link>
      <nav className="nav" aria-label="Navigation principale">
        <Link to="/offres">Offres</Link>
        <Link to="/transporteurs">Transporteurs</Link>
        <a href="/#comment">Comment ça marche</a>
        {chatUser && <Link to="/messages">Messages{unread > 0 && <span className="count">{unread}</span>}</Link>}
      </nav>
      <div className="actions">
        {user ? (
          <>
            <Link to="/espace" className="btn btn-outline">{user.role === 'admin' ? 'Administration' : `Mon espace (${LABEL[user.role]})`}</Link>
            <button className="btn btn-outline" onClick={async () => { await logout(); nav('/'); }}>Déconnexion</button>
          </>
        ) : (
          <>
            <Link to="/connexion" className="btn btn-outline">Connexion</Link>
            <Link to="/inscription" className="btn btn-outline">Créer un compte</Link>
          </>
        )}
        {/* Visible uniquement pour un transporteur connecté */}
        {user?.role === 'transporteur' && <Link to="/espace/offres/nouvelle" className="btn btn-accent">Publier une offre</Link>}
      </div>
    </header>
  );
}

export function Protected({ role, children }) {
  const { user, loading } = useAuth();
  if (loading) return <p className="center">Chargement…</p>;
  if (!user) return <Navigate to="/connexion" replace />;
  if (role && ![].concat(role).includes(user.role)) return <Navigate to="/espace" replace />;
  return children;
}

export default function App() {
  return (
    <>
      <Header />
      <main>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/connexion" element={<Login />} />
          <Route path="/inscription" element={<Register />} />
          <Route path="/offres" element={<Offres />} />
          <Route path="/offres/:id" element={<OfferDetail />} />
          <Route path="/espace/offres/nouvelle" element={<Protected role="transporteur"><PublishOffer /></Protected>} />
          <Route path="/transporteurs" element={<Transporteurs />} />
          <Route path="/espace" element={<Protected><Dashboard /></Protected>} />
          <Route path="/espace/verification" element={<Protected role="transporteur"><Verification /></Protected>} />
          <Route path="/messages" element={<Protected role={['client', 'transporteur']}><Messages /></Protected>} />
          <Route path="/messages/:id" element={<Protected role={['client', 'transporteur']}><Messages /></Protected>} />
          <Route path="/admin" element={<Protected role="admin"><Admin /></Protected>} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </main>
      <footer id="contact" className="footer">
        <div className="wrap">
          <div><strong>TransLink Tunisie</strong><p>Plateforme de mise en relation entre transporteurs et clients. TransLink n’est pas partie au contrat de transport.</p></div>
          <div className="small">© TransLink Tunisie</div>
        </div>
      </footer>
    </>
  );
}

import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api, useAuth } from '../auth.jsx';
import Badge from '../Badge.jsx';

export default function Transporteurs() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [list, setList] = useState(null);
  const [err, setErr] = useState('');
  useEffect(() => { api('/api/transporteurs').then((d) => setList(d.transporteurs)).catch((e) => setErr(e.message)); }, []);

  const contact = async (id) => {
    if (!user) return nav('/connexion');
    try { const d = await api('/api/conversations', 'POST', { transporteurId: id }); nav(`/messages/${d.conversation.id}`); }
    catch (e) { setErr(e.message); }
  };

  return (
    <div className="wrap section">
      <h1>Transporteurs</h1>
      <p className="small">Les profils vérifiés (documents contrôlés par TransLink) apparaissent en premier.</p>
      {err && <div className="alert" role="alert">{err}</div>}
      {list && list.length === 0 && <p className="card empty">Aucun transporteur inscrit pour le moment.</p>}
      <div className="grid3">
        {list?.map((t) => (
          <article className="card" key={t.id}>
            <Badge verified={t.verified} />
            <h3 style={{ marginTop: 8 }}>{t.company || t.name}</h3>
            <p className="small">{t.company ? t.name + ' · ' : ''}{t.country || 'Pays non précisé'}</p>
            {(!user || user.role === 'client') && <button className="btn btn-primary" onClick={() => contact(t.id)}>Contacter</button>}
            {user?.role === 'transporteur' && <span className="small">Connectez-vous avec un compte client pour contacter.</span>}
          </article>
        ))}
      </div>
      {!user && <p className="small" style={{ marginTop: 20 }}>Pour écrire à un transporteur, <Link to="/inscription?role=client">créez un compte client</Link>.</p>}
    </div>
  );
}

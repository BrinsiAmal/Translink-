import { useState } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function Login() {
  const { user, login } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ email: '', password: '' });
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/espace" replace />;

  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await login(f.email, f.password); nav('/espace'); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };

  return (
    <div className="wrap narrow">
      <form className="card form" onSubmit={submit}>
        <h1>Connexion</h1>
        <p className="small">Clients et transporteurs se connectent ici : vous serez redirigé vers votre espace.</p>
        {err && <div className="alert" role="alert">{err}</div>}
        <label>Email<input type="email" required autoComplete="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
        <label>Mot de passe<input type="password" required autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></label>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Connexion…' : 'Se connecter'}</button>
        <p className="small">Pas encore de compte ? <Link to="/inscription?role=client">Créer un compte</Link></p>
      </form>
    </div>
  );
}

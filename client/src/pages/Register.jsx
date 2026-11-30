import { useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useAuth } from '../auth.jsx';

export default function Register() {
  const { user, register } = useAuth();
  const nav = useNavigate();
  const [params, setParams] = useSearchParams();
  const role = params.get('role') === 'transporteur' ? 'transporteur' : 'client';
  const [f, setF] = useState({ name: '', company: '', email: '', phone: '', country: 'Tunisie', password: '' });
  const [errors, setErrors] = useState({});
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to="/espace" replace />;

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const submit = async (e) => {
    e.preventDefault(); setErr(''); setErrors({}); setBusy(true);
    try { await register({ ...f, role }); nav('/espace'); }
    catch (x) { setErr(x.message); setErrors(x.errors || {}); } finally { setBusy(false); }
  };
  const Err = ({ k }) => (errors[k] ? <span className="field-err">{errors[k]}</span> : null);
  const isT = role === 'transporteur';

  return (
    <div className="wrap narrow">
      <form className="card form" onSubmit={submit} noValidate>
        <h1>Créer un compte</h1>
        <div className="tabs" role="tablist">
          <button type="button" role="tab" aria-selected={!isT} className={'pill' + (!isT ? ' pill-on' : '')} onClick={() => setParams({ role: 'client' })}>Je suis client</button>
          <button type="button" role="tab" aria-selected={isT} className={'pill' + (isT ? ' pill-on' : '')} onClick={() => setParams({ role: 'transporteur' })}>Je suis transporteur</button>
        </div>
        <p className="small">{isT ? 'Publiez vos trajets et recevez les demandes des clients.' : 'Recherchez des offres et contactez directement les transporteurs.'}</p>
        {err && <div className="alert" role="alert">{err}</div>}
        <label>{isT ? 'Nom / responsable' : 'Nom complet'}<input value={f.name} onChange={set('name')} autoComplete="name" /><Err k="name" /></label>
        {isT && <label>Société (facultatif)<input value={f.company} onChange={set('company')} autoComplete="organization" /></label>}
        <label>Email<input type="email" value={f.email} onChange={set('email')} autoComplete="email" /><Err k="email" /></label>
        <label>Téléphone {isT ? '' : '(facultatif)'}<input type="tel" value={f.phone} onChange={set('phone')} autoComplete="tel" placeholder="+216 …" /><Err k="phone" /></label>
        <label>Pays de résidence<input value={f.country} onChange={set('country')} /></label>
        <label>Mot de passe (10 caractères min.)<input type="password" value={f.password} onChange={set('password')} autoComplete="new-password" /><Err k="password" /></label>
        <button className="btn btn-primary" disabled={busy}>{busy ? 'Création…' : isT ? 'Créer mon compte transporteur' : 'Créer mon compte client'}</button>
        <p className="small">Déjà inscrit ? <Link to="/connexion">Se connecter</Link></p>
        <p className="small">Une même adresse email ne peut servir qu’à un seul type de compte.</p>
      </form>
    </div>
  );
}

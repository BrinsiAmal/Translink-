import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, useAuth } from '../auth.jsx';

const CONDITIONS = [
  'Photo de votre carte d’identité nationale (CIN), recto, lisible et non coupée.',
  'Photo de votre permis de conduire en cours de validité.',
  'Une photo de vous, visage visible et nette.',
  'Le nom de votre société (ou votre nom complet si vous êtes particulier).',
  'Le numéro de série / d’immatriculation de votre véhicule.',
  'Un numéro de téléphone joignable.',
  'Les informations doivent correspondre aux documents. Un faux document entraîne la suspension du compte.',
  'Formats acceptés : JPG, PNG ou WebP, 5 Mo maximum par fichier.',
];

export default function Verification() {
  const { refresh } = useAuth();
  const [info, setInfo] = useState(null);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const load = () => api('/api/transporteur/verification').then(setInfo).catch((e) => setErr(e.message));
  useEffect(() => { load(); refresh(); }, []);

  const submit = async (e) => {
    e.preventDefault(); setErr(''); setBusy(true);
    try { await api('/api/transporteur/verification', 'POST', new FormData(e.target)); await load(); await refresh(); }
    catch (x) { setErr(x.message); } finally { setBusy(false); }
  };

  if (!info) return <p className="center">Chargement…</p>;
  const canSubmit = info.status === 'none' || info.status === 'rejected';

  return (
    <div className="wrap narrow" style={{ maxWidth: 680 }}>
      <p><Link to="/espace">← Mon espace</Link></p>
      <h1>Obtenir le badge « Profil vérifié »</h1>

      {info.status === 'approved' && <div className="ok">✓ Votre profil est vérifié. Le badge s’affiche sur votre profil et dans vos conversations.</div>}
      {info.status === 'pending' && <div className="info">Votre dossier est en cours de vérification par l’équipe TransLink.</div>}
      {info.status === 'rejected' && <div className="alert">Dossier refusé : {info.reason}. Vous pouvez le corriger et le renvoyer.</div>}

      <div className="card" style={{ margin: '16px 0' }}>
        <h3>Conditions</h3>
        <ul className="conds">{CONDITIONS.map((c) => <li key={c}>{c}</li>)}</ul>
        <p className="small">Vos documents ne sont vus que par l’équipe de vérification et ne sont jamais affichés publiquement.</p>
      </div>

      {canSubmit && (
        <form className="card form" onSubmit={submit}>
          {err && <div className="alert" role="alert">{err}</div>}
          <label>Nom de la société<input name="companyName" required minLength={2} defaultValue={info.companyName} /></label>
          <label>Numéro de série / immatriculation du véhicule<input name="carSerial" required defaultValue={info.carSerial} placeholder="Ex. 123 TUN 4567" /></label>
          <label>Numéro de téléphone<input name="phone" type="tel" required defaultValue={info.phone} placeholder="+216 …" /></label>
          <label>Photo de la CIN<input name="cin" type="file" accept="image/jpeg,image/png,image/webp" required /></label>
          <label>Photo du permis de conduire<input name="permis" type="file" accept="image/jpeg,image/png,image/webp" required /></label>
          <label>Votre photo<input name="photo" type="file" accept="image/jpeg,image/png,image/webp" required /></label>
          <label className="check"><input type="checkbox" required /> Je certifie que ces informations sont exactes et j’accepte leur traitement pour la vérification.</label>
          <button className="btn btn-primary" disabled={busy}>{busy ? 'Envoi…' : 'Envoyer mon dossier'}</button>
        </form>
      )}
    </div>
  );
}

import { useEffect, useState } from 'react';
import { api } from '../auth.jsx';

const TABS = [['pending', 'À vérifier'], ['approved', 'Validés'], ['rejected', 'Refusés']];

export default function Admin() {
  const [status, setStatus] = useState('pending');
  const [items, setItems] = useState([]);
  const [reason, setReason] = useState({});
  const [err, setErr] = useState('');
  const load = () => api('/api/admin/verifications?status=' + status).then((d) => setItems(d.items)).catch((e) => setErr(e.message));
  useEffect(() => { load(); }, [status]);

  const decide = async (id, decision) => {
    setErr('');
    try { await api('/api/admin/verifications/' + id, 'POST', { decision, reason: reason[id] || '' }); load(); }
    catch (e) { setErr(e.message); }
  };

  return (
    <div className="wrap section">
      <p className="eyebrow dark">Administration</p>
      <h1>Vérification des transporteurs</h1>
      <div className="tabs">{TABS.map(([k, l]) => <button key={k} className={'pill' + (status === k ? ' pill-on' : '')} onClick={() => setStatus(k)}>{l}</button>)}</div>
      {err && <div className="alert" role="alert" style={{ marginTop: 14 }}>{err}</div>}
      {items.length === 0 && <p className="card empty" style={{ marginTop: 18 }}>Aucun dossier.</p>}
      {items.map((v) => (
        <article className="card" key={v.id} style={{ marginTop: 18 }}>
          <h3>{v.companyName} <span className="small">— {v.name} · {v.email}</span></h3>
          <p className="small">Tél : {v.phone} · Véhicule : <strong>{v.carSerial}</strong> · Envoyé le {new Date(v.submittedAt).toLocaleDateString('fr-FR')}</p>
          <div className="docs">
            {[['cin', 'CIN'], ['permis', 'Permis'], ['photo', 'Photo']].map(([k, l]) => {
              const url = `/api/admin/verifications/${v.id}/files/${k}`;
              return <a key={k} href={url} target="_blank" rel="noreferrer"><img src={url} alt={l} /><span className="small">{l}</span></a>;
            })}
          </div>
          {status === 'pending' && (
            <div className="row" style={{ marginTop: 14 }}>
              <button className="btn btn-primary" onClick={() => decide(v.id, 'approve')}>Approuver (badge)</button>
              <input style={{ flex: 1, minWidth: 180 }} placeholder="Motif du refus" aria-label="Motif du refus" value={reason[v.id] || ''} onChange={(e) => setReason({ ...reason, [v.id]: e.target.value })} />
              <button className="btn btn-outline" onClick={() => decide(v.id, 'reject')}>Refuser</button>
            </div>
          )}
          {status === 'rejected' && <p className="small">Motif : {v.reason}</p>}
        </article>
      ))}
    </div>
  );
}

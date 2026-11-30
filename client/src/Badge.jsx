export default function Badge({ verified }) {
  return verified ? <span className="badge-ok" title="Profil vérifié par TransLink">✓ Profil vérifié</span> : null;
}

import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { api } from '../auth.jsx';
import Badge from '../Badge.jsx';

export default function Messages() {
  const { id } = useParams();
  const [convos, setConvos] = useState([]);
  const [thread, setThread] = useState({ messages: [], other: null, me: null });
  const [text, setText] = useState('');
  const [err, setErr] = useState('');
  const bottom = useRef(null);

  useEffect(() => {
    const load = () => api('/api/conversations').then((d) => setConvos(d.conversations)).catch(() => {});
    load();
    const t = setInterval(load, 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!id) return setThread({ messages: [], other: null, me: null });
    let on = true;
    const load = () => api(`/api/conversations/${id}/messages`).then((d) => on && setThread(d)).catch((e) => on && setErr(e.message));
    load();
    const t = setInterval(load, 3000); // rafraîchissement automatique
    return () => { on = false; clearInterval(t); };
  }, [id]);

  useEffect(() => { bottom.current?.scrollIntoView({ block: 'end' }); }, [thread.messages.length]);

  const send = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;
    setErr('');
    try {
      const d = await api(`/api/conversations/${id}/messages`, 'POST', { text });
      setThread((t) => ({ ...t, messages: [...t.messages, d.message] }));
      setText('');
    } catch (x) { setErr(x.message); }
  };

  return (
    <div className="wrap section">
      <h1>Messages</h1>
      <div className={'chat' + (id ? ' has-thread' : '')}>
        <aside className="chat-list" aria-label="Conversations">
          {convos.length === 0 && <p className="small pad">Aucune conversation. Un client peut contacter un transporteur depuis la page <Link to="/transporteurs">Transporteurs</Link>.</p>}
          {convos.map((c) => (
            <Link key={c.id} to={`/messages/${c.id}`} className={'convo' + (c.id === id ? ' on' : '')}>
              <strong>{c.other?.company || c.other?.name}</strong>
              <span className="small ellip">{c.last || 'Nouvelle conversation'}</span>
              {c.unread > 0 && <span className="count">{c.unread}</span>}
            </Link>
          ))}
        </aside>
        <section className="chat-main">
          {!id ? <p className="small pad">Sélectionnez une conversation.</p> : (
            <>
              <div className="chat-head">
                <Link to="/messages" className="back">←</Link>
                <strong>{thread.other?.company || thread.other?.name}</strong> <Badge verified={thread.other?.verified} />
              </div>
              <div className="chat-msgs" aria-live="polite">
                {thread.messages.map((m) => (
                  <div key={m.id} className={'bubble' + (m.senderId === thread.me ? ' mine' : '')}>
                    {m.text}
                    <time>{new Date(m.createdAt).toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' })}</time>
                  </div>
                ))}
                <div ref={bottom} />
              </div>
              {err && <div className="alert" role="alert">{err}</div>}
              <form className="chat-form" onSubmit={send}>
                <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1000} placeholder="Écrire un message…" aria-label="Votre message" />
                <button className="btn btn-primary">Envoyer</button>
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

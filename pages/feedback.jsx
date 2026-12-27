import { useState } from 'react';
import { getUserFromReq } from '../lib/auth';
import { api, useApi } from '../lib/apiClient';
import { useToast } from '../components/toast';
import { Bug, Lightbulb, MessageSquare, Send, ShieldCheck } from 'lucide-react';
import { date } from '../components/controls';
export async function getServerSideProps({ req }) {
  const user = await getUserFromReq(req);
  return user ? { props: { user } } : { redirect: { destination: '/login', permanent: false } };
}
const roles = { director: 'Direction', teacher: 'Professeur', student: 'Étudiant', receptionist: 'Réception' };
export default function Feedback({ user }) {
  const admin = user.role === 'super_admin';
  const { data, error, refresh } = useApi(admin ? '/api/feedback' : null);
  const [kind, choose] = useState('Bug'),
    [busy, wait] = useState(false),
    [status, filter] = useState('');
  const toast = useToast();
  async function submit(e) {
    e.preventDefault();
    const form = e.currentTarget;
    wait(true);
    try {
      await api('/api/feedback', { method: 'POST', json: { ...Object.fromEntries(new FormData(form)), kind } });
      form.reset();
      toast.success('Votre message a été transmis au super administrateur.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      wait(false);
    }
  }
  async function update(id, state) {
    try {
      await api('/api/feedback', { method: 'PATCH', json: { id, state } });
      await refresh();
    } catch (e) {
      toast.error(e.message);
    }
  }
  const states = ['Nouveau', 'En cours', 'Traité'];
  const rows = data?.filter((r) => !status || r.state === status);
  if (admin)
    return (
      <div className="space-y-4">
        <div className="panel flex flex-wrap items-center justify-between gap-3">
          <b>Réclamations et avis · {rows?.length || 0}</b>
          <select
            aria-label="Filtrer par statut"
            className="ctrl sm:!w-52"
            value={status}
            onChange={(e) => filter(e.target.value)}
          >
            <option value="">Tous les statuts</option>
            {states.map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        </div>
        {error ||
          (!rows
            ? 'Chargement…'
            : !rows.length
              ? 'Aucun retour dans cette catégorie.'
              : rows.map((r) => (
                  <article className="panel" key={r.id}>
                    <p className="kicker">
                      {r.kind} · {date(r.createdAt)}
                    </p>
                    <h3>{r.title}</h3>
                    <p className="whitespace-pre-wrap">{r.body}</p>
                    <div className="line mt-4">
                      <div className="flex-1">
                        <b>
                          {r.fullName} · {roles[r.role]}
                        </b>
                        <p>
                          {r.centerName} · {r.email}
                        </p>
                      </div>
                      <select
                        aria-label="Statut"
                        className="ctrl sm:!w-44"
                        value={r.state}
                        onChange={(e) => update(r.id, e.target.value)}
                      >
                        {states.map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                      </select>
                    </div>
                  </article>
                )))}
      </div>
    );
  return (
    <form onSubmit={submit} className="panel mx-auto max-w-2xl space-y-5">
      <h3>Comment pouvons-nous améliorer Classio ?</h3>
      <div className="flex gap-2 flex-wrap">
        {[
          ['Bug', Bug],
          ['Suggestion', Lightbulb],
          ['Avis', MessageSquare],
        ].map(([v, Icon]) => (
          <button
            key={v}
            type="button"
            aria-pressed={v === kind}
            className={v === kind ? 'action' : 'soft'}
            onClick={() => choose(v)}
          >
            <Icon size={17} />
            {v}
          </button>
        ))}
      </div>
      <label className="block">
        Objet
        <input className="ctrl mt-1" name="title" required maxLength={140} />
      </label>
      <label className="block">
        Description
        <textarea
          className="ctrl mt-1"
          name="body"
          required
          rows={6}
          maxLength={4000}
          placeholder={
            kind === 'Bug'
              ? 'Sur quelle page ? Qu’avez-vous fait et que s’est-il passé ?'
              : 'Partagez votre expérience ou votre idée…'
          }
        />
      </label>
      <p className="flex gap-2 p-3 rounded-xl bg-forest-50 text-forest-900 text-sm">
        <ShieldCheck className="shrink-0" size={20} />
        Seul le super administrateur pourra lire votre message et voir votre identité. Ne communiquez aucun mot de
        passe.
      </p>
      <button disabled={busy} className="action">
        <Send size={16} />
        Envoyer
      </button>
    </form>
  );
}
Feedback.shell = { title: 'Bugs et avis' };

import { useState } from 'react';
import { useRouter } from 'next/router';
import { getUserFromReq } from '../lib/auth';
import { channels, stages } from '../lib/growth';
import { useApi } from '../lib/apiClient';
import { dh, quote } from '../lib/money';
import { fields, ContactInfo, Metrics } from '../components/growth';
import { Tabs, useSend } from '../components/v9';
import { Modal } from '../components/ui';
import { useToast } from '../components/toast';
import { Plus, Phone, CalendarDays, GraduationCap } from 'lucide-react';
export async function getServerSideProps({ req }) {
  const user = await getUserFromReq(req);
  return !user
    ? { redirect: { destination: '/login', permanent: false } }
    : ['director', 'receptionist'].includes(user.role)
      ? { props: { user } }
      : { notFound: true };
}
const stamp = (s) => new Date(s.replace(' ', 'T') + 'Z');
const date = (s) => stamp(s).toLocaleString('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });
const titles = {
  create: 'Nouveau prospect',
  edit: 'Modifier la fiche',
  contact: 'Ajouter un échange',
  follow: 'Planifier une relance',
  offer: 'Proposer une formation',
  convert: 'Inscrire le prospect',
  done: 'Clôturer la relance',
};
export default function CRM({ user }) {
  const router = useRouter(),
    toast = useToast();
  const { data: d, error, refresh } = useApi('/api/crm'),
    { send, busy } = useSend('/api/crm', refresh);
  const [tab, select] = useState(0),
    [q, search] = useState(''),
    [stage, filter] = useState(''),
    [channel, source] = useState(''),
    [v, set] = useState({});
  if (!d) return error || 'Chargement…';
  const p = d.list.find((x) => x.id === +router.query.id);
  function view(id) {
    set({});
    router.replace(id ? '/crm?id=' + id : '/crm', undefined, { shallow: true, scroll: false });
  }
  const action = v.action,
    f = fields(v, set),
    course = d.courses.find((x) => x.id === +v.courseId);
  const name = (x) => d.courses.find((y) => y.id === x.courseId)?.name;
  const follow = d.history.filter((x) => x.dueAt && !x.done).sort((a, b) => a.dueAt.localeCompare(b.dueAt));
  const list = d.list.filter(
    (x) =>
      (!stage || x.stage === stage) &&
      (!channel || x.channel === channel) &&
      [x.fullName, x.email, x.phone, x.owner, name(x), x.needs]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase()),
  );
  const won = d.channels.reduce((n, x) => n + x.won, 0);
  function submit(e) {
    e.preventDefault();
    send({ ...v, dueAt: v.dueAt ? new Date(v.dueAt).toISOString() : undefined }, null, (r) => {
      if (r.failed) toast.error('Proposition enregistrée, mais l’envoi a échoué.');
      else toast.success(r.enrollmentId ? 'Inscription enregistrée · #' + r.enrollmentId : 'Enregistré');
      set({});
      if (action === 'create') view(r.id);
    });
  }
  const details = action === 'edit' || action === 'create';
  return (
    <div className="study8 space-y-5">
      <div className="heading8">
        <small>CRM commercial</small>
        <h1>Prospects et relances</h1>
        <p>Retrouvez les demandes du centre, les échanges et les inscriptions.</p>
      </div>
      <Metrics
        items={[
          ['Prospects', d.list.length],
          ['Relances à traiter', follow.filter((h) => stamp(h.dueAt) <= new Date()).length],
          ['Inscriptions acceptées', won],
        ]}
      />
      <div className="line10">
        <Tabs
          items={['Prospects', 'Relances (' + follow.length + ')', 'Conversion par canal']}
          value={tab}
          onChange={select}
        />
        <button className="action" onClick={() => set({ action: 'create', channel: 'Accueil' })}>
          <Plus size={16} />
          Nouveau prospect
        </button>
      </div>
      <section className="panel">
        {tab === 0 ? (
          <>
            <div className="grid gap-2 md:grid-cols-3">
              <input
                type="search"
                aria-label="Rechercher"
                placeholder="Nom, formation, téléphone…"
                value={q}
                onChange={(e) => search(e.target.value)}
              />
              <select aria-label="Étape" value={stage} onChange={(e) => filter(e.target.value)}>
                <option value="">Toutes les étapes</option>
                {[...stages, 'Inscription'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
              <select aria-label="Canal" value={channel} onChange={(e) => source(e.target.value)}>
                <option value="">Tous les canaux</option>
                {channels.map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </div>
            {!list.length && <p className="mt-4">Aucun prospect trouvé.</p>}
            {list.map((x) => (
              <button key={x.id} className="line10" onClick={() => view(x.id)}>
                <div>
                  <strong>{x.fullName}</strong>
                  <small>
                    {x.email || x.phone} · {x.channel}
                  </small>
                </div>
                <div>
                  {name(x) || 'À orienter'}
                  <small>{x.owner || 'Non affecté'}</small>
                </div>
                <span className="badge10">{x.enrollmentState || x.stage} →</span>
              </button>
            ))}
          </>
        ) : tab === 1 ? (
          <>
            {!follow.length && 'Aucune relance en attente.'}
            {follow.map((h) => (
              <button className="line10" key={h.id} onClick={() => view(h.prospectId)}>
                <div>
                  <strong>{d.list.find((x) => x.id === h.prospectId)?.fullName}</strong>
                  <small>{h.note}</small>
                </div>
                <span className={stamp(h.dueAt) < new Date() ? 'text-amber-800' : 'badge10'}>
                  {date(h.dueAt)}
                </span>
              </button>
            ))}
          </>
        ) : (
          <>
            <p className="note8">
              Taux de conversion par canal d’origine · inscriptions acceptées au moins une fois sur le nombre
              total de prospects.
            </p>
            {d.channels.map((x) => (
              <div className="line10" key={x.key}>
                <strong>{x.key}</strong>
                <span>
                  {x.won} / {x.count} · {x.rate} %
                </span>
                <progress value={x.rate} max="100" />
              </div>
            ))}
          </>
        )}
      </section>
      <Modal
        open={!!p || !!action}
        onClose={() => (action ? set({}) : view())}
        title={titles[action] || p?.fullName}
        size="lg"
      >
        {action ? (
          <form className="study8 space-y-4" onSubmit={submit}>
            {p && (
              <p className="note8">
                {p.fullName} · {p.email || p.phone}
              </p>
            )}
            {details && (
              <>
                <ContactInfo field={f} />
                {action === 'create' ? (
                  f('channel', 'Canal d’origine', channels)
                ) : (
                  <>
                    {f('stage', 'Étape', stages)}
                    {f('assignee', 'Responsable', {
                      items: d.team.map((t) => ({ ...t, label: t.fullName })),
                    })}
                  </>
                )}
              </>
            )}
            {(details || ['convert', 'offer'].includes(action)) &&
              f('courseId', 'Formation', { items: d.courses })}
            {action === 'contact' &&
              f('kind', 'Type de contact', ['Appel', 'Email', 'Rencontre', 'Réseau social', 'Note'])}
            {action === 'follow' &&
              f('dueAt', 'Date et heure locale du rappel', { type: 'datetime-local', required: true })}
            {['offer', 'done', 'follow', 'contact'].includes(action) &&
              f(
                'note',
                action === 'offer'
                  ? 'Précisions'
                  : action === 'follow'
                    ? 'Objet de la relance'
                    : 'Compte rendu',
                { area: true, required: action !== 'offer', maxLength: action === 'follow' ? 500 : 1500 },
              )}
            {action === 'offer' && (
              <>
                {course && (
                  <p>
                    {course.mode} · {course.hours} h · {dh(quote(course).total)}
                  </p>
                )}
                {d.smtp && p?.email ? (
                  f('send', 'Envoyer également cette proposition par email', { check: true })
                ) : (
                  <p>
                    Enregistrement dans l’historique uniquement. Un email et un serveur SMTP sont nécessaires
                    pour envoyer la proposition.
                  </p>
                )}
              </>
            )}
            {action === 'convert' && (
              <>
                {course &&
                  f('cohortId', 'Groupe facultatif', {
                    items: d.groups
                      .filter((g) => g.courseId === course.id && g.occupied < g.capacity)
                      .map((g) => ({ ...g, label: g.name + ' · ' + g.occupied + '/' + g.capacity })),
                    placeholder: 'En attente de validation',
                  })}
                <p className="note8">
                  {v.cohortId
                    ? 'Le groupe choisi entraîne l’acceptation immédiate et la facturation si la formation est tarifée.'
                    : 'Sans groupe, la demande reste en attente. Si une inscription existe déjà, laissez le groupe et le code vides pour la rattacher.'}
                </p>
                {f('code', 'Réduction ou parrainage')}
                {f('password', 'Mot de passe provisoire pour un nouveau compte', {
                  type: 'password',
                  autoComplete: 'new-password',
                  placeholder: 'Laisser vide si le compte existe déjà',
                })}
                {f(
                  'confirm',
                  'J’ai vérifié l’identité et recueilli l’accord du prospect pour cette inscription.',
                  { check: true, required: true },
                )}
              </>
            )}
            <button
              className="action"
              disabled={busy || (['convert', 'offer'].includes(action) && !v.courseId)}
            >
              {action === 'convert' ? 'Confirmer l’inscription' : 'Enregistrer'}
            </button>
          </form>
        ) : (
          p && (
            <div className="study8 space-y-4">
              <div className="note8 space-y-2">
                <strong>
                  {p.enrollmentState || p.stage} · {p.channel} {p.campaign && ' / ' + p.campaign}
                </strong>
                <p>{[p.email, p.phone].filter(Boolean).join(' · ')}</p>
                <p>
                  {name(p) || 'Formation à définir'} · {p.owner || 'Non affecté'}
                </p>
                <p className="whitespace-pre-wrap">{p.needs}</p>
                {p.enrollmentId && <a href="/campus/enrollments">Inscription #{p.enrollmentId} →</a>}
              </div>
              <div className="actions10">
                <button className="soft" onClick={() => set({ action: 'contact', id: p.id, kind: 'Appel' })}>
                  <Phone size={16} />
                  Échange
                </button>
                {!p.enrollmentId && (
                  <>
                    <button
                      className="soft"
                      onClick={() => set({ ...p, action: 'edit', assignee: p.assignee || user.id })}
                    >
                      Modifier
                    </button>
                    <button className="soft" onClick={() => set({ action: 'follow', id: p.id })}>
                      <CalendarDays size={16} />
                      Relancer
                    </button>
                    <button
                      className="soft"
                      onClick={() => set({ id: p.id, action: 'offer', courseId: p.courseId })}
                    >
                      Proposer une formation
                    </button>
                    {p.email ? (
                      <button
                        className="action"
                        onClick={() => set({ id: p.id, action: 'convert', courseId: p.courseId })}
                      >
                        <GraduationCap size={17} />
                        Inscrire
                      </button>
                    ) : (
                      <p>Ajoutez un email avant l’inscription.</p>
                    )}
                  </>
                )}
              </div>
              <h2 className="font-bold">Historique et rappels</h2>
              {d.history
                .filter((h) => h.prospectId === p.id)
                .map((h) => (
                  <div className="line10" key={h.id}>
                    <div>
                      <strong>
                        {h.kind} {h.dueAt && ' · ' + date(h.dueAt)} {h.done && ' ✓'}
                      </strong>
                      <p className="whitespace-pre-wrap">{h.note}</p>
                      <small>
                        {h.author || 'Site'} · {date(h.created)}
                      </small>
                    </div>
                    {h.dueAt && !h.done && (
                      <button
                        className="soft"
                        onClick={() => set({ id: p.id, action: 'done', historyId: h.id })}
                      >
                        Marquer comme traitée
                      </button>
                    )}
                  </div>
                ))}
            </div>
          )
        )}
      </Modal>
    </div>
  );
}
CRM.shell = { title: 'Prospects' };

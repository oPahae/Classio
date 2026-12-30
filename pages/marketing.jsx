import { useState, useEffect } from 'react';
import { requireRole } from '../lib/guard';
import { useApi } from '../lib/apiClient';
import { dh } from '../lib/money';
import { social } from '../lib/growth';
import { Tabs, useSend } from '../components/v9';
import { Metrics, fields, Copier } from '../components/growth';
import { Modal, ConfirmModal } from '../components/ui';
import { date } from '../components/controls';
import { Plus, Megaphone, Mail, Ticket } from 'lucide-react';
export const getServerSideProps = requireRole('director');
function Share({ m }) {
  const u = encodeURIComponent(m.link);
  const href = {
    Facebook: 'https://www.facebook.com/sharer/sharer.php?u=' + u,
    LinkedIn: 'https://www.linkedin.com/sharing/share-offsite/?url=' + u,
    X: 'https://twitter.com/intent/tweet?text=' + encodeURIComponent(m.body) + '&url=' + u,
  }[m.channel];
  return (
    <div className="note8 space-y-3">
      <a className="underline" target="_blank" rel="noreferrer" href={m.link}>
        {m.link}
      </a>
      <div className="actions10">
        <Copier value={m.link}>Copier le lien</Copier>
        <Copier value={m.body + '\n' + m.link}>Copier la publication</Copier>
        {href && (
          <a className="soft" href={href} target="_blank" rel="noreferrer">
            Partager sur {m.channel} ↗
          </a>
        )}
      </div>
      {m.publication ? (
        <p>Publication Facebook · {m.publication}</p>
      ) : (
        <p>Utilisez ce lien dans la publication ou la publicité pour suivre les demandes.</p>
      )}
    </div>
  );
}
export default function Marketing() {
  const { data: d, error, refresh } = useApi('/api/marketing'),
    { busy, send } = useSend('/api/marketing', refresh);
  const [tab, select] = useState(0),
    [v, set] = useState(null),
    [confirm, ask] = useState(null),
    [q, search] = useState('');
  const running = d?.campaigns.some((m) => ['En cours', 'Planifiée'].includes(m.status));
  useEffect(() => {
    if (running) {
      const t = setInterval(refresh, 10000);
      return () => clearInterval(t);
    }
  }, [running, refresh]);
  if (!d) return error || 'Chargement…';
  const f = fields(v, set),
    coupon = tab === 1;
  const list = (coupon ? d.coupons : d.campaigns).filter((m) =>
    [m.title, m.code, m.kind, m.fullName, m.channel, m.status]
      .join(' ')
      .toLowerCase()
      .includes(q.toLowerCase()),
  );
  const course = (m) =>
    d.courses.find((x) => x.id === m.courseId)?.name ||
    (m.courseId ? 'Formation inactive' : 'Toutes les formations');
  function create() {
    set({
      action: coupon ? 'coupon' : 'save',
      starts: d.today,
      ends: new Date(Date.parse(d.today) + 30 * 86400000).toISOString().slice(0, 10),
      channel: 'Facebook',
      audience: 'Tous',
      maxUses: 50,
      percentOff: 10,
      budget: 0,
    });
  }
  return (
    <div className="study8 space-y-5">
      <div className="heading8">
        <small>Marketing</small>
        <h1>Campagnes et réductions</h1>
        <p>Préparez vos publications et mesurez les inscriptions issues de chaque lien.</p>
      </div>
      <Metrics
        items={[
          ['Campagnes', d.campaigns.length],
          ['Abonnés email', d.subscribers],
          ['Parrainages validés', d.coupons.filter((k) => k.kind === 'Bonus').length],
        ]}
      />
      <div className="line10">
        <Tabs
          items={['Campagnes', 'Codes et parrainage']}
          value={tab}
          onChange={(i) => {
            select(i);
            search('');
          }}
        />
        <button className="action" onClick={create}>
          <Plus size={17} />
          {coupon ? 'Nouveau code' : 'Nouvelle campagne'}
        </button>
      </div>
      <input
        type="search"
        aria-label="Rechercher"
        value={q}
        onChange={(e) => search(e.target.value)}
        placeholder={
          coupon ? 'Rechercher un code ou un parrain…' : 'Rechercher un titre, un canal ou un statut…'
        }
      />
      {!list.length && <p className="note8">Aucun résultat.</p>}
      {coupon ? (
        <section className="panel">
          {list.map((k) => (
            <div className="line10" key={k.id}>
              <div>
                <strong className="flex items-center gap-2">
                  <Ticket size={18} />
                  {k.code} · {+k.percentOff} %
                </strong>
                <small>
                  {k.kind} · {k.fullName || course(k)} · {date(k.starts)} au {date(k.ends)}
                </small>
              </div>
              <span>
                {k.used} / {k.maxUses} ·{' '}
                {!k.enabled
                  ? 'Suspendu'
                  : k.ends < d.today
                    ? 'Expiré'
                    : k.starts > d.today
                      ? 'À venir'
                      : k.used >= k.maxUses
                        ? 'Épuisé'
                        : 'Actif'}
              </span>
              <div className="actions10">
                <Copier value={k.code}>Copier</Copier>
                <button
                  className="soft"
                  disabled={busy}
                  onClick={() => send({ action: 'toggle', id: k.id }, 'Code mis à jour')}
                >
                  {k.enabled ? 'Suspendre' : 'Réactiver'}
                </button>
              </div>
            </div>
          ))}
        </section>
      ) : (
        list.map((m) => (
          <article className="panel space-y-4" key={m.id}>
            <div className="line10">
              <div>
                <strong className="flex items-center gap-2">
                  {m.channel === 'Email' ? <Mail size={19} /> : <Megaphone size={19} />}
                  {m.title}
                </strong>
                <small>
                  {m.channel} · {course(m)} · {date(m.starts)} au {date(m.ends)}
                </small>
              </div>
              <span className="badge10">{m.status}</span>
            </div>
            <p className="whitespace-pre-wrap">{m.body}</p>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              {[
                ['Budget', dh(m.budget)],
                ['Visites', m.visits],
                ['Prospects', m.count || 0],
                ['Inscrits', (m.won || 0) + ' · ' + (m.rate || 0) + ' %'],
              ].map(([label, n]) => (
                <div key={label}>
                  <small>{label}</small>
                  <strong className="block text-emerald-900">{n}</strong>
                </div>
              ))}
            </div>
            {m.channel === 'Email' && (
              <p className="note8">
                {m.audience} · {m.targets} destinataire(s) · {m.sent} envoi(s) SMTP · {m.errors} échec(s)
                {!d.smtp && ' · SMTP non configuré'}
              </p>
            )}
            {m.status === 'Échec' && (
              <p>
                Vérifiez la publication et la configuration de la page Facebook avant de relancer une nouvelle
                campagne.
              </p>
            )}
            {m.status === 'Active' && <Share m={m} />}
            <div className="actions10">
              {m.status === 'Brouillon' && (
                <>
                  <button
                    className="soft"
                    onClick={() => set({ ...m, budget: m.budget / 100, action: 'save' })}
                  >
                    Modifier
                  </button>
                  <button
                    className="action"
                    onClick={() =>
                      ask({
                        action: 'launch',
                        id: m.id,
                        title: 'Lancer « ' + m.title + ' » ?',
                        message:
                          (m.starts > d.today
                            ? 'Activation prévue le ' + date(m.starts) + '. '
                            : 'Activation immédiate. ') +
                          (m.channel === 'Email'
                            ? 'Envoi aux abonnés correspondant à la cible choisie.'
                            : m.autoPost
                              ? 'Publication automatique sur la page Facebook du centre.'
                              : 'Le lien sera disponible pour diffusion manuelle. Aucun achat publicitaire automatique.'),
                      })
                    }
                  >
                    Lancer
                  </button>
                </>
              )}
              {!['Terminée', 'Arrêtée'].includes(m.status) && (
                <button
                  className="soft"
                  onClick={() =>
                    ask({
                      action: 'stop',
                      id: m.id,
                      title: 'Arrêter la campagne ?',
                      message:
                        'Le lien sera désactivé. Les publications et messages déjà transmis resteront visibles.',
                    })
                  }
                >
                  Arrêter
                </button>
              )}
            </div>
          </article>
        ))
      )}
      <Modal
        open={!!v}
        onClose={() => set(null)}
        title={coupon ? 'Créer une réduction' : 'Préparer une campagne'}
      >
        {v && (
          <form
            className="study8 space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              send(v, coupon ? 'Code créé' : 'Brouillon enregistré', () => set(null));
            }}
          >
            {coupon ? (
              <>
                {f('code', 'Code', { required: true, maxLength: 32, placeholder: 'RENTREE20' })}
                {f('percentOff', 'Réduction en %', {
                  type: 'number',
                  min: 1,
                  max: 99,
                  step: 0.01,
                  required: true,
                })}
                {f('maxUses', 'Nombre maximal d’étudiants', {
                  type: 'number',
                  required: true,
                  min: 1,
                  max: 1000000,
                })}
                <p className="note8">
                  Une utilisation par étudiant. La meilleure remise s’applique, sans cumul.
                </p>
              </>
            ) : (
              <>
                {f('title', 'Titre ou objet', { required: true, maxLength: 140 })}
                {f('channel', 'Canal', [...social, 'Email', 'Site web', 'Autre'])}
                {v.channel === 'Email' && (
                  <>
                    {f('audience', 'Abonnés ciblés', ['Tous', 'Prospects', 'Étudiants'])}
                    <p className="note8">Seules les adresses abonnées au centre seront utilisées.</p>
                  </>
                )}
                {v.channel === 'Facebook' &&
                  d.facebook &&
                  f('autoPost', 'Publier automatiquement sur la page du centre au lancement', {
                    check: true,
                  })}
                {f('body', 'Message de la campagne', { area: true, required: true, maxLength: 4000 })}
                {f('budget', 'Budget prévu en DH', { type: 'number', min: 0, step: 0.01 })}
              </>
            )}
            {f('courseId', 'Formation', { items: d.courses, placeholder: 'Toutes les formations' })}
            <div className="grid gap-3 sm:grid-cols-2">
              {f('starts', 'Début', { type: 'date', required: true })}
              {f('ends', 'Fin incluse', { type: 'date', required: true, min: v.starts })}
            </div>
            <button disabled={busy} className="action">
              {coupon ? 'Créer le code' : 'Enregistrer le brouillon'}
            </button>
          </form>
        )}
      </Modal>
      <ConfirmModal
        open={!!confirm}
        title={confirm?.title}
        message={confirm?.message}
        loading={busy}
        danger={confirm?.action === 'stop'}
        onClose={() => ask(null)}
        onConfirm={() => send(confirm, 'Campagne mise à jour', () => ask(null))}
      />
    </div>
  );
}
Marketing.shell = { title: 'Marketing' };

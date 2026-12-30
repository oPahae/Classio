import { useState } from 'react';
import Link from 'next/link';
import Head from 'next/head';
import { useApi } from '../lib/apiClient';
import { useSend } from '../components/v9';
import { fields, ContactInfo } from '../components/growth';
export function getServerSideProps({ query, res }) {
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'private, no-store');
  return {
    props: { c: String(query.c || ''), action: String(query.action || ''), token: String(query.token || '') },
  };
}
export default function Contact({ c, action, token }) {
  const { data: d, error } = useApi(action ? null : '/api/contact?c=' + encodeURIComponent(c));
  const [draft, set] = useState({}),
    [done, finish] = useState('');
  const { send, busy } = useSend('/api/contact');
  const m = d?.campaign,
    v = { ...draft, centerId: m?.centerId || draft.centerId, courseId: m?.courseId || draft.courseId },
    f = fields(v, (x) => set({ ...x, courseId: x.centerId === v.centerId ? x.courseId : '' }));
  const stop = action === 'stop';
  return (
    <main className="study8 mx-auto max-w-2xl space-y-5 p-5 py-10">
      <Head>
        <title>Classio · Contact</title>
      </Head>
      <Link href="/" className="font-bold text-emerald-900">
        ← Classio
      </Link>
      <div className="heading8">
        <small>{m?.center || 'Classio'}</small>
        <h1>{action ? 'Préférences email' : m?.title || 'Contacter un centre'}</h1>
        <p className="whitespace-pre-wrap">
          {m?.body || (!action ? 'Décrivez votre projet pour que le centre puisse vous conseiller.' : '')}
        </p>
      </div>
      {done ? (
        <p role="status" className="note8">
          {done}
        </p>
      ) : action ? (
        <button
          className="action"
          disabled={busy}
          onClick={() =>
            send({ action, token }, null, () =>
              finish(
                stop ? 'Vous êtes désabonné des offres de ce centre.' : 'Votre abonnement est confirmé.',
              ),
            )
          }
        >
          {stop ? 'Me désabonner' : 'Confirmer mon abonnement'}
        </button>
      ) : !d ? (
        <p>{error || 'Chargement…'}</p>
      ) : (
        <form
          className="panel space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            send({ ...v, c }, null, (r) =>
              finish(
                'Demande transmise au centre.' +
                  (r.confirmation
                    ? ' Consultez votre email pour confirmer votre abonnement.'
                    : v.marketing
                      ? ' Si vous ne recevez pas de confirmation, contactez le centre.'
                      : ''),
              ),
            );
          }}
        >
          {f('centerId', 'Centre *', {
            items: d.centers.map((x) => ({ ...x, label: [x.name, x.city].filter(Boolean).join(' · ') })),
            disabled: !!m,
          })}
          {v.centerId &&
            f('courseId', 'Formation', {
              items: d.courses.filter((x) => x.centerId === +v.centerId),
              disabled: !!m?.courseId,
              placeholder: 'Je souhaite être conseillé',
            })}
          <ContactInfo field={f} />
          {f('consent', 'J’accepte que le centre me contacte au sujet de cette demande. *', {
            check: true,
            required: true,
          })}
          {v.email &&
            d.smtp &&
            f('marketing', 'Je souhaite aussi recevoir les offres du centre par email.', { check: true })}
          <button disabled={busy || !v.centerId} className="action">
            Envoyer ma demande
          </button>
        </form>
      )}
      <Link href="/catalogue" className="soft">
        Catalogue des formations
      </Link>
    </main>
  );
}

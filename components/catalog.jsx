import { dh } from '../lib/money';
import { PricePreview } from './pricing';
import { useState } from 'react';
import { api, useApi } from '../lib/apiClient';
import { useToast } from './toast';
import { Modal } from './ui';
import { Pick, Slot } from './controls';
import Link from 'next/link';
export default function Catalog({ d, refresh }) {
  const { data, error } = useApi('/api/auth/register');
  const [id, set] = useState(''),
    [q, search] = useState(''),
    [offer, open] = useState(null),
    [time, prefer] = useState(''),
    [busy, wait] = useState(false);
  const [couponCode, code] = useState(''),
    [preview, show] = useState(null);
  const toast = useToast();
  const bound = d?.profile?.[0]?.centerId;
  const choices = [
    ...new Map(
      (data || [])
        .filter((c) => !bound || c.centerId === bound)
        .map((c) => [
          c.centerId,
          { id: c.centerId, label: [c.centerName, c.city].filter(Boolean).join(' · ') },
        ]),
    ).values(),
  ];
  const center = bound || id;
  const list = data?.filter(
    (c) =>
      c.centerId === +center &&
      [c.name, c.mode, c.levelText].join(' ').toLowerCase().includes(q.toLowerCase()),
  );
  async function apply() {
    wait(true);
    try {
      const result = await api('/api/campus', {
        method: 'POST',
        json: { k: 'enrollments', input: { courseId: offer.id, preference: time, couponCode } },
      });
      await refresh();
      open(null);
      toast.success('Demande envoyée à votre centre.');
      if (result.failed) toast.info('Email non envoyé.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="space-y-5">
      <div className="hero">
        <p>Catalogue</p>
        <h1>Choisir une formation</h1>
        {!d && (
          <Link href="/contact" className="soft">
            Contacter un centre
          </Link>
        )}
      </div>
      {error ||
        (!data ? (
          'Chargement…'
        ) : (
          <>
            <div className="panel grid gap-4 md:grid-cols-2">
              <div>
                <p className="kicker">1 · Centre</p>
                <Pick
                  value={center}
                  items={choices}
                  onChange={(v) => {
                    set(v);
                    search('');
                  }}
                  disabled={!!bound}
                  placeholder={bound ? d.centers[0]?.name : 'Choisir un centre'}
                />
              </div>
              {center && (
                <div>
                  <p className="kicker">2 · Formation</p>
                  <input
                    className="ctrl"
                    placeholder="Rechercher par nom, niveau ou formule"
                    value={q}
                    onChange={(e) => search(e.target.value)}
                  />
                </div>
              )}
            </div>
            {(!choices.length || (center && !list.length)) && <p>Aucune formation disponible.</p>}
            <div className="grid gap-4 md:grid-cols-2">
              {list.map((c) => {
                const state = d?.enrollments.find(
                  (e) => e.courseId === c.id && ['Acceptée', 'En attente'].includes(e.state),
                )?.state;
                return (
                  <article className="panel space-y-3" key={c.id}>
                    <p className="kicker">{[c.levelText, c.mode].filter(Boolean).join(' · ')}</p>
                    <h2 className="text-xl font-bold">{c.name}</h2>
                    <PricePreview r={c} />
                    <p>{c.description}</p>
                    <p className="text-sm">
                      {[c.hours && Number(c.hours) + ' h', c.duration].filter(Boolean).join(' · ')}
                    </p>
                    <p className="text-sm">{c.program}</p>
                    {!d ? (
                      <Link className="action" href="/register">
                        Créer mon compte
                      </Link>
                    ) : state ? (
                      <Link className="soft inline-block" href="/campus/enrollments">
                        {state} →
                      </Link>
                    ) : (
                      <button
                        className="action"
                        onClick={() => {
                          open(c);
                          code('');
                          show(null);
                          prefer('');
                        }}
                      >
                        Demander une inscription
                      </button>
                    )}
                  </article>
                );
              })}
            </div>
          </>
        ))}
      <Modal open={!!offer} title={offer?.name} onClose={() => open(null)}>
        {offer && (
          <div className="space-y-4">
            <p>
              {offer.centerName} · {offer.mode}
            </p>
            {!bound && (
              <p className="rounded-xl bg-amber-50 p-3 text-sm">
                Cette première demande rattachera votre compte à ce centre. Vos inscriptions suivantes se
                feront dans le même centre.
              </p>
            )}
            <p className="kicker">Créneau souhaité</p>
            <Slot value={time} set={prefer} />
            <label className="block font-semibold">
              Code de réduction ou de parrainage
              <input
                className="mt-2 w-full rounded-xl border p-3"
                value={couponCode}
                disabled={busy}
                onChange={(e) => {
                  code(e.target.value);
                  show(null);
                }}
              />
            </label>
            {couponCode && (
              <button
                className="soft"
                disabled={busy}
                onClick={async () => {
                  wait(true);
                  try {
                    show(
                      await api('/api/offers', {
                        method: 'POST',
                        json: { action: 'preview', courseId: offer.id, code: couponCode },
                      }),
                    );
                  } catch (e) {
                    toast.error(e.message);
                  } finally {
                    wait(false);
                  }
                }}
              >
                Vérifier le code
              </button>
            )}
            {preview && (
              <p className="note8">
                Remise de {+preview.percent} % · Total estimé {dh(preview.total)}
              </p>
            )}
            <button className="action" disabled={busy} onClick={apply}>
              Envoyer ma demande
            </button>
          </div>
        )}
      </Modal>
    </div>
  );
}

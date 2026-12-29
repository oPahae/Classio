import { useRouter } from 'next/router';
import { useEffect, useRef, useState } from 'react';
import { getUserFromReq } from '../lib/auth';
import { useApi } from '../lib/apiClient';
import { useSend, Selection, Field9 } from '../components/v9';
import { Modal, ConfirmModal } from '../components/ui';
import { date } from '../components/controls';
import { Award, Printer } from 'lucide-react';
export async function getServerSideProps({ req }) {
  const user = await getUserFromReq(req);
  return ['director', 'student'].includes(user?.role) ? { props: { user } } : { notFound: true };
}
function Pen({ name, label }) {
  const ref = useRef(),
    [image, set] = useState('');
  const point = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    return [((e.clientX - r.left) * 600) / r.width, ((e.clientY - r.top) * 170) / r.height];
  };
  return (
    <div>
      <b>{label}</b>
      <canvas
        ref={ref}
        className="bg-white w-full border rounded-xl"
        width={600}
        height={170}
        style={{ touchAction: 'none', cursor: 'crosshair' }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          const c = e.currentTarget.getContext('2d');
          c.lineWidth = 3;
          c.strokeStyle = '#123748';
          c.lineCap = 'round';
          c.beginPath();
          c.moveTo(...point(e));
        }}
        onPointerMove={(e) => {
          if (!e.currentTarget.hasPointerCapture(e.pointerId)) return;
          const c = e.currentTarget.getContext('2d');
          c.lineTo(...point(e));
          c.stroke();
          e.currentTarget.dataset.ink = 'yes';
        }}
        onPointerUp={(e) => {
          if (e.currentTarget.dataset.ink) set(e.currentTarget.toDataURL());
        }}
      />
      <input type="hidden" name={name} value={image} />
      <button
        className="soft"
        type="button"
        onClick={() => {
          ref.current.width = 600;
          delete ref.current.dataset.ink;
          set('');
        }}
      >
        Effacer
      </button>
    </div>
  );
}
function Document({ id, close }) {
  const { data: x, error } = useApi('/api/certificates?id=' + id);
  return (
    <div className="study8 space-y-4">
      <div className="row8 print:hidden">
        <button className="soft" onClick={close}>
          ← Certificats
        </button>
        {x && (
          <button className="action" onClick={() => window.print()}>
            <Printer size={16} />
            Imprimer / PDF
          </button>
        )}
      </div>
      {x ? (
        <>
          <style>{'@page {size: A4 landscape; margin: 10mm;}'}</style>
          <article className="award9">
            <div className="seal9">
              <Award size={44} />
            </div>
            <p className="kicker">
              {x.center}
              {x.city && !x.center.includes(x.city) ? ' · ' + x.city : ''}
            </p>
            <h1>Certificat de fin de formation</h1>
            <p>La direction atteste que</p>
            <h2>{x.name}</h2>
            <p>a suivi la formation</p>
            <h3>{x.course}</h3>
            <p>
              {x.language} · Niveau {x.level} · {x.hours} heures
            </p>
            <p>Délivré le {date(x.issued)}</p>
            <footer>
              {[
                [x.director, x.signature],
                [x.teacher, x.second],
              ]
                .filter((a) => a[1])
                .map(([label, src], i) => (
                  <div key={i}>
                    <img src={src} alt="Signature" />
                    <b>{label}</b>
                  </div>
                ))}
              <a href={x.url} target="_blank" rel="noreferrer">
                <img className="qr9" alt="QR de vérification" src={x.qr} />
                Vérifier le certificat
              </a>
            </footer>
            <small>Référence · {x.code.slice(0, 12).toUpperCase()}</small>
          </article>
          <p className="print:hidden">Vérification publique · {x.url}</p>
        </>
      ) : (
        <p>{error || 'Chargement…'}</p>
      )}
    </div>
  );
}
export default function Certificates({ user }) {
  const { data: d, error, refresh } = useApi('/api/certificates'),
    { send, busy } = useSend('/api/certificates', refresh);
  const [draft, set] = useState(null),
    [rev, ask] = useState(null),
    [doc, view] = useState(null),
    [filter, search] = useState(''),
    [two, add] = useState(false);
  const director = user.role === 'director';
  const router = useRouter(),
    sid = director ? Number(router.query.student) : 0,
    opened = useRef(null);
  const eligible = d?.eligible.filter((x) => !sid || x.studentId === sid) || [];
  const student = eligible[0]?.fullName || d?.awards.find((x) => x.studentId === sid)?.name;
  useEffect(() => {
    if (!sid || !d || opened.current === router.asPath) return;
    opened.current = router.asPath;
    const chosen = eligible.find((x) => x.id === Number(router.query.enrollment));
    if (chosen) {
      add(false);
      set(chosen);
    }
  }, [sid, d, router.asPath]);
  const awards = d?.awards.filter((a) => !sid || a.studentId === sid) || [];
  if (doc)
    return (
      <Document
        id={doc}
        close={() => {
          view(null);
          refresh();
        }}
      />
    );
  if (!d) return <p>{error || 'Chargement…'}</p>;
  return (
    <div className="study8 space-y-5">
      <header className="heading8">
        <small>Fin de formation</small>
        <h1>{director ? 'Certificats numériques' : 'Mes certificats'}</h1>
        <p>Le QR code permet au destinataire de vérifier le document.</p>
      </header>
      {!!sid && (
        <div className="note8 row8">
          <b>Étudiant · {student || 'Inscription indisponible'}</b>
          <button
            className="soft"
            onClick={() => {
              opened.current = null;
              router.replace('/certificates');
            }}
          >
            Afficher tout
          </button>
        </div>
      )}
      {director && (
        <section className="panel">
          <h2>Émettre un certificat</h2>
          {eligible.length ? (
            <Selection
              label="Inscription terminée"
              rows={eligible.map((r) => ({
                id: r.id,
                label: r.fullName + ' · ' + r.course + ' · ' + (r.groupName || '') + ' #' + r.id,
              }))}
              selected={draft?.id}
              onChange={(id) => {
                add(false);
                set(d.eligible.find((r) => r.id === id));
              }}
            />
          ) : (
            <p>Aucune inscription terminée en attente de certificat.</p>
          )}
        </section>
      )}
      <section className="panel space-y-4">
        <h2>Documents émis</h2>
        {director && (
          <input
            placeholder="Rechercher un étudiant ou une formation"
            value={filter}
            onChange={(e) => search(e.target.value)}
          />
        )}
        {!awards.length && <p>Aucun certificat émis.</p>}
        {awards
          .filter((a) => (a.name + ' ' + a.course).toLowerCase().includes(filter.toLowerCase()))
          .map((a) => (
            <div key={a.id} className="item8 row8">
              <div>
                <b>
                  {a.name} · {a.course}
                </b>
                <p>{date(a.issued)}</p>
              </div>
              {a.revoked ? (
                <strong>Révoqué</strong>
              ) : (
                <div className="row8">
                  <button className="action" onClick={() => view(a.id)}>
                    Consulter
                  </button>
                  {director && (
                    <button className="soft" onClick={() => ask(a.id)}>
                      Révoquer
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
      </section>
      {draft && (
        <Modal open onClose={() => set(null)} title="Nouveau certificat">
          <form
            className="study8 space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              send(
                {
                  ...Object.fromEntries(new FormData(e.currentTarget)),
                  action: 'issue',
                  enrollmentId: draft.id,
                },
                'Certificat émis',
                () => set(null),
              );
            }}
          >
            <div className="note8">
              {draft.fullName} · {draft.course} · {draft.hours} h
            </div>
            <Field9 required label="Langue" name="language" />
            <Field9 required label="Niveau" name="level" defaultValue={draft.levelText || ''} />
            <Field9 label="Nom du signataire" name="director" defaultValue={user.fullName} required />
            <Pen label="Signature de la direction" name="signature" />
            <button type="button" className="soft" onClick={() => add(!two)}>
              {two ? 'Retirer le deuxième signataire' : '+ Deuxième signature'}
            </button>
            {two && (
              <>
                <Field9
                  label="Deuxième signataire"
                  name="teacher"
                  required
                  defaultValue={draft.teacher || ''}
                />
                <input type="hidden" name="two" value="yes" />
                <Pen name="second" label="Deuxième signature" />
              </>
            )}
            <p>
              Chaque signataire signe lui-même dans le cadre. Le QR rend accessibles le nom, la formation, la
              langue, le niveau, le volume horaire, le centre et la date.
            </p>
            <button disabled={busy} className="action">
              Émettre le certificat
            </button>
          </form>
        </Modal>
      )}
      <ConfirmModal
        open={!!rev}
        title="Révoquer ce certificat ?"
        message="Le QR indiquera définitivement la révocation. Vous pourrez émettre un nouveau document."
        onClose={() => ask(null)}
        onConfirm={() => send({ action: 'revoke', id: rev }, 'Certificat révoqué', () => ask(null))}
      />
    </div>
  );
}
Certificates.shell = { title: 'Certificats' };

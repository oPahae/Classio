import { useRouter } from 'next/router';
import { useToast } from '../components/toast';
import { useRef } from 'react';
import { useState, useEffect } from 'react';
import { family } from '../lib/family';
import { api, useApi } from '../lib/apiClient';
import { dh } from '../lib/money';
import { date } from '../components/controls';
import { Selection, choose, Tabs, Letters, useSend } from '../components/v9';
export async function getServerSideProps({ req, res }) {
  res.setHeader('Cache-Control', 'private, no-store');
  const parent = await family(req);
  return parent
    ? { props: { parent, user: { role: 'parent', id: 'parent-' + parent.id, fullName: parent.name } } }
    : { redirect: { destination: '/login', permanent: false } };
}
export default function Family({ parent }) {
  const [id, set] = useState('');
  const router = useRouter(),
    toast = useToast(),
    last = useRef(null);
  const tab = /^[0-4]$/.test(router.query.tab) ? Number(router.query.tab) : 0;
  const { data: d, loading, error, refresh } = useApi('/api/family?child=' + id),
    { send } = useSend('/api/family', refresh);
  useEffect(() => {
    if (!d) return;
    window.dispatchEvent(
      new CustomEvent('family:badge', { detail: d.letters.filter((l) => !l.opened).length }),
    );
    const first = d.letters[0];
    if (last.current !== null && first && first.id > last.current && !first.opened)
      toast.info(first.subject, () => router.push('/family?tab=4'));
    last.current = first?.id || 0;
  }, [d]);
  useEffect(() => {
    const sync = () => {
      if (!document.hidden) refresh();
    };
    const timer = setInterval(sync, 60000);
    window.addEventListener('focus', sync);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', sync);
    };
  }, [refresh]);
  if (error)
    return (
      <p>
        {error} <a href="/family">Actualiser</a>
      </p>
    );
  if (!d || loading) return <p>Chargement…</p>;
  const messages = <Letters rows={d.letters} open={(id) => send({ action: 'read', id })} />;
  const rows = [d.attendance, d.results, d.homework, d.bills][tab];
  const fields = [
    (x) => (
      <>
        <b>
          {x.name} · {date(x.dayDate)} à {x.starts}
        </b>
        <span className="note8">{x.state}</span>
      </>
    ),
    (x) => (
      <>
        <div>
          <b>
            {x.course} · {x.name}
          </b>
          <p>
            {date(x.dayDate)} · {x.note}
          </p>
        </div>
        <strong>
          {+x.score} / {+x.scale}
        </strong>
      </>
    ),
    (x) => (
      <div>
        <b>
          {x.course} · {x.title}
        </b>
        <p>
          Pour le {date(x.dueDay)} · {x.submitted ? 'Copie déposée' : x.doneAt ? 'Fait' : 'À faire'}
        </p>
        <p>{x.instructions}</p>
        {x.feedback && (
          <p className="note8">
            {x.grade != null && x.grade + '/20 · '}
            {x.feedback}
          </p>
        )}
      </div>
    ),
    (x) => (
      <div className="w-full">
        <h3>
          {x.courseName} · Reste {dh(x.due)}
        </h3>
        {x.dues.map((y) => (
          <div className="row8 mt-3" key={y.id}>
            {date(y.dueDate)} · {dh(y.amount)}
            <b>{y.due ? (y.late ? 'En retard · ' : 'À payer · ') + dh(y.due) : 'Réglé'}</b>
          </div>
        ))}
      </div>
    ),
  ];
  return (
    <div className="study8 space-y-5">
      <header className="heading8">
        <small>{parent.center}</small>
        <h1>Bonjour {parent.name}</h1>
        <p>{d.children.length} enfant(s) associé(s)</p>
      </header>
      {d.children.length ? (
        <>
          <section className="panel space-y-4">
            <Selection
              label="Suivi de mon enfant"
              rows={choose(d.children, 'fullName')}
              selected={d.childId}
              onChange={set}
            />
            <strong>{['Présences', 'Résultats', 'Devoirs', 'Échéances', 'Messages'][tab]}</strong>
          </section>
          {tab === 4 ? (
            messages
          ) : (
            <section className="panel">
              {!rows.length && <p>Aucune donnée disponible.</p>}
              {rows.map((r, i) => (
                <div key={i} className="row8 item8">
                  {fields[tab](r)}
                </div>
              ))}
            </section>
          )}
        </>
      ) : (
        messages
      )}
    </div>
  );
}

Family.shell = { title: 'Espace parent' };

import Copy from '../components/copy';
import { useState } from 'react';
import { getUserFromReq } from '../lib/auth';
import { api, useApi } from '../lib/apiClient';
import { useLive } from '../lib/realtime';
import { useToast } from '../components/toast';
import { Modal, ConfirmModal, Spinner } from '../components/ui';
import { Pick, today, date, Person } from '../components/controls';
import { Plus, CalendarDays, CheckCircle, BookOpen } from 'lucide-react';
export async function getServerSideProps({ req }) {
  const user = await getUserFromReq(req);
  if (!user) return { redirect: { destination: '/login', permanent: false } };
  return ['student', 'teacher', 'director'].includes(user.role) ? { props: { user } } : { notFound: true };
}
const person = (r) => (
  <Person name={r.fullName} src={r.avatarMime ? '/api/files/avatar/' + (r.studentId || r.teacherId) : null} />
);
export default function Homework({ user }) {
  const { data, error, refresh } = useApi('/api/homework');
  useLive(refresh);
  const [draft, edit] = useState(null),
    [course, pickCourse] = useState(''),
    [filter, set] = useState(''),
    [mode, select] = useState('Tous'),
    [remove, ask] = useState(null),
    [busy, wait] = useState(false);
  const toast = useToast();
  const teacher = user.role === 'teacher',
    student = user.role === 'student';
  async function save(json) {
    wait(true);
    try {
      const r = await api('/api/homework', { method: 'POST', json });
      edit(null);
      ask(null);
      await refresh();
      toast.success('Devoir mis à jour.');
      if (r.failed) toast.info('Certains emails n’ont pas été envoyés.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      wait(false);
    }
  }
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <Spinner />;
  const courses = Array.from(
    new Map(data.groups.map((g) => [g.courseId, { id: g.courseId, label: g.course }])).values(),
  );
  const selectedCourse = draft?.courseId || data.groups.find((g) => g.id === draft?.cohortId)?.courseId;
  const groups = data.groups.map((g) => ({
    id: g.id,
    courseId: g.courseId,
    label: g.name + ' · ' + g.course,
  }));
  const done = (h) => !!h.roster[0]?.doneAt;
  const late = (h) => h.dueDay < today();
  const rows = data.items.filter(
    (h) =>
      (!course || groups.some((g) => g.id === h.cohortId && g.courseId === +course)) &&
      (!filter || h.cohortId === +filter) &&
      (mode === 'Tous' ||
        (mode === 'Faits'
          ? done(h)
          : mode === 'À faire'
            ? !done(h)
            : mode === 'À venir'
              ? !late(h)
              : late(h) && (!student || !done(h)))),
  );
  return (
    <div className="space-y-4">
      <section className="hero flex flex-wrap justify-between items-center gap-4">
        <div>
          <p>Travail personnel</p>
          <h1>{student ? 'Mes devoirs' : 'Devoirs des groupes'}</h1>
          {student
            ? 'Marquez votre travail comme fait pour informer le professeur.'
            : 'Consultez les consignes et suivez le travail de chaque groupe.'}
        </div>
        {teacher && (
          <button
            className="soft"
            disabled={!groups.length}
            onClick={() => edit({ courseId: course, cohortId: filter, dueDay: today() })}
          >
            <Plus size={17} />
            Nouveau devoir
          </button>
        )}
      </section>
      <div className="filters flex flex-wrap items-center gap-2">
        <div className="min-w-0 flex-auto sm:max-w-sm">
          <Pick
            items={courses}
            placeholder="Toutes les formations"
            value={course}
            onChange={(v) => {
              pickCourse(v);
              set('');
            }}
          />
        </div>
        <div className="min-w-0 flex-auto sm:max-w-sm">
          <Pick
            items={groups.filter((g) => g.courseId === +course)}
            disabled={!course}
            placeholder="Tous les groupes"
            value={filter}
            onChange={set}
          />
        </div>
        {(student ? ['Tous', 'À faire', 'En retard', 'Faits'] : ['Tous', 'À venir', 'Échus']).map((s) => (
          <button key={s} className={s === mode ? 'action' : 'soft'} onClick={() => select(s)}>
            {s}
          </button>
        ))}
      </div>
      {!rows.length && (
        <p className="panel">
          {groups.length ? 'Aucun devoir pour cette sélection.' : 'Aucun groupe affecté.'}
        </p>
      )}
      <div className="grid gap-4 lg:grid-cols-2 items-start">
        {rows.map((h) => {
          const count = h.roster.filter((x) => x.doneAt).length;
          return (
            <article key={h.id} className="panel space-y-3">
              <p className="kicker">{groups.find((g) => g.id === h.cohortId)?.label}</p>
              <h3>{h.title}</h3>
              <div className="flex items-center flex-wrap gap-2 text-sm">
                {person(h)}
                <span
                  className={
                    'inline-flex items-center gap-2 rounded-full px-3 py-1 ' +
                    (late(h) && !(student && done(h))
                      ? 'bg-amber-50 text-amber-800'
                      : 'bg-forest-50 text-forest-800')
                  }
                >
                  <CalendarDays size={15} />
                  {date(h.dueDay)}
                </span>
              </div>
              <p className="whitespace-pre-wrap rounded-xl bg-paper p-4 text-sm leading-6">
                {h.instructions}
              </p>
              {student ? (
                <>
                  {' '}
                  <Copy {...{ h, user, refresh }} x={h.roster[0]} />
                  {!h.roster[0]?.submitted && (
                    <button
                      disabled={busy}
                      aria-pressed={done(h)}
                      className={done(h) ? 'soft' : 'action'}
                      onClick={() => save({ action: 'done', id: h.id, done: !done(h) })}
                    >
                      <CheckCircle size={17} />
                      {done(h) ? 'Fait · Annuler' : 'Marquer comme fait'}
                    </button>
                  )}
                </>
              ) : (
                <details>
                  <summary>
                    <BookOpen className="inline mr-2" size={17} />
                    {count} sur {h.roster.length} ont terminé · {h.roster.filter((x) => x.submitted).length}{' '}
                    copies
                  </summary>
                  {h.roster.map((x) => (
                    <div className="line justify-between" key={x.studentId}>
                      {person(x)} <Copy {...{ h, x, user, refresh }} />
                      <b>{x.doneAt ? 'Fait · ' + date(x.doneAt) : late(h) ? 'En retard' : 'À faire'}</b>
                    </div>
                  ))}
                </details>
              )}
              {teacher && h.teacherId === user.id && (
                <div className="flex flex-wrap gap-2">
                  <button className="soft" onClick={() => edit(h)}>
                    Modifier
                  </button>
                  <button className="soft text-red-700" onClick={() => ask(h)}>
                    Supprimer
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
      {draft && (
        <Modal open title={draft.id ? 'Modifier le devoir' : 'Nouveau devoir'} onClose={() => edit(null)}>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              save({
                action: 'save',
                id: draft.id,
                courseId: selectedCourse,
                cohortId: draft.cohortId,
                ...Object.fromEntries(new FormData(e.currentTarget)),
              });
            }}
          >
            Formation
            <Pick
              items={courses}
              placeholder="Choisir la formation"
              value={selectedCourse}
              disabled={!!draft.id}
              clear={false}
              onChange={(courseId) => edit({ ...draft, courseId, cohortId: '' })}
            />
            Groupe
            <Pick
              placeholder="Choisir le groupe"
              items={groups.filter((g) => g.courseId === +selectedCourse)}
              clear={false}
              value={draft.cohortId}
              disabled={!!draft.id || !selectedCourse}
              onChange={(cohortId) => edit({ ...draft, cohortId })}
            />
            <label className="block">
              Titre
              <input required name="title" className="ctrl" maxLength={140} defaultValue={draft.title} />
            </label>
            <label className="block">
              À faire pour le
              <input required name="dueDay" type="date" className="ctrl" defaultValue={draft.dueDay} />
            </label>
            <label className="block">
              Consignes
              <textarea
                required
                rows={5}
                name="instructions"
                className="ctrl"
                maxLength={6000}
                defaultValue={draft.instructions}
              />
            </label>
            <button className="action" disabled={busy || !draft.cohortId}>
              Enregistrer
            </button>
          </form>
        </Modal>
      )}
      <ConfirmModal
        open={!!remove}
        title="Supprimer le devoir ?"
        message="Les devoirs avec des copies déposées sont protégés."
        loading={busy}
        confirmLabel="Supprimer"
        onClose={() => ask(null)}
        onConfirm={() => save({ action: 'remove', id: remove.id })}
      />
    </div>
  );
}
Homework.shell = { title: 'Devoirs' };

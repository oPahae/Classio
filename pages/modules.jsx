import Questions from '../components/quizFields'
import { useState } from 'react';
import { getUserFromReq } from '../lib/auth';
import { useApi, api, buildQuery } from '../lib/apiClient';
import { Modal, Spinner } from '../components/ui';
import { Person, Pick } from '../components/controls';
import { useToast } from '../components/toast';
import { Plus, BookOpen, FileText, Headphones, PlayCircle, CheckCircle } from 'lucide-react';
export async function getServerSideProps({ req, query }) {
  const user = await getUserFromReq(req);
  return !user
    ? { redirect: { destination: '/login', permanent: false } }
    : ['director', 'teacher', 'student'].includes(user.role)
      ? { props: { user, initial: Number(query.courseId) || null } }
      : { notFound: true };
}
function Progress({ items, marks }) {
  const n = items.filter((a) => marks.some((x) => x.activityId === a.id)).length;
  return (
    <div className="space-y-2">
      <b>
        {items.length
          ? Math.round((n * 100) / items.length) + ' % · ' + n + ' / ' + items.length
          : 'Aucune activité'}
      </b>
      <progress max={items.length || 1} value={n} />
    </div>
  );
}
export default function Modules({ user, initial }) {
  const [filter, set] = useState({ courseId: initial }),
    [draft, edit] = useState(null),
    [busy, wait] = useState(false),
    [result, show] = useState(null);
  const { data: d, error, refresh, loading } = useApi('/api/modules' + buildQuery(filter));
  const toast = useToast(),
    student = user.role === 'student',
    manage = (x) => user.role === 'director' || x.author === user.id;
  function open(v) {
    show(null);
    edit(v);
  }
  if (error)
    return (
      <p role="alert">
        {error}{' '}
        <button className="soft" onClick={() => set({})}>
          Toutes les formations
        </button>
      </p>
    );
  if (!d || (loading && !draft)) return <Spinner />;
  const { courses, courseId, group, groups, units, activities, progress, roster } = d;
  const picks = (xs) => xs.map((x) => ({ id: x.id, label: x.name }));
  const { action, m, a } = draft || {};
  async function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    form.set('courseId', courseId);
    if (group) form.set('group', group);
    if (m) form.set('unitId', m.id);
    if (a) form.set('activityId', a.id);
    form.set('action', action);
    if (action === 'attempt') {
      const answers = a.questions.map((_, i) => Number(form.get('q' + i)));
      a.questions.forEach((_, i) => form.delete('q' + i));
      form.set('answers', JSON.stringify(answers));
    }
    wait(true);
    try {
      const r = await api('/api/modules', { method: 'POST', form });
      if (action === 'attempt') show(r);
      else {
        open(null);
        toast.success(action === 'read' ? 'Progression enregistrée' : 'Programme mis à jour');
      }
      await refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      wait(false);
    }
  }
  const title = {
    unit: m ? 'Modifier le module' : 'Nouveau module',
    quiz: 'Créer un quiz',
    file: 'Ajouter une ressource',
    attempt: a?.title,
    read: a?.title,
    archiveUnit: 'Retirer ce module ?',
    archiveActivity: 'Retirer cette activité ?',
  };
  return (
    <div className="study8 space-y-5">
      <header className="heading8 space-y-2">
        <small>Parcours pédagogique</small>
        <h1>{student ? 'Mes modules' : 'Modules de formation'}</h1>
        <p>
          {student
            ? 'Terminez une ressource ou envoyez vos réponses à un quiz pour progresser.'
            : 'Le programme est commun aux groupes de la formation. Le suivi est propre à chaque groupe.'}
        </p>
      </header>
      {!courses.length ? (
        <p className="panel">Aucune formation accessible actuellement.</p>
      ) : (
        <>
          <section className="panel grid sm:grid-cols-2 gap-4">
            <div>
              <b>Formation</b>
              <Pick
                items={picks(courses)}
                value={courseId}
                clear={false}
                onChange={(id) => set({ courseId: id })}
              />
            </div>
            {groups.length > 0 && (
              <div>
                <b>Groupe</b>
                <Pick
                  items={picks(groups)}
                  value={group}
                  clear={false}
                  onChange={(id) => set({ courseId, group: id })}
                />
              </div>
            )}
          </section>
          {student ? (
            <div className="panel">
              <h3>Progression globale</h3>
              <Progress items={activities} marks={progress} />
            </div>
          ) : (
            <div className="row8">
              <h2>{units.length} module(s)</h2>
              <button className="action" onClick={() => open({ action: 'unit' })}>
                <Plus size={18} />
                Nouveau module
              </button>
            </div>
          )}
          {!units.length && <p className="panel">Aucun module publié pour cette formation.</p>}
          {units.map((unit, i) => {
            const items = activities.filter((t) => t.unitId === unit.id);
            const launch = (action, a) => open({ action, m: unit, a });
            return (
              <section key={unit.id} className="panel space-y-4">
                <div className="row8">
                  <div>
                    <p className="kicker">Module {i + 1}</p>
                    <h2>{unit.title}</h2>
                  </div>
                  {!student && manage(unit) && (
                    <div className="flex gap-3">
                      <button className="soft" onClick={() => launch('unit')}>
                        Modifier
                      </button>
                      <button onClick={() => launch('archiveUnit')}>Retirer</button>
                    </div>
                  )}
                </div>
                <p className="whitespace-pre-wrap">{unit.description}</p>
                {student ? (
                  <Progress items={items} marks={progress} />
                ) : (
                  <div className="row8">
                    <button className="soft" onClick={() => launch('file')}>
                      + Ressource
                    </button>
                    <button className="soft" onClick={() => launch('quiz')}>
                      + Quiz
                    </button>
                  </div>
                )}
                {items.map((t) => {
                  const mark = student && progress.find((p) => p.activityId === t.id);
                  const Icon = mark
                    ? CheckCircle
                    : { Quiz: BookOpen, PDF: FileText, Audio: Headphones, Vidéo: PlayCircle }[t.kind];
                  return (
                    <div className="row8 item8" key={t.id}>
                      <div className="flex items-center gap-3">
                        <Icon className="text-emerald-700 shrink-0" />
                        <div>
                          <b>{t.title}</b>
                          <p>
                            {t.kind}{' '}
                            {mark &&
                              (t.questions
                                ? ' · Meilleur score ' + mark.score + ' % · ' + mark.attempts + ' essai(s)'
                                : ' · Terminé')}
                          </p>
                        </div>
                      </div>
                      <div className="flex gap-3">
                        <button className="soft" onClick={() => launch(t.questions ? 'attempt' : 'read', t)}>
                          {!student
                            ? 'Aperçu'
                            : t.questions
                              ? mark
                                ? 'Réessayer'
                                : 'Passer le quiz'
                              : 'Ouvrir'}
                        </button>
                        {!student && manage(t) && (
                          <button onClick={() => launch('archiveActivity', t)}>Retirer</button>
                        )}
                      </div>
                    </div>
                  );
                })}
                {!student && (
                  <details>
                    <summary className="note8 font-bold">Progression des étudiants · {roster.length}</summary>
                    {roster.map((s) => {
                      const marks = progress.filter((x) => x.studentId === s.id);
                      return (
                        <div key={s.id} className="item8 space-y-2">
                          <Person name={s.fullName} src={s.avatarMime ? '/api/files/avatar/' + s.id : null} />
                          <Progress items={items} marks={marks} />
                          {items
                            .filter((t) => t.questions)
                            .map((t) => {
                              const x = marks.find((y) => y.activityId === t.id);
                              return (
                                <p key={t.id}>
                                  {t.title} · {x ? x.score + ' % (' + x.attempts + ' essai(s))' : 'Non tenté'}
                                </p>
                              );
                            })}
                        </div>
                      );
                    })}
                  </details>
                )}
              </section>
            );
          })}
        </>
      )}
      {draft && (
        <Modal open title={title[action]} onClose={() => open(null)}>
          <form className="study8 space-y-4" onSubmit={submit}>
            {['quiz', 'unit', 'file'].includes(action) && (
              <label>
                Titre
                <input
                  required
                  name="title"
                  maxLength={160}
                  defaultValue={action === 'unit' ? m?.title : ''}
                />
              </label>
            )}
            {action === 'unit' && (
              <>
                <label>
                  Ordre
                  <input
                    required
                    name="position"
                    type="number"
                    min="1"
                    max="99999"
                    defaultValue={m?.position || units.length + 1}
                  />
                </label>
                <label>
                  Description
                  <textarea name="description" defaultValue={m?.description} rows={4} />
                </label>
              </>
            )}
            {action === 'file' && (
              <label>
                Vidéo, audio ou PDF
                <input type="file" accept=".mp4,.webm,.mp3,.ogg,.m4a,.pdf" required name="files" />
              </label>
            )}
            {action === 'quiz' && <Questions />}
            {action.startsWith('archive') && (
              <p>
                « {a?.title || m.title} » sera retiré du programme de tous les groupes. Les données seront
                conservées.
              </p>
            )}
            {action === 'read' && (
              <Media url={'/api/modules?' + new URLSearchParams({ courseId, file: a.id })} a={a} />
            )}
            {action === 'attempt' && (
              <>
                {result && (
                  <div className="note8" role="status">
                    <h2>{result.score} %</h2>
                    {result.correct} bonne(s) réponse(s) sur {result.total}
                  </div>
                )}
                {a.questions.map((q, i) => (
                  <fieldset key={i} disabled={!!result || !student}>
                    <legend className="font-bold">
                      {i + 1}. {q.prompt}
                    </legend>
                    {q.options.map((o, j) => (
                      <label className="choice8" key={j}>
                        <input type="radio" name={'q' + i} required value={j} />
                        {o}
                      </label>
                    ))}
                    {result && (
                      <div className="note8">
                        Bonne réponse · {q.options[result.review[i].correct]}
                        <p>{result.review[i].explanation}</p>
                      </div>
                    )}
                  </fieldset>
                ))}
              </>
            )}
            {!result && (student || !['read', 'attempt'].includes(action)) && (
              <button className="action" disabled={busy}>
                {busy
                  ? 'Enregistrement…'
                  : action === 'attempt'
                    ? 'Valider mes réponses'
                    : action === 'read'
                      ? 'Marquer comme terminé'
                      : action.startsWith('archive')
                        ? 'Retirer'
                        : 'Enregistrer'}
              </button>
            )}
            {result && (
              <button className="action" type="button" onClick={() => open(null)}>
                Terminer
              </button>
            )}
          </form>
        </Modal>
      )}
    </div>
  );
}
function Media({ url, a }) {
  return (
    <>
      {a.kind === 'Vidéo' ? (
        <video controls src={url} />
      ) : a.kind === 'Audio' ? (
        <audio controls src={url} />
      ) : (
        <iframe title={a.title} src={url} width="100%" height="380" />
      )}
      <a href={url} target="_blank" rel="noreferrer" className="underline block">
        Ouvrir le fichier · {a.filename}
      </a>
    </>
  );
}
Modules.shell = { title: 'Modules' };

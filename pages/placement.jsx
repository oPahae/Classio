import { useState } from 'react';
import { getUserFromReq } from '../lib/auth';
import { useApi } from '../lib/apiClient';
import { sections, bands } from '../lib/placement';
import { Field9, Selection, choose, useSend } from '../components/v9';
import Questions from '../components/quizFields';
import { Modal } from '../components/ui';
export async function getServerSideProps({ req }) {
  const user = await getUserFromReq(req);
  return ['student', 'teacher', 'director'].includes(user?.role) ? { props: { user } } : { notFound: true };
}
function Targets({ groups, paper }) {
  return (
    <div className="space-y-2">
      <h3>Groupes à proposer par niveau</h3>
      <p>Laissez vide pour exclure le groupe. Seuls les groupes avec des places libres seront proposés.</p>
      {!groups.length && (
        <p>Aucun groupe actif pour cette formation. Vous pourrez compléter ce choix plus tard.</p>
      )}
      {groups.map((g) => (
        <label key={g.id}>
          {g.course} · {g.name} · {g.levelText}{' '}
          <select
            name={'target' + g.id}
            defaultValue={paper?.targets.find((x) => x.cohortId === g.id)?.band || ''}
          >
            <option value="">Ne pas proposer</option>
            {bands.map((b) => (
              <option key={b}>{b}</option>
            ))}
          </select>
        </label>
      ))}
    </div>
  );
}
export default function Placement({ user }) {
  const [center, set] = useState(''),
    [draft, edit] = useState(null);
  const { data: d, error, refresh } = useApi('/api/placement?center=' + center);
  const { send, busy } = useSend('/api/placement', refresh);
  const student = user.role === 'student';
  if (!d) return <p>{error || 'Chargement…'}</p>;
  const { action, p } = draft || {};
  const courseId = p?.courseId || draft?.courseId;
  function save(action, p, e, s) {
    e?.preventDefault();
    const input = e ? new FormData(e.currentTarget) : null,
      form = new FormData();
    form.set('center', d.c);
    if (courseId) form.set('courseId', courseId);
    form.set('action', action);
    if (p) form.set('paper', p.id);
    if (s) form.set('script', s.id);
    for (const key of ['title', 'languageName', 'passage', 'files', 'prompt', 'essay', 'writing', 'feedback'])
      if (input?.has(key)) form.set(key, input.get(key));
    if (action === 'create' || action === 'targets')
      form.set(
        'targets',
        JSON.stringify(
          d.groups.map((g) => ({ id: g.id, band: input.get('target' + g.id) })).filter((t) => t.band),
        ),
      );
    if (action === 'create')
      form.set('questions', JSON.stringify(sections.map((_, i) => JSON.parse(input.get('part' + i)))));
    if (action === 'submit')
      form.set(
        'answers',
        JSON.stringify(p.questions.map((part, i) => part.map((_, j) => Number(input.get(i + '-' + j))))),
      );
    send(form, action === 'submit' ? 'Copie envoyée pour correction.' : 'Enregistrement effectué.', () =>
      edit(null),
    );
  }
  return (
    <div className="study8 space-y-5">
      <header className="heading8 space-y-3">
        <small>Orientation · A1 à C2</small>
        <h1>Tests de niveau</h1>
        <p>
          Quatre séries de questions et une production écrite, chacune sur 20. Le niveau indicatif apparaît
          après correction de l’écrit.
        </p>
      </header>
      {student && !user.centerId && d.centers.length > 0 && (
        <div className="panel">
          <Selection label="Centre" rows={choose(d.centers)} selected={d.c} onChange={set} />
        </div>
      )}
      {!student && (
        <button className="action" onClick={() => edit({ action: 'create' })}>
          Créer un test
        </button>
      )}
      {!d.papers.length && <p className="panel">Aucun test disponible.</p>}
      {d.papers.map((t) => (
        <section className="panel space-y-4" key={t.id}>
          <div className="row8">
            <div>
              <p className="kicker">
                {t.course || 'Ancien test'} · {t.languageName} · {t.questions.flat().length} questions
              </p>
              <h2>{t.title}</h2>
            </div>
            {student ? (
              !t.scripts.length && (
                <button className="action" onClick={() => edit({ action: 'submit', p: t })}>
                  Passer le test
                </button>
              )
            ) : (
              <div className="row8">
                <button className="soft" onClick={() => edit({ action: 'targets', p: t })}>
                  Groupes
                </button>
                <button className="soft" disabled={busy} onClick={() => save('toggle', t)}>
                  {t.active ? 'Fermer le test' : 'Rouvrir le test'}
                </button>
              </div>
            )}
          </div>
          {!student && (
            <>
              <details>
                <summary>Aperçu du test</summary>
                <Content p={t} center={d.c} preview />
              </details>
              <b>{t.scripts.filter((s) => s.total == null).length} copie(s) à corriger</b>
            </>
          )}
          {t.scripts.map((s) => (
            <details open={student} key={s.id} className="item8">
              <summary>
                <b>{student ? 'Mon résultat' : s.fullName}</b> ·{' '}
                {s.total == null
                  ? 'Écrit en attente de correction'
                  : s.total + '/100 · Niveau indicatif ' + s.band}
              </summary>
              <div className="space-y-3 mt-3">
                <div className="note8">
                  {sections.map((label, i) => (
                    <div className="row8" key={i}>
                      {label}
                      <b>{s.marks[i]}/20</b>
                    </div>
                  ))}
                </div>
                <h3>Expression écrite {s.writing != null && ' · ' + s.writing + '/20'}</h3>
                <p>{t.prompt}</p>
                <p className="note8 whitespace-pre-wrap">{s.essay}</p>
                <p>{s.feedback}</p>
                {!student && s.total == null && (
                  <form className="space-y-3" onSubmit={(e) => save('review', t, e, s)}>
                    <Field9 type="number" min="0" max="20" label="Note sur 20" required name="writing" />
                    <Field9 area label="Appréciation" name="feedback" />
                    <button className="action" disabled={busy}>
                      Publier le résultat
                    </button>
                  </form>
                )}
                {student && s.band && (
                  <>
                    <h3>Groupes recommandés · {s.band}</h3>
                    {d.groups.length
                      ? d.groups
                          .filter((g) => t.targets.some((x) => x.cohortId === g.id))
                          .map((g) => (
                            <div className="note8" key={g.id}>
                              <b>
                                {g.course} · {g.name}
                              </b>
                              <p>
                                {g.mode} · {g.capacity - g.occupied} place(s) · {g.firstDay} au {g.lastDay}
                              </p>
                            </div>
                          ))
                      : null}
                    {!d.groups.some((g) => t.targets.some((x) => x.cohortId === g.id)) && (
                      <p>Aucun groupe disponible à ce niveau. Contactez le centre.</p>
                    )}
                    <a className="soft" href="/campus/courses">
                      Consulter les formations
                    </a>
                  </>
                )}
              </div>
            </details>
          ))}
        </section>
      ))}
      {draft && (
        <Modal open size="lg" title={p?.title || 'Nouveau test de niveau'} onClose={() => edit(null)}>
          <form className="study8 space-y-5" onSubmit={(e) => save(action, p, e)}>
            {action !== 'submit' && !p?.courseId && (
              <Selection
                label="Formation"
                rows={d.courses.map((x) => ({
                  id: x.id,
                  label: x.name + (x.levelText ? ' · ' + x.levelText : ''),
                }))}
                selected={courseId}
                onChange={(id) => edit({ ...draft, courseId: id })}
              />
            )}
            {action !== 'submit' && courseId && (
              <Targets key={courseId} groups={d.groups.filter((g) => g.courseId === courseId)} paper={p} />
            )}
            {action === 'create' && courseId && (
              <>
                <Field9 label="Titre" name="title" required />
                <Field9 label="Langue" name="languageName" required />
                {sections.map((label, i) => (
                  <div className="space-y-3" key={i}>
                    <h3>
                      {i + 1}. {label}
                    </h3>
                    {i === 2 && <Field9 area required label="Texte à lire" name="passage" maxLength={8000} />}
                    {i === 3 && (
                      <Field9
                        label="Enregistrement à écouter"
                        type="file"
                        name="files"
                        accept=".mp3,.ogg,.webm,.m4a"
                        required
                      />
                    )}
                    <Questions name={'part' + i} />
                  </div>
                ))}
                <Field9 area label="5. Sujet d’expression écrite" required name="prompt" />
              </>
            )}
            {action === 'submit' ? (
              <>
                <p>Une seule tentative. Envoyez vos réponses lorsque vous avez terminé.</p>
                <Content p={p} center={d.c} />
                <Field9 area label={p.prompt} required name="essay" maxLength={12000} />
              </>
            ) : null}
            <button disabled={busy || (action !== 'submit' && !courseId)} className="action">
              {action === 'submit'
                ? 'Envoyer ma copie'
                : action === 'targets'
                  ? 'Enregistrer'
                  : 'Publier le test'}
            </button>
          </form>
        </Modal>
      )}
    </div>
  );
}
function Content({ p, center, preview }) {
  return (
    <>
      {p.questions.map((part, i) => (
        <section className="space-y-3 mt-4" key={i}>
          <h3>
            {i + 1}. {sections[i]}
          </h3>
          {i === 2 && <p className="note8 whitespace-pre-wrap">{p.passage}</p>}
          {i === 3 && <audio controls src={'/api/placement?audio=' + p.id + '&center=' + center} />}
          {part.map((q, j) => (
            <fieldset key={j} disabled={preview}>
              <legend>{q.prompt}</legend>
              {q.options.map((a, k) => (
                <label key={k} className="choice8">
                  <input
                    type="radio"
                    required
                    name={i + '-' + j}
                    value={k}
                    defaultChecked={preview && k === q.correct}
                  />
                  {a}
                </label>
              ))}
            </fieldset>
          ))}
        </section>
      ))}
      <h3>5. Expression écrite</h3>
      {preview && <p>{p.prompt}</p>}
    </>
  );
}
Placement.shell = { title: 'Tests de niveau' };

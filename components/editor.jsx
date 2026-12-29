import { PricePreview } from './pricing';
import { useState, Fragment } from 'react';
import CenterDirector from './centerDirector';
import QuickLinks from './quickLinks';
import Link from 'next/link';
import { Plus, SlidersHorizontal, Search, Eye, Pencil, UserPlus, ArrowUpRight, Trash2 } from 'lucide-react';
import { Modal, ConfirmModal } from './ui';
import { entities, roles, menu, fields, can, title } from '../lib/model';
import { api, useApi } from '../lib/apiClient';
import { useToast } from './toast';
import { today, Pick, Slot, Badge, options, label, roster, date } from './controls';
import { Agenda, Roll, Results, Attendance } from './teaching';
import { Overview, Details, Info, Related } from './details';
function TestInfo({ r }) {
  const { data, error } = useApi('/api/orientation?student=' + r.studentId + '&course=' + r.courseId);
  if (!data) return <p className="sm:col-span-2">{error || 'Recherche des tests…'}</p>;
  return (
    <div className="note8 sm:col-span-2">
      <b>Tests de niveau</b>
      {!data.length && <p>Aucun test passé dans ce centre.</p>}
      {!data.some((t) => t.courseId === +r.courseId) && !!data.length && (
        <p>Aucun test pour cette formation.</p>
      )}
      {data.map((t) => (
        <div className="mt-2" key={t.id}>
          <b>
            {t.courseId === +r.courseId ? 'Cette formation' : t.course || 'Ancien test'} · {t.title}
          </b>
          <p>
            {date(t.sent)} ·{' '}
            {t.total == null ? 'Expression écrite en attente' : t.total + '/100 · Niveau ' + t.band}
          </p>
          {t.suggestions.length > 0 && <p>Groupes compatibles · {t.suggestions.join(', ')}</p>}
        </div>
      ))}
    </div>
  );
}
function Questions({ items = [], set, write }) {
  function change(i, key, v) {
    set(items.map((x, j) => (j === i ? { ...x, [key]: v } : x)));
  }
  return (
    <div className="space-y-3 sm:col-span-2">
      <div className="flex items-center justify-between">
        <h3>Questions ({items.length})</h3>
        {write && (
          <button
            type="button"
            className="soft"
            onClick={() => set([...items, { prompt: '', answer: '', hint: '' }])}
          >
            + Ajouter une question
          </button>
        )}
      </div>
      {items.map((x, i) => (
        <section key={i} className="space-y-2 rounded-2xl bg-paper p-4">
          <div className="flex justify-between">
            <b>Question {i + 1}</b>
            {write && (
              <button
                type="button"
                aria-label="Retirer cette question"
                onClick={() => set(items.filter((_, j) => j !== i))}
              >
                <Trash2 size={16} />
              </button>
            )}
          </div>
          {Object.entries({ prompt: 'Énoncé', answer: 'Réponse attendue', hint: 'Indice (facultatif)' }).map(
            ([key, l]) => (
              <div key={key}>
                <label className="text-sm">
                  {l}
                  {write ? (
                    <textarea
                      className="ctrl"
                      value={x[key] || ''}
                      rows={2}
                      maxLength={key === 'hint' ? 1000 : 4000}
                      required={key !== 'hint'}
                      onChange={(e) => change(i, key, e.target.value)}
                    />
                  ) : (
                    <p className="whitespace-pre-wrap">{x[key] || '—'}</p>
                  )}
                </label>
              </div>
            ),
          )}
        </section>
      ))}
    </div>
  );
}
export function Editor({ box, d, user, show, close, refresh, offer }) {
  const { k, write } = box,
    role = user.role,
    toast = useToast();
  const [r, update] = useState(() => {
      const row = {
        ...(k === 'rooms' ? { opens: '08:00', closes: '18:00', openDays: '1234567' } : {}),
        ...box.r,
      };
      if (k === 'lessons') {
        row.courseId = d.cohorts.find((g) => g.id === +row.cohortId)?.courseId || '';
        if (!row.courseId) row.teacherId = '';
      }
      return row;
    }),
    [busy, wait] = useState(false),
    [alternatives, suggest] = useState(null),
    [error, warn] = useState(''),
    [repeat, weeks] = useState(1),
    [confirm, ask] = useState(false);
  const set = (key, value) => {
    suggest(null);
    update((s) => ({
      ...s,
      [key]: value,
      ...(key === 'mode' && value === 'En ligne' ? { roomId: null } : {}),
      ...(key === 'courseId'
        ? {
            cohortId: null,
            ...(k === 'lessons'
              ? { teacherId: null, mode: d.courses.find((c) => c.id === +value)?.mode || '', roomId: null }
              : {}),
          }
        : {}),
      ...(key === 'cohortId' && k === 'lessons'
        ? { teacherId: d.assignments.find((a) => a.cohortId === +value)?.teacherId || null }
        : {}),
      ...(['examId', 'lessonId'].includes(key) ? { studentId: null } : {}),
    }));
  };
  function choices(f) {
    let list = d[f.ref] || [];
    if (['lessons', 'exams'].includes(k) && !r.id && f.key === 'cohortId')
      list = list.filter((g) => g.state === 'Actif' && g.ready);
    if (k === 'lessons' && !r.id && f.key === 'teacherId') list = list.filter((t) => t.state === 'Actif');
    if (k === 'lessons' && !r.id && f.key === 'cohortId')
      list = list.filter((g) => d.assignments.some((a) => a.cohortId === g.id));
    if (f.key === 'cohortId' && r.courseId) list = list.filter((x) => x.courseId === +r.courseId);
    if (f.key === 'teacherId' && k === 'lessons')
      list = list.filter((t) =>
        d.assignments.some((a) => a.cohortId === +r.cohortId && a.teacherId === t.id),
      );
    if (f.key === 'teacherId' && role === 'teacher') list = list.filter((x) => x.id === user.id);
    const gid =
      d.lessons?.find((l) => l.id === +r.lessonId)?.cohortId ||
      d.exams?.find((e) => e.id === +r.examId)?.cohortId;
    if (f.key === 'studentId' && gid)
      list = list.filter((x) => roster(d, gid).some((e) => e.studentId === x.id));
    return options(d, f.ref, list);
  }
  function upload(key, file) {
    if (!file) return;
    if (file.size > 2097152) return warn('Le fichier dépasse 2 Mo.');
    const reader = new FileReader();
    wait(true);
    reader.onload = () => set(key, reader.result);
    reader.onerror = () => warn('Lecture impossible.');
    reader.onloadend = () => wait(false);
    reader.readAsDataURL(file);
  }
  async function save(remove = false) {
    wait(true);
    warn('');
    suggest(null);
    try {
      if (k === 'directors' && !r.centerId)
        throw Error('Sélectionnez obligatoirement le centre du directeur.');
      if (k === 'centers' && r.director?.mode === 'existing' && !r.director.id)
        throw Error('Sélectionnez un directeur.');
      if (k === 'lessons' && !remove && (!r.courseId || !r.cohortId || !r.teacherId))
        throw Error('Sélectionnez la formation, le groupe puis le professeur.');
      const result = await api('/api/campus', { method: 'POST', json: { input: r, k, remove, repeat } });
      await refresh();
      close(true);
      if (result.completed) offer?.(result.completed);
      toast.success(remove ? 'Fiche supprimée.' : 'Enregistrement effectué.');
      if (result.failed) toast.info('Envoi email incomplet.');
    } catch (e) {
      suggest(e.slots);
      warn(e.message);
      toast.error(e.message);
      ask(false);
    } finally {
      wait(false);
    }
  }
  const editable = !r.transferred && !r.withdrawnAt && can(role, k);
  const common = { d, user, show, refresh };
  if (confirm)
    return (
      <ConfirmModal
        open
        title="Supprimer cette fiche ?"
        message="Cette suppression est définitive."
        loading={busy}
        confirmLabel="Supprimer"
        onClose={() => ask(false)}
        onConfirm={() => save(true)}
      />
    );
  return (
    <Modal
      open
      size={k === 'lessons' && !write ? 'xl' : 'lg'}
      onClose={close}
      title={entities[k][0] + ' · ' + (write ? (r.id ? 'Modifier' : 'Ajouter') : r.name || 'Fiche')}
      footer={
        <div className="flex flex-wrap justify-end gap-2">
          {write &&
            r.id &&
            !roles[k] &&
            !['centers', 'enrollments', 'profile', 'assignments'].includes(k) && (
              <button type="button" className="soft mr-auto text-red-700" onClick={() => ask(true)}>
                Supprimer
              </button>
            )}
          {k === 'exams' && r.id && (
            <Link className="soft" href={'/campus/results?exam=' + r.id}>
              Voir les résultats
            </Link>
          )}
          {write ? (
            <button form="edit-form" className="action" type="submit" disabled={busy}>
              {busy ? 'Enregistrement…' : 'Enregistrer'}
            </button>
          ) : (
            editable && (
              <button className="action" type="button" onClick={() => show(r, true, k)}>
                Modifier
              </button>
            )
          )}
        </div>
      }
    >
      {write ? (
        <form
          id="edit-form"
          className="grid gap-5 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            save();
          }}
        >
          {k === 'lessons' && (
            <div className="sm:col-span-2">
              <label className="mb-1 block text-sm font-semibold">Formation *</label>
              <Pick
                items={options(d, 'courses')}
                value={r.courseId}
                placeholder="Choisir · Formation"
                clear={false}
                disabled={!!r.id}
                onChange={(v) => set('courseId', v)}
              />
            </div>
          )}
          {fields(k)
            .sort((a, b) =>
              k === 'directors' ? Number(b.key === 'centerId') - Number(a.key === 'centerId') : 0,
            )
            .map((f) => {
              if (
                k === 'attendance' &&
                ['participation', 'oral', 'observedLevel'].includes(f.key) &&
                (!['Présent', 'En retard'].includes(r.state) ||
                  role === 'receptionist' ||
                  (role === 'teacher' && d.lessons.find((l) => l.id === +r.lessonId)?.teacherId !== user.id))
              )
                return null;

              const { key, label: l, type, ref } = f,
                value = r[key] ?? '',
                file = ['file', 'image'].includes(type);
              if (k === 'qualifications' && role === 'teacher' && key === 'teacherId') return null;
              if (k === 'lessons' && key === 'roomId' && r.mode === 'En ligne') return null;
              const required = !f.optional && !(r.id && type === 'password');
              const locked =
                (k === 'assignments' && key === 'cohortId' && !!r.cohortId) ||
                (!!r.id &&
                  ((k === 'attendance' && ['lessonId', 'studentId'].includes(key)) ||
                    (k === 'centers' && role === 'director' && key === 'state') ||
                    (k === 'enrollments' && ['courseId', 'studentId'].includes(key)) ||
                    (k === 'directors' && key === 'centerId') ||
                    (k === 'cohorts' && key === 'courseId') ||
                    (['lessons', 'exams'].includes(k) && key === 'cohortId')));
              const attrs = {
                className: 'ctrl',
                value,
                required,
                disabled: locked,
                onChange: (e) => set(key, e.target.value),
                id: 'field-' + key,
              };
              if (type === 'weekdays')
                return (
                  <fieldset key={key} className="sm:col-span-2">
                    <legend className="text-sm font-semibold mb-2">Jours ouverts *</legend>
                    <div className="flex flex-wrap gap-1">
                      {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((day, i) => {
                        const n = String(i + 1),
                          on = value.includes(n);
                        return (
                          <button
                            type="button"
                            key={n}
                            aria-pressed={on}
                            className={on ? 'action' : 'soft'}
                            onClick={() =>
                              set(key, on ? value.replace(n, '') : [...value, n].sort().join(''))
                            }
                          >
                            {day}
                          </button>
                        );
                      })}
                    </div>
                  </fieldset>
                );
              if (type === 'questions')
                return <Questions key={key} items={r.questions || []} write set={(v) => set(key, v)} />;
              return (
                <Fragment key={key}>
                  {k === 'enrollments' &&
                    role === 'director' &&
                    key === 'cohortId' &&
                    r.studentId &&
                    r.courseId && <TestInfo key={r.studentId + '-' + r.courseId} r={r} />}
                  <div className={file || type === 'area' ? 'sm:col-span-2' : ''}>
                    <label htmlFor={attrs.id} className="mb-1 block text-sm font-semibold">
                      {l}
                      {required ? ' *' : ''}
                    </label>
                    {ref ? (
                      <Pick
                        placeholder={'Choisir · ' + l}
                        items={choices(f)}
                        value={value}
                        disabled={
                          locked ||
                          (k === 'lessons' &&
                            ((key === 'cohortId' && !r.courseId) || (key === 'teacherId' && !r.cohortId)))
                        }
                        clear={!required}
                        onChange={(v) => set(key, v)}
                      />
                    ) : type === 'slot' ? (
                      <Slot value={value} set={(v) => set(key, v)} />
                    ) : type.includes('|') ? (
                      <select {...attrs}>
                        <option value="">Choisir…</option>
                        {key === 'relation' && value && !type.split('|').includes(value) && (
                          <option>{value}</option>
                        )}
                        {type
                          .split('|')
                          .filter(
                            (x) => x !== 'Abandonnée' || ['Acceptée', 'Abandonnée'].includes(box.r.state),
                          )
                          .map((x) => (
                            <option key={x}>{x}</option>
                          ))}
                      </select>
                    ) : file ? (
                      <input
                        className="ctrl"
                        id={attrs.id}
                        type="file"
                        required={required && !value}
                        accept={
                          'image/jpeg,image/png,image/webp' + (type === 'file' ? ',application/pdf' : '')
                        }
                        onChange={(e) => upload(key, e.target.files[0])}
                      />
                    ) : type === 'area' ? (
                      <textarea {...attrs} rows={3} />
                    ) : (
                      <input
                        {...attrs}
                        type={['int', 'score'].includes(type) ? 'number' : key === 'phone' ? 'tel' : type}
                        step={['score', 'number'].includes(type) ? '0.01' : undefined}
                        autoComplete={type === 'password' ? 'new-password' : 'off'}
                        placeholder={
                          type === 'password'
                            ? r.id
                              ? 'Vide pour conserver le mot de passe'
                              : '8 caractères, lettres et chiffres'
                            : key === 'phone'
                              ? '06 12 34 56 78'
                              : undefined
                        }
                      />
                    )}
                  </div>
                  {k === 'courses' && key === 'duration' && <PricePreview r={r} />}
                  {k === 'teachers' && role === 'director' && key === 'specialty' && (
                    <div>
                      <label className="mb-1 block text-sm font-semibold" htmlFor="teacher-share">
                        Part du professeur (%)
                      </label>
                      <input
                        id="teacher-share"
                        className="ctrl"
                        type="number"
                        min="0"
                        max="100"
                        step="0.01"
                        placeholder="Ex. 30"
                        value={r.sharePercent ?? ''}
                        onChange={(e) => set('sharePercent', e.target.value)}
                      />
                      <p className="text-xs text-ink-500 mt-1">
                        Sur les encaissements nets du groupe, au prorata des heures assurées. Entre 0 et 100
                        %.
                      </p>
                    </div>
                  )}
                </Fragment>
              );
            })}
          {k === 'assignments' && (
            <p className="sm:col-span-2 text-sm">
              Un seul professeur par groupe. Les séances programmées seront réaffectées après vérification des
              disponibilités. Les séances terminées conservent leur professeur.
            </p>
          )}
          {k === 'enrollments' && r.courseId && (
            <PricePreview r={d.courses.find((c) => c.id === +r.courseId) || {}} />
          )}
          {!r.id && role === 'super_admin' && k === 'centers' && (
            <CenterDirector value={r.director} change={(v) => set('director', v)} d={d} />
          )}
          {!r.id && ['parents', 'students', 'cohorts'].includes(k) && (
            <QuickLinks k={k} d={d} links={r.links} change={(items) => set('links', items)} />
          )}
          {k === 'lessons' &&
            !r.id &&
            r.courseId &&
            d.cohorts.some((g) => g.courseId === +r.courseId && !g.ready) && (
              <p className="sm:col-span-2 text-sm rounded-xl p-3 bg-amber-50 text-amber-900">
                Minimum de 4 étudiants acceptés pour commencer. En attente ·{' '}
                {d.cohorts
                  .filter((g) => g.courseId === +r.courseId && !g.ready)
                  .map((g) => g.name + ' (' + g.enrolled + '/4)')
                  .join(', ')}
              </p>
            )}
          {k === 'cohorts' && (
            <p className="sm:col-span-2 text-sm text-forest-700">
              La formation peut démarrer à partir de 4 inscriptions acceptées dans ce groupe.
            </p>
          )}
          {k === 'lessons' && !r.id && (
            <label>
              Nombre de semaines, première comprise
              <input
                className="ctrl"
                type="number"
                min="1"
                max="52"
                value={repeat}
                onChange={(e) => weeks(e.target.value)}
              />
            </label>
          )}
          {k === 'enrollments' && r.courseId && (
            <div className="sm:col-span-2">
              <Overview
                d={d}
                courseId={r.courseId}
                groupId={r.cohortId}
                choose={(id) => set('cohortId', id)}
              />
            </div>
          )}
          {k === 'students' && r.id && (
            <div className="sm:col-span-2">
              <h3>Formations et groupes</h3>
              {d.enrollments
                .filter((e) => e.studentId === r.id)
                .map((e) => (
                  <details key={e.id}>
                    <summary>
                      {label(d, 'courses', e.courseId)} · {e.state}
                    </summary>
                    <Overview d={d} courseId={e.courseId} />
                  </details>
                ))}
            </div>
          )}
          {alternatives && (
            <section className="sm:col-span-2 rounded-xl p-3 bg-forest-50 space-y-2">
              <b>
                {alternatives.length
                  ? 'Créneaux disponibles · cliquez pour choisir'
                  : 'Aucun créneau compatible sur les 21 jours recherchés.'}
              </b>
              {alternatives.map((opt, i) => (
                <button
                  key={i}
                  type="button"
                  className="soft w-full"
                  onClick={() => {
                    update((s) => ({ ...s, ...opt }));
                    suggest(null);
                    warn('');
                  }}
                >
                  {date(opt.dayDate)} · {opt.starts} – {opt.ends} ·{' '}
                  {opt.roomId ? label(d, 'rooms', opt.roomId) : 'En ligne'}
                </button>
              ))}
            </section>
          )}
          {error && (
            <div className="danger sm:col-span-2" role="alert">
              {error}
            </div>
          )}
        </form>
      ) : (
        <div className="space-y-5">
          <Info {...{ r, k, d, user }} />
          {k === 'centers' && d.directors && (
            <section className="panel">
              <h3>Direction</h3>
              {d.directors
                .filter((x) => x.centerId === r.id)
                .map((x) => (
                  <p className="line" key={x.id}>
                    {x.name} · {x.email}
                  </p>
                ))}
              {!d.directors.some((x) => x.centerId === r.id) && 'Aucun directeur affecté.'}
            </section>
          )}
          {k === 'parents' && <Related {...{ k, r, ...common }} />}
          {k === 'lessons' && <Roll {...common} l={d.lessons.find((x) => x.id === r.id) || r} />}
          {k === 'exams' && user.role !== 'student' && <Questions items={r.questions || []} />}
          {k==="enrollments" && !r.id && role!=="student" && <label>Code de réduction ou parrainage<input className="w-full rounded-xl border p-3" value={r.couponCode||""} onChange={e=>set("couponCode",e.target.value)}/></label>}
          {k === 'enrollments' && role !== 'student' && <Overview d={d} courseId={r.courseId} />}
          {k === 'rooms' &&
            d.lessons
              .filter((l) => l.roomId === r.id)
              .map((l) => (
                <button key={l.id} className="line w-full" onClick={() => show(l, false, 'lessons')}>
                  {title('lessons', l, d)} · {l.ends}
                </button>
              ))}
        </div>
      )}
    </Modal>
  );
}

import Checkin from './checkin';
import { reference } from './controls';
import { Report } from './learning';
import { useState } from 'react';
import { Pick, options, roster, date, today, label, Badge } from './controls';
import { api } from '../lib/apiClient';
import { useToast } from './toast';
import { rate, averages } from './academy';
import { can, title } from '../lib/model';
import { period, navigate } from '../lib/calendar';
import {
  CalendarDays,
  CalendarCheck,
  Users,
  Clock,
  MapPin,
  ChevronLeft,
  ChevronRight,
  ChevronRight as Arrow,
} from 'lucide-react';
const statuses = ['Présent', 'Absent', 'En retard', 'Absence justifiée'];
const order = (a, b) => (a.dayDate + a.starts).localeCompare(b.dayDate + b.starts);
export function Roll({ d, l, user, show, refresh }) {
  const toast = useToast(),
    [changes, set] = useState({}),
    [busy, wait] = useState(false);
  const [grades, grade] = useState({});
  const grading = user.role === 'director' || (user.role === 'teacher' && user.id === l.teacherId);
  const report = <Report key={l.id} l={l} user={user} refresh={refresh} />;
  function clear() {
    set({});
    grade({});
  }
  const editable = can(user.role, 'attendance') && l.state !== 'Annulée';
  const marks = d.attendance.filter((a) => a.lessonId === l.id);
  const list = [
    ...new Set([...roster(d, l.cohortId).map((e) => e.studentId), ...marks.map((m) => m.studentId)]),
  ].map((sid) => {
    const old = marks.find((m) => m.studentId === sid);
    return {
      sid,
      old,
      participation: Object.hasOwn(grades, sid) ? grades[sid] : old?.participation || '',
      state: changes[sid] || old?.state,
      active: roster(d, l.cohortId).some((e) => e.studentId === sid),
    };
  });
  if (user.role === 'student')
    return (
      <section className="panel">
        {report}
        <div className="mt-3">
          {marks[0]?.participation && <b>Participation · {marks[0].participation}/5</b>}
        </div>
        <h3>Ma présence</h3>
        <Badge value={marks[0]?.state} />
        <p>{marks[0]?.note}</p>
      </section>
    );
  const diff = list.filter(
    (x) =>
      x.state &&
      (x.state !== x.old?.state ||
        (grading &&
          ['Présent', 'En retard'].includes(x.state) &&
          x.participation !== (x.old?.participation || ''))),
  );
  async function save() {
    wait(true);
    try {
      const resp = await api('/api/campus', {
        method: 'POST',
        json: {
          k: 'roll',
          input: {
            lessonId: l.id,
            items: diff.map((x) => ({
              studentId: x.sid,
              before: x.old?.state || null,
              state: x.state,
              ...(grading
                ? {
                    participation: x.participation || null,
                    beforeParticipation: x.old?.participation || null,
                  }
                : {}),
            })),
          },
        },
      });
      await refresh();
      clear();
      toast.success(diff.length + ' présence(s) enregistrée(s)');
      if (resp.failed) toast.info('Certains emails n’ont pas été envoyés.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="space-y-3">
      {report}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3>Feuille de présence</h3>
          {grading &&
            editable &&
            l.state === 'Programmée' &&
            (diff.length ? (
              <p>Enregistrez vos changements pour scanner un QR code.</p>
            ) : (
              <Checkin lessonId={l.id} refresh={refresh} />
            ))}
          <p className="text-sm">
            {list.filter((x) => x.state).length} / {list.length} renseignés
          </p>
        </div>
        {editable && list.length > 0 && (
          <button
            type="button"
            className="soft"
            disabled={busy}
            onClick={() =>
              set(Object.fromEntries(list.filter((x) => x.active).map((x) => [x.sid, 'Présent'])))
            }
          >
            Tout marquer présent
          </button>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        {statuses.map((s) => (
          <span key={s} className="text-sm">
            <Badge value={s} /> {list.filter((x) => x.state === s).length}
          </span>
        ))}
      </div>
      {grading && editable && (
        <p className="text-xs text-ink-600">
          Pour un étudiant présent ou en retard, vous pouvez noter la participation sur 5. Après
          enregistrement, ouvrez Détails pour évaluer l’oral et préciser le niveau.
        </p>
      )}
      {list.some(
        (x) => x.state?.startsWith('Abs') && (x.old?.oral || x.old?.observedLevel || x.old?.participation),
      ) && (
        <p className="rounded-xl bg-amber-50 p-3 text-amber-900">
          Enregistrer une absence efface les évaluations de cet étudiant pour cette séance.
        </p>
      )}
      {!list.length && <p>Aucun étudiant inscrit.</p>}
      {list.map(({ sid, state, old, active, participation }) => (
        <div className="line" key={sid}>
          <div className="min-w-[140px] flex-1">
            <b>{reference(d, 'students', sid)}</b>
            <p className="text-xs">{old?.note}</p>
            {old?.proof && (
              <a className="underline" href={old.proof}>
                Justificatif
              </a>
            )}
          </div>
          {editable && active ? (
            <>
              <div className="flex flex-wrap gap-1">
                {statuses.map((s, i) => (
                  <button
                    type="button"
                    key={s}
                    className={['mark m0', 'mark m1', 'mark m2', 'mark m3'][i]}
                    aria-pressed={state === s}
                    disabled={busy}
                    onClick={() => set({ ...changes, [sid]: s })}
                  >
                    {s}
                  </button>
                ))}
              </div>
              {grading && (
                <select
                  className="ctrl !w-auto !py-2 !text-xs"
                  aria-label={'Participation de ' + label(d, 'students', sid)}
                  value={['Présent', 'En retard'].includes(state) ? participation : ''}
                  disabled={busy || !['Présent', 'En retard'].includes(state)}
                  onChange={(e) => grade({ ...grades, [sid]: e.target.value })}
                >
                  <option value="">Participation</option>
                  {[1, 2, 3, 4, 5].map((n) => (
                    <option key={n} value={n}>
                      {n}/5
                    </option>
                  ))}
                </select>
              )}
              <button
                className="soft"
                type="button"
                disabled={busy || !!diff.length}
                onClick={() => show(old || { studentId: sid, lessonId: l.id }, true, 'attendance')}
              >
                Détails
              </button>
            </>
          ) : (
            <Badge value={state} />
          )}
        </div>
      ))}
      {editable && (
        <div className="sticky bottom-0 flex flex-wrap justify-end gap-2 border-t bg-white py-3">
          <button type="button" className="soft" disabled={busy || !diff.length} onClick={clear}>
            Annuler les changements
          </button>
          <button type="button" disabled={!diff.length || busy} className="action" onClick={save}>
            {busy ? 'Enregistrement…' : 'Enregistrer les présences (' + diff.length + ')'}
          </button>
        </div>
      )}
    </section>
  );
}
export function Attendance({ d, user, show, refresh }) {
  const [group, setGroup] = useState(''),
    [lesson, setLesson] = useState(''),
    [q, search] = useState('');
  const lessons = d.lessons.filter((l) => !group || l.cohortId === group).sort(order);
  const selected = lessons.find((l) => l.id === lesson);
  const mine = user.role === 'student';
  const rows = d.attendance
    .filter(
      (a) =>
        lessons.some((l) => l.id === a.lessonId) &&
        [label(d, 'students', a.studentId), label(d, 'lessons', a.lessonId), a.state]
          .join(' ')
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .sort((a, b) =>
      order(
        lessons.find((l) => l.id === b.lessonId),
        lessons.find((l) => l.id === a.lessonId),
      ),
    );
  return (
    <div className="space-y-5">
      <section className="panel grid gap-4 sm:grid-cols-2">
        <div>
          <p className="kicker">Groupe</p>
          <Pick
            items={options(d, 'cohorts')}
            placeholder="Tous les groupes"
            value={group}
            onChange={(v) => {
              setGroup(v);
              setLesson('');
            }}
          />
        </div>
        {!mine ? (
          <div>
            <p className="kicker">Séance</p>
            <Pick
              items={options(d, 'lessons', lessons)}
              value={lesson}
              placeholder="Choisir une séance"
              onChange={setLesson}
            />
          </div>
        ) : (
          <div>
            <p className="kicker">Ma présence</p>
            <strong className="text-3xl">{rate(rows)}</strong>
            <Checkin />
          </div>
        )}
      </section>
      {selected ? (
        <div className="panel">
          <Roll key={selected.id} {...{ d, user, show, refresh }} l={selected} />
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
            {statuses.map((s) => (
              <div className="panel" key={s}>
                <Badge value={s} />
                <p className="mt-2 text-2xl font-bold">{rows.filter((a) => a.state === s).length}</p>
              </div>
            ))}
          </div>
          <section className="panel">
            <h3>{mine ? 'Mon historique' : 'Historique des appels'}</h3>
            <input
              className="ctrl my-3"
              placeholder="Rechercher dans l’historique"
              value={q}
              onChange={(e) => search(e.target.value)}
            />
            {!rows.length && <p>Aucune présence enregistrée.</p>}
            {rows.map((a) => (
              <div className="line" key={a.id}>
                <div className="flex-1">
                  <b>
                    {!mine && <>{reference(d, 'students', a.studentId)} · </>}
                    {label(d, 'lessons', a.lessonId)}
                  </b>
                  <p>{a.note}</p>
                  {a.participation && <span className="counter">Participation · {a.participation}/5</span>}
                  {a.proof && (
                    <a href={a.proof} className="underline">
                      Justificatif
                    </a>
                  )}
                </div>
                <Badge value={a.state} />
                <button className="soft" onClick={() => show(a, !mine)}>
                  Détails
                </button>
              </div>
            ))}
          </section>
        </>
      )}
    </div>
  );
}
export function Results({ d, user, show, initial }) {
  const [id, select] = useState(+initial || ''),
    [q, search] = useState('');
  const exam = d.exams.find((x) => x.id === id),
    edit = can(user.role, 'results');
  const rows = d.results.filter((r) => !exam || r.examId === id);
  const data = rows.map((r) => ({ ...r, exam: d.exams.find((e) => e.id === r.examId) }));
  if (exam && edit)
    for (const e of roster(d, exam.cohortId))
      if (!rows.some((r) => r.studentId === e.studentId))
        data.push({ studentId: e.studentId, examId: id, exam });
  const visible = data.filter((r) =>
    (r.exam.name + ' ' + label(d, 'students', r.studentId)).toLowerCase().includes(q.toLowerCase()),
  );
  return (
    <div className="space-y-5">
      <div className="hero">
        <p>{exam ? label(d, 'cohorts', exam.cohortId) : 'Évaluations'}</p>
        <h1>{exam?.name || 'Résultats'}</h1>
        <div>
          {rows.filter((r) => r.state === 'Publiée').length} notes publiées ·{' '}
          {exam
            ? 'Barème sur ' + Number(exam.scale) + ' · Coefficient ' + Number(exam.weight)
            : 'Toutes les évaluations'}
        </div>
      </div>
      <section className="panel grid gap-4 sm:grid-cols-2">
        <Pick items={options(d, 'exams')} placeholder="Tous les examens" value={id} onChange={select} />
        <input
          className="ctrl"
          placeholder={edit ? 'Rechercher un étudiant ou un examen' : 'Rechercher un examen'}
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </section>
      {!exam && (
        <details className="panel" open={!edit}>
          <summary className="cursor-pointer font-semibold">Moyennes pondérées par groupe</summary>
          {averages(d, rows).map((s, i) => (
            <p className="mt-2" key={i}>
              {s}
            </p>
          ))}
        </details>
      )}
      <div className="panel">
        {edit && !exam && (
          <p className="mb-4 text-sm">Choisissez un examen pour saisir les notes des étudiants du groupe.</p>
        )}
        {!visible.length && <p>Aucun résultat à afficher.</p>}
        {visible.map((r) => (
          <div key={r.id || 's' + r.studentId} className="line">
            <div className="min-w-[160px] flex-1">
              <p className="kicker">
                {date(r.exam.dayDate)} · {label(d, 'cohorts', r.exam.cohortId)}
              </p>
              <b>{edit ? reference(d, 'students', r.studentId) : r.exam.name}</b>
              {edit && !exam && <p>{r.exam.name}</p>}
              <p className="text-sm text-ink-500">{r.note}</p>
            </div>
            <div className="w-32">
              <strong className="text-xl">{r.id ? Number(r.score) : '—'}</strong> / {Number(r.exam.scale)}
              <div className="mt-2 h-1.5 rounded-full bg-forest-50">
                <div
                  className="h-full rounded-full bg-pistachio-500"
                  style={{ width: (100 * (r.score || 0)) / r.exam.scale + '%' }}
                />
              </div>
            </div>
            <Badge value={r.state || 'À saisir'} />
            <button className="soft" onClick={() => show(r, edit, 'results')}>
              {edit ? (r.id ? 'Modifier' : 'Saisir') : 'Détails'}
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
export function Agenda({ d, rows, show }) {
  const [day, set] = useState(today),
    [mode, view] = useState('Semaine');
  const days = period(day, mode),
    start = days[0],
    now = today();
  const sessions = new Map(days.map((s) => [s, []]));
  let count = 0;
  for (const lesson of rows) {
    if (!sessions.has(lesson.dayDate)) continue;
    sessions.get(lesson.dayDate).push(lesson);
    count++;
  }
  function select(next) {
    if (/^\d{4}-\d\d-\d\d$/.test(next) && next >= '0002-01-01' && next <= '9998-12-31') set(next);
  }
  const caption =
    mode === 'Mois'
      ? new Date(start).toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' })
      : mode === 'Jour'
        ? date(day)
        : date(start) + ' – ' + date(days.at(-1));
  return (
    <section className="space-y-4">
      <div className="panel agenda">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button className="soft" aria-label="Précédent" onClick={() => select(navigate(day, mode, -1))}>
              <ChevronLeft size={18} />
            </button>
            <input
              aria-label="Date"
              className="ctrl !w-[152px]"
              type="date"
              min="0002-01-01"
              max="9998-12-31"
              value={day}
              onChange={(e) => select(e.target.value)}
            />
            <button className="soft" aria-label="Suivant" onClick={() => select(navigate(day, mode, 1))}>
              <ChevronRight size={18} />
            </button>
            <button className="soft" onClick={() => set(now)}>
              Aujourd’hui
            </button>
          </div>
          <div className="flex rounded-xl bg-forest-50 p-1" role="group" aria-label="Vue du planning">
            {['Jour', 'Semaine', 'Mois'].map((m) => (
              <button
                key={m}
                aria-pressed={mode === m}
                className={
                  'rounded-lg px-4 py-2 text-sm font-bold ' +
                  (mode === m ? 'bg-forest-800 text-white shadow-sm' : 'text-forest-700 hover:bg-forest-100')
                }
                onClick={() => view(m)}
              >
                {m}
              </button>
            ))}
          </div>
        </div>
        <div className="my-4 flex flex-wrap items-center gap-2" aria-live="polite">
          <CalendarDays className="text-forest-600" size={21} />
          <h2 className="text-lg font-bold text-forest-900 first-letter:uppercase">{caption}</h2>
          <span className="counter">
            {count} séance{count > 1 ? 's' : ''}
          </span>
        </div>
        {mode !== 'Jour' && (
          <div className="grid grid-cols-7 gap-1 sm:gap-2">
            {['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'].map((w) => (
              <div key={w} className="text-center text-xs font-bold text-forest-700">
                {w}
              </div>
            ))}
            {days.map((s) => {
              const n = sessions.get(s).length;
              return (
                <button
                  key={s}
                  className="day-tile"
                  data-busy={n > 0}
                  aria-current={s === now ? 'date' : undefined}
                  aria-pressed={s === day}
                  aria-label={date(s) + ', ' + n + ' séance' + (n > 1 ? 's' : '')}
                  style={s === start ? { gridColumnStart: 1 + ((new Date(s).getUTCDay() + 6) % 7) } : {}}
                  onClick={() => {
                    set(s);
                    view('Jour');
                  }}
                >
                  <b>{Number(s.slice(-2))}</b>
                  {n > 0 && (
                    <span>
                      {n}
                      <span className="hidden md:inline"> séance{n > 1 ? 's' : ''}</span>
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}
      </div>
      {!count && (
        <div className="panel flex items-center gap-3 font-semibold text-forest-700">
          <CalendarCheck />
          Aucune séance sur cette période.
        </div>
      )}
      {days
        .filter((s) => sessions.get(s).length)
        .map((s) => (
          <article key={s} className="panel">
            <h3>
              {new Date(s).toLocaleDateString('fr-FR', {
                weekday: 'long',
                day: 'numeric',
                month: 'long',
                timeZone: 'UTC',
              })}
              {s === now ? ' · Aujourd’hui' : ''}
            </h3>
            {sessions
              .get(s)
              .sort(order)
              .map((l) => (
                <button
                  key={l.id}
                  className="lesson-card line w-full text-left"
                  onClick={() => show(l, false, 'lessons')}
                >
                  <strong className="flex items-center gap-2 rounded-xl bg-forest-50 px-3 py-2 text-forest-800">
                    <Clock size={16} />
                    {l.starts} – {l.ends}
                  </strong>
                  <div className="min-w-[150px] flex-1">
                    <b className="text-base text-forest-900">{label(d, 'cohorts', l.cohortId)}</b>
                    <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-600">
                      <span className="flex items-center gap-1">
                        <Users size={15} />
                        {reference(d, 'teachers', l.teacherId)}
                      </span>
                      <span className="flex items-center gap-1">
                        <MapPin size={15} />
                        {l.mode}
                        {l.roomId ? ' · ' + label(d, 'rooms', l.roomId) : ''}
                      </span>
                    </div>
                  </div>
                  <Badge value={l.state} />
                  <span className="flex items-center gap-1 font-bold text-forest-700">
                    Présences <Arrow size={16} />
                  </span>
                </button>
              ))}
          </article>
        ))}
    </section>
  );
}

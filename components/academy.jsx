import Overview from './overview';
import { DashboardFinance } from './financialReport';
import RoomUsage from './roomUsage';
import { firstCount } from '../lib/availability';
import { Person, reference, label } from './controls';
import { Insights } from './learning';
import { useApi } from '../lib/apiClient';
import { useLive } from '../lib/realtime';
import Link from 'next/link';
import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { title } from '../lib/model';
const iso = (d) => d.toISOString().slice(0, 10);
const today = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Casablanca' });
const add = (s, n) => iso(new Date(Date.parse(s) + 86400000 * n));
const percent = (n, t) => (t ? Math.round((n * 100) / t) + ' %' : '—');
const minutes = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
export const duration = (ls) =>
  ls.filter((l) => l.state === 'Terminée').reduce((a, l) => a + minutes(l.ends) - minutes(l.starts), 0) / 60;
export const rate = (a) =>
  percent(a.filter((x) => ['Présent', 'En retard'].includes(x.state)).length, a.length);
export function averages(d, rows) {
  const totals = {};
  for (const r of rows.filter((r) => r.state === 'Publiée')) {
    const exam = d.exams.find((e) => e.id === r.examId);
    if (!exam) continue;
    const key = r.studentId + '-' + exam.cohortId;
    const t = (totals[key] ??= {
      sum: 0,
      w: 0,
      studentId: r.studentId,
      groupId: exam.cohortId,
    });
    t.sum += ((20 * r.score) / exam.scale) * exam.weight;
    t.w += Number(exam.weight);
  }
  return Object.values(totals).map((t) => (
    <>
      {reference(d, 'students', t.studentId)} · {label(d, 'cohorts', t.groupId)} · {(t.sum / t.w).toFixed(2)}
      /20
    </>
  ));
}
export function Calendar({ d, rows, open }) {
  const [when, set] = useState(today),
    [view, change] = useState('Semaine');
  const month = when.slice(0, 7) + '-01',
    base = view === 'Mois' ? month : when,
    offset = (new Date(base).getUTCDay() + 6) % 7;
  const start = add(base, view === 'Jour' ? 0 : -offset);
  const move = (n) => {
    const date = new Date(month);
    date.setUTCMonth(date.getUTCMonth() + n);
    set(view === 'Mois' ? iso(date) : add(when, n * (view === 'Jour' ? 1 : 7)));
  };
  return (
    <section className="panel mb-5">
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button className="soft" aria-label="Précédent" onClick={() => move(-1)}>
          <ChevronLeft size={16} />
        </button>
        <input
          aria-label="Date"
          type="date"
          className="ctrl max-w-[165px]"
          value={when}
          onChange={(e) => e.target.value && set(e.target.value)}
        />
        <button className="soft" aria-label="Suivant" onClick={() => move(1)}>
          <ChevronRight size={16} />
        </button>
        <button className="soft mr-auto" onClick={() => set(today())}>
          Aujourd’hui
        </button>
        {['Jour', 'Semaine', 'Mois'].map((v) => (
          <button key={v} onClick={() => change(v)} className={v === view ? 'action' : 'soft'}>
            {v}
          </button>
        ))}
      </div>
      <div className="overflow-auto">
        <div className={view === 'Jour' ? '' : 'grid min-w-[770px] grid-cols-7 gap-1'}>
          {Array.from({ length: view === 'Mois' ? 42 : view === 'Semaine' ? 7 : 1 }, (_, i) => {
            const day = add(start, i);
            return (
              <div
                key={day}
                className={
                  'min-h-[94px] rounded-lg border p-1.5 text-xs ' +
                  (today() === day ? 'border-pistachio-400 bg-pistachio-50' : 'border-forest-100')
                }
              >
                <b>
                  {new Date(day).toLocaleDateString('fr-FR', {
                    weekday: 'short',
                    day: 'numeric',
                    month: 'short',
                    timeZone: 'UTC',
                  })}
                </b>
                {rows
                  .filter((r) => r.dayDate === day)
                  .sort((a, b) => a.starts.localeCompare(b.starts))
                  .map((l) => (
                    <button
                      key={l.id}
                      onClick={() => open(l)}
                      className={
                        'mt-2 block w-full break-words rounded-lg p-2 text-left ' +
                        (l.state === 'Annulée'
                          ? 'bg-red-50 line-through'
                          : l.state === 'Terminée'
                            ? 'bg-forest-50'
                            : 'bg-pistachio-100')
                      }
                    >
                      <strong>
                        {l.starts} – {l.ends}
                      </strong>
                      <br />
                      {d.cohorts.find((g) => g.id === l.cohortId)?.name}
                      <br />
                      {d.rooms.find((x) => x.id === l.roomId)?.name || l.mode}
                    </button>
                  ))}
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
function Bars({ label, items }) {
  const max = Math.max(1, ...Object.values(items));
  return (
    <section className="panel">
      <h3 className="mb-4 font-bold">{label}</h3>
      {!Object.keys(items).length && 'Aucune donnée sur cette période.'}
      {Object.entries(items).map(([k, n]) => (
        <div key={k} className="mb-3">
          <div className="flex justify-between text-sm">
            <span>{k}</span>
            <b>{n}</b>
          </div>
          <div className="mt-1 h-2 rounded bg-paper">
            <div className="h-full rounded bg-pistachio-500" style={{ width: (n * 100) / max + '%' }} />
          </div>
        </div>
      ))}
    </section>
  );
}
export function Dashboard({ d, user }) {
  const day = today(),
    [period, set] = useState('');
  const inside = (s) => !!s && s.startsWith(period);
  const admin = ['director', 'receptionist'].includes(user.role),
    student = user.role === 'student',
    teacher = user.role === 'teacher';
  const ls = (d.lessons || []).filter((l) => inside(l.dayDate) && (!teacher || l.teacherId === user.id));
  const att = d.attendance?.filter((a) => ls.some((l) => l.id === a.lessonId && l.state !== 'Annulée')) || [];
  const regs = d.enrollments?.filter((e) => inside(e.registered)) || [];
  const booked = (d.lessons || [])
    .filter((l) => !teacher || l.teacherId === user.id)
    .filter((l) => l.dayDate === day && l.state !== 'Annulée');
  const renewed = regs.filter(
    (e) =>
      !e.transferred &&
      ['Terminée', 'Acceptée', 'Abandonnée'].includes(e.state) &&
      d.enrollments.some(
        (x) =>
          x.studentId === e.studentId &&
          x.id < e.id &&
          !x.transferred &&
          x.courseId === e.courseId &&
          x.state === 'Terminée',
      ),
  ).length;
  const stats =
    user.role === 'super_admin'
      ? { Centres: d.centers.length, Directeurs: d.directors.length }
      : {
          ...(admin
            ? {
                'Étudiants actifs': d.students.filter((s) => s.state === 'Actif').length,
                'Nouveaux inscrits (1ʳᵉ inscription)': firstCount(d.enrollments, period),
                'Nouveaux comptes': d.students.filter((s) => inside(s.createdAt)).length,
                Réinscriptions: renewed,
                Professeurs: d.teachers.length,
                'Professeurs présents aujourd’hui': new Set(
                  booked.filter((l) => l.teacherPresent === 1).map((l) => l.teacherId),
                ).size,
                Formations: d.courses.length,
                'Part des salles réservées aujourd’hui': percent(
                  new Set(booked.map((l) => l.roomId).filter(Boolean)).size,
                  d.rooms.length,
                ),
              }
            : {}),
          Groupes: d.cohorts.length,
          ...(!teacher
            ? { 'Demandes en attente': regs.filter((e) => e.state === 'En attente').length }
            : { 'Heures effectuées': duration(ls).toFixed(1) }),
          'Cours aujourd’hui': booked.length,
          Annulations: ls.filter((l) => l.state === 'Annulée').length,
          'Taux de présence': rate(att),
          Présences: att.filter((a) => a.state === 'Présent').length,
          Absences: att.filter((a) => a.state.startsWith('Abs')).length,
        };
  const languages = Object.create(null),
    months = {};
  for (const e of regs) {
    const level = d.levels.find((x) => x.id === d.courses.find((c) => c.id === e.courseId)?.levelId);
    const lang = d.courses.find((c) => c.id === e.courseId)?.name;
    if (e.state === 'Acceptée' && lang) languages[lang] = (languages[lang] || 0) + 1;
    if (['Acceptée', 'Terminée'].includes(e.state)) {
      const key = e.registered.slice(0, 7);
      months[key] = (months[key] || 0) + 1;
    }
  }
  const contacts = useApi(student || teacher ? '/api/messages/conversations' : null);
  const notices = useApi(student || teacher ? '/api/notifications' : null);
  useLive(() => {
    if (student || teacher) {
      contacts.refresh();
      notices.refresh();
    }
  });
  return (
    <div className="space-y-5">
      <section className="flex flex-wrap items-center justify-between gap-5 rounded-3xl bg-forest-900 p-7 text-white">
        <div>
          <div className="mb-2 flex items-center gap-2 text-sm text-pistachio-300">
            {d.centers.length === 1 && d.centers[0].logo && (
              <img src={d.centers[0].logo} className="h-8 w-8 rounded-lg object-cover" alt="" />
            )}
            {user.role === 'super_admin' ? 'Administration générale' : d.centers[0]?.name} · {day}
          </div>
          <h1 className="text-2xl font-bold">
            Bonjour, <Person name={user.fullName} src={user.avatarUrl} />
          </h1>
        </div>
        {d.lessons && (
          <div className="flex flex-wrap items-end gap-2">
            <label className="text-xs">
              Activité mensuelle
              <input
                className="ctrl mt-1 block"
                type="month"
                value={period.length === 7 ? period : ''}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            {admin && (
              <button className="soft" onClick={() => set(day)}>
                Aujourd’hui
              </button>
            )}
            {period && (
              <button className="soft" onClick={() => set('')}>
                Tout afficher
              </button>
            )}
          </div>
        )}
      </section>
      {user.role === 'director' && <DashboardFinance period={period} />}
      {admin && <RoomUsage {...{ d, period }} />}
      {admin && <Insights d={d} period={period} />}
      {student && (
        <Link className="action" href="/campus/progress">
          Ma progression et mon cahier de cours →
        </Link>
      )}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {Object.entries(stats).map(([k, v]) => (
          <div key={k} className="panel">
            <p className="text-sm text-ink-500">{k}</p>
            <p className="mt-2 text-2xl font-bold text-forest-900">{v}</p>
          </div>
        ))}
      </div>
      {user.role === 'super_admin' ? (
        <>
          <Overview compact />
          <Link href="/campus/centers" className="action">
            Gérer les centres
          </Link>
        </>
      ) : (
        <>
          <div className="grid gap-5 md:grid-cols-2">
            <section className="panel">
              <Link className="font-bold" href="/campus/lessons">
                Prochaines séances →
              </Link>
              {!ls.some((l) => l.dayDate >= day && l.state === 'Programmée') && (
                <p className="mt-4 text-sm">Aucun cours prévu.</p>
              )}
              {ls
                .filter((l) => l.dayDate >= day && l.state === 'Programmée')
                .sort((a, b) => (a.dayDate + a.starts).localeCompare(b.dayDate + b.starts))
                .slice(0, 6)
                .map((l) => (
                  <div key={l.id} className="mt-3 rounded-xl bg-paper p-3 text-sm">
                    {title('lessons', l, d)} · {d.rooms.find((r) => r.id === l.roomId)?.name || l.mode}
                  </div>
                ))}
            </section>
            {student ? (
              <section className="panel">
                <Link className="font-bold" href="/campus/results">
                  Moyennes par groupe →
                </Link>
                {d.results
                  .slice(-3)
                  .reverse()
                  .map((r) => {
                    const exam = d.exams.find((e) => e.id === r.examId);
                    return (
                      <p key={r.id} className="mt-3 text-sm">
                        {exam?.name} · {r.score}/{exam?.scale}
                      </p>
                    );
                  })}
                {averages(d, d.results).map((t, i) => (
                  <p className="mt-3" key={i}>
                    {t}
                  </p>
                ))}
                <Link href="/campus/courses" className="action mt-6">
                  Voir les formations
                </Link>
              </section>
            ) : (
              <Bars
                label="Appels enregistrés"
                items={Object.fromEntries(
                  ['Présent', 'Absent', 'En retard', 'Absence justifiée'].map((s) => [
                    s,
                    att.filter((a) => a.state === s).length,
                  ]),
                )}
              />
            )}
          </div>
          {(student || teacher) && (
            <div className="grid gap-5 md:grid-cols-2">
              <div className="panel">
                <Link className="font-bold" href={'/' + user.role + '/messages'}>
                  Messages récents →
                </Link>
                {!contacts.data?.contacts.some((c) => c.lastMessageAt) && (
                  <p className="mt-3 text-sm">Aucun message.</p>
                )}
                {contacts.data?.contacts
                  .filter((c) => c.lastMessageAt && !c.archived)
                  .slice(0, 3)
                  .map((c) => (
                    <p key={c.id} className="mt-3 truncate text-sm">
                      <Person name={c.fullName} src={c.avatarUrl} /> · {c.lastPreview}
                    </p>
                  ))}
              </div>
              <div className="panel">
                <h3 className="font-bold">Notifications récentes</h3>
                {!notices.data?.notifications.length && <p className="mt-3 text-sm">Aucune notification.</p>}
                {notices.data?.notifications.slice(0, 3).map((n) => (
                  <p key={n.id} className="mt-3 text-sm">
                    {n.title} · {n.body}
                  </p>
                ))}
              </div>
            </div>
          )}
          {admin && (
            <div className="grid gap-5 md:grid-cols-2">
              <Bars label="Inscriptions actives par formation" items={languages} />
              <Bars label="Inscriptions par mois" items={months} />
            </div>
          )}
        </>
      )}
    </div>
  );
}

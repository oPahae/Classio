import TeacherGroups from '../../components/teacherGroups';
import { Editor } from '../../components/editor';
import { Withdrawal, StudentProfile } from '../../components/studentSpace';
import { Person, people, reference } from '../../components/controls';
import { Progress } from '../../components/learning';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { Plus, SlidersHorizontal, Search, Eye, Pencil, UserPlus, ArrowUpRight, Trash2 } from 'lucide-react';
import { Dashboard } from '../../components/academy';
import { Modal, ConfirmModal } from '../../components/ui';
import { getUserFromReq } from '../../lib/auth';
import { entities, roles, menu, fields, can, title } from '../../lib/model';
import { api, useApi } from '../../lib/apiClient';
import { useLive } from '../../lib/realtime';
import { useToast } from '../../components/toast';
import { today, Pick, Slot, Badge, options, label, roster, date } from '../../components/controls';
import { Agenda, Roll, Results, Attendance } from '../../components/teaching';
import { Overview, Details, Info, Related } from '../../components/details';
import Catalog from '../../components/catalog';
export async function getServerSideProps({ req, params }) {
  const user = await getUserFromReq(req);
  if (!user) return { redirect: { destination: '/login', permanent: false } };
  const k = params.module;
  if (k !== 'dashboard' && !menu[user.role].split(' ').includes(k)) return { notFound: true };
  return { props: { k, user } };
}
export default function Campus({ k, user, onIdentity }) {
  const { data: d, error, refresh } = useApi('/api/campus');
  const route = useRouter();
  useLive(refresh);
  const avatar = d?.profile?.[0]?.avatar;
  useEffect(() => {
    if (user.role === 'student' && avatar && !user.avatarUrl) onIdentity({ ...user, avatarUrl: avatar });
  }, [avatar, user, onIdentity]);
  return (
    <>
      {error ||
        (!d ? (
          'Chargement…'
        ) : k === 'dashboard' ? (
          <Dashboard d={d} user={user} />
        ) : k === 'progress' ? (
          <Progress own d={d} sid={user.id} />
        ) : k === 'courses' && user.role === 'student' ? (
          <Catalog d={d} refresh={refresh} />
        ) : (
          <Workspace key={route.asPath} {...{ k, d, user, refresh }} />
        ))}
    </>
  );
}
const detailed = ['students', 'teachers', 'cohorts'];
function Workspace({ k, d, user, refresh }) {
  const router = useRouter(),
    [stack, push] = useState([]),
    [completed, offer] = useState(null);
  const withdrawn =
    k === 'enrollments' &&
    user.role === 'director' &&
    d.enrollments.find((e) => e.id === Number(router.query.abandon) && e.withdrawnAt);
  const active = stack.at(-1) || (withdrawn ? { k, r: withdrawn, write: false } : null);
  const id = Number(router.query.fiche),
    r = d[k].find((x) => x.id === id);
  function show(r = {}, write = false, t = k) {
    const initial = {
      ...Object.fromEntries(
        fields(t)
          .filter((f) => ['state', 'consent'].includes(f.key))
          .map((f) => [f.key, f.type.split('|')[0]]),
      ),
    };
    if (['exams', 'lessons'].includes(t)) initial.dayDate = today();
    if (t === 'cohorts') initial.firstDay = today();
    if (t === 'exams') Object.assign(initial, { scale: 20, weight: 1, questions: [] });
    push((s) => [...s, { k: t, r: { ...initial, ...r }, write }]);
  }
  const close = (saved = false) =>
    !stack.length && withdrawn
      ? router.replace('/campus/enrollments', undefined, { shallow: true })
      : push((s) => (saved === true && s.length > 1 && s.at(-2).k === s.at(-1).k ? [] : s.slice(0, -1)));
  const common = { d, user, show, refresh };
  const detail = detailed.includes(k) && id;
  return (
    <>
      {detail ? (
        r ? (
          <Details {...common} k={k} r={r} />
        ) : (
          <Link href={'/campus/' + k}>Fiche indisponible · Retour</Link>
        )
      ) : k === 'attendance' ? (
        <Attendance {...common} />
      ) : k === 'results' ? (
        <Results {...common} initial={router.query.exam} />
      ) : k === 'centers' && user.role === 'director' ? (
        <Settings r={d.centers[0]} {...common} />
      ) : (
        <Directory {...common} k={k} />
      )}
      {active && <Editor key={stack.length} {...common} box={active} close={close} offer={offer} />}
      <ConfirmModal
        open={!!completed}
        title="Inscription terminée"
        message="Souhaitez-vous préparer le certificat de fin de formation maintenant ?"
        confirmLabel="Préparer le certificat"
        onClose={() => offer(null)}
        onConfirm={() => {
          router.push(
            '/certificates?student=' + completed.studentId + '&enrollment=' + completed.enrollmentId,
          );
          offer(null);
        }}
      />
    </>
  );
}
function Settings({ r, d, user, show }) {
  return (
    <div className="space-y-5">
      <div className="hero flex flex-wrap items-center gap-5">
        {r.logo && <img className="h-20 w-20 rounded-2xl bg-white object-contain p-2" alt="" src={r.logo} />}
        <div className="flex-1">
          <p>Paramètres de l’établissement</p>
          <h1>{r.name}</h1>
          {r.city}
        </div>
        <button className="soft" onClick={() => show(r, true)}>
          Modifier le centre
        </button>
      </div>
      <section className="panel">
        <h3>Coordonnées du centre</h3>
        <Info k="centers" {...{ r, d, user }} />
      </section>
      <div className="grid gap-4 sm:grid-cols-3">
        {['reception', 'rooms', 'courses'].map((t) => (
          <Link href={'/campus/' + t} className="panel" key={t}>
            <p className="kicker">{entities[t][0]}</p>
            <strong className="flex justify-between text-2xl">
              {d[t].length}
              <ArrowUpRight />
            </strong>
          </Link>
        ))}
      </div>
    </div>
  );
}
function Directory({ k, d, user, show, refresh }) {
  const [expanded, toggle] = useState(false);
  const [q, search] = useState(''),
    [filter, set] = useState({}),
    [page, go] = useState(0);
  const edit = can(user.role, k),
    router = useRouter(),
    mine = user.role === 'student';
  const teacherPlan = k === 'lessons' && user.role === 'teacher';
  const cols = fields(k).filter(
    (f) =>
      !['file', 'image', 'password', 'questions', 'area'].includes(f.type) &&
      (!mine || f.key !== 'studentId') &&
      (!roles[k] || edit || d[k].some((r) => r[f.key] != null)),
  );
  const value = (r, f) =>
    f.ref ? (f.key === 'cohortId' && r.groupName) || label(d, f.ref, r[f.key]) : (r[f.key] ?? '—');
  const rows = d[k]
    .filter(
      (r) =>
        (!teacherPlan || r.teacherId === user.id) &&
        Object.entries(filter).every(([key, v]) => !v || String(r[key]) === String(v)) &&
        [
          r.name,
          r.email,
          ...cols.map((f) => value(r, f)),
          k === 'students' ? 'CL-' + String(r.id).padStart(5, '0') : '',
        ]
          .join(' ')
          .toLowerCase()
          .includes(q.toLowerCase()),
    )
    .reverse();
  if (k === 'profile') return <StudentProfile {...{ user, d, show }} />;
  const detail = detailed.includes(k);
  const open = (r) => (detail ? router.push('/campus/' + k + '?fiche=' + r.id) : show(r));
  const count = Math.max(1, Math.ceil(rows.length / 12)),
    index = Math.min(page, count - 1);
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="kicker">{d.centers.length === 1 ? d.centers[0].name : 'Classio'}</p>
          <h1 className="text-2xl font-bold">
            {entities[k][0]} <span className="counter">{rows.length}</span>
          </h1>
        </div>
        {edit && k !== 'profile' && (
          <button
            className="action"
            onClick={() => show(Object.fromEntries(Object.entries(filter).filter(([, v]) => v)), true)}
          >
            <Plus size={16} />
            Ajouter
          </button>
        )}
      </div>
      {teacherPlan && (
        <TeacherGroups
          {...{ d, user }}
          selected={filter.cohortId}
          choose={(cohortId) => {
            set({ ...filter, cohortId });
            go(0);
          }}
        />
      )}
      {k !== 'profile' && (
        <section className="filters grid items-start gap-2 sm:grid-cols-2 xl:grid-cols-4">
          <label className="relative">
            <Search size={17} className="absolute left-3 top-3.5 text-forest-600" />
            <input
              className="ctrl"
              aria-label="Rechercher"
              style={{ paddingLeft: 38 }}
              placeholder="Rechercher…"
              value={q}
              onChange={(e) => {
                search(e.target.value);
                go(0);
              }}
            />
          </label>
          {cols.some((f) => f.ref || f.type.includes('|')) && (
            <button className="soft filter-toggle" aria-expanded={expanded} onClick={() => toggle(!expanded)}>
              <SlidersHorizontal size={16} />
              Filtres{' '}
              {Object.entries(filter).filter(([key, v]) => v && (!teacherPlan || key !== 'cohortId'))
                .length || ''}
            </button>
          )}
          <div className={expanded ? 'contents' : 'hidden sm:contents'}>
            {cols
              .filter(
                (f) =>
                  (f.ref || f.type.includes('|')) &&
                  (!teacherPlan || !['cohortId', 'teacherId'].includes(f.key)),
              )
              .map((f) => {
                const change = (v) => {
                  set({ ...filter, [f.key]: v });
                  go(0);
                };
                return f.ref ? (
                  <Pick
                    key={f.key}
                    items={options(d, f.ref)}
                    placeholder={f.label + ' · Tous'}
                    onChange={change}
                    value={filter[f.key]}
                  />
                ) : (
                  <select
                    key={f.key}
                    className="ctrl"
                    aria-label={f.label}
                    value={filter[f.key] || ''}
                    onChange={(e) => change(e.target.value)}
                  >
                    <option value="">{f.label} · Tous</option>
                    {f.type.split('|').map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                );
              })}
          </div>
        </section>
      )}
      {k === 'lessons' ? (
        <Agenda {...{ d, rows, show }} />
      ) : (
        <>
          <section className="overflow-auto rounded-2xl border border-forest-100 bg-white shadow-card">
            <table className="w-full text-left text-sm">
              <thead>
                <tr>
                  {cols.slice(0, 5).map((f) => (
                    <th key={f.key}>{f.label}</th>
                  ))}
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.slice(index * 12, index * 12 + 12).map((r) => (
                  <tr key={r.id} className="cursor-pointer" onClick={() => open(r)}>
                    {cols.slice(0, 5).map((f, i) => (
                      <td key={f.key}>
                        {!i && people.includes(k) ? (
                          <Person row={r} />
                        ) : people.includes(f.ref) ? (
                          reference(d, f.ref, r[f.key])
                        ) : f.key === 'state' ? (
                          <Badge value={r.state} />
                        ) : f.type === 'date' ? (
                          date(r[f.key])
                        ) : (
                          value(r, f)
                        )}
                        {!i && k === 'students' && (
                          <small className="block text-ink-500">CL-{String(r.id).padStart(5, '0')}</small>
                        )}
                        {!i && k === 'cohorts' && !mine && (
                          <small className="block text-ink-500">
                            {r.enrolled} / {r.capacity} inscrits
                            {r.previousTeachers?.length > 0 && (
                              <span className="block text-amber-800">
                                Choisir un professeur · anciens intervenants :{' '}
                                {r.previousTeachers
                                  .map((id) => d.teachers.find((t) => t.id === id)?.name)
                                  .join(', ')}
                              </span>
                            )}
                            {d.assignments
                              .filter((a) => a.cohortId === r.id)
                              .map((a) => (
                                <span key={a.id} className="block">
                                  {d.teachers.find((t) => t.id === a.teacherId)?.name}
                                </span>
                              ))}
                            <span
                              className={
                                'block font-semibold ' + (r.ready ? 'text-forest-700' : 'text-amber-700')
                              }
                            >
                              {r.startedAt
                                ? 'Formation démarrée'
                                : r.ready
                                  ? 'Prêt à démarrer'
                                  : 'En attente · ' + (4 - r.enrolled) + ' inscription(s) manquante(s)'}
                            </span>
                          </small>
                        )}
                      </td>
                    ))}
                    <td onClick={(e) => e.stopPropagation()}>
                      <div className="flex flex-wrap items-center gap-2">
                        <button className="soft" onClick={() => open(r)}>
                          <Eye size={15} /> Fiche
                        </button>
                        {k === 'enrollments' && mine && r.state === 'Acceptée' && (
                          <Withdrawal {...{ r, d, refresh }} />
                        )}
                        {edit && !r.transferred && !r.withdrawnAt && (
                          <button className="soft" onClick={() => show(r, true)}>
                            <Pencil size={15} /> Modifier
                          </button>
                        )}
                        {k === 'cohorts' && edit && d.assignments.some((a) => a.cohortId === r.id) && (
                          <button
                            className="soft"
                            onClick={() =>
                              show(
                                d.assignments.find((a) => a.cohortId === r.id),
                                true,
                                'assignments',
                              )
                            }
                          >
                            Changer de professeur
                          </button>
                        )}
                        {k === 'cohorts' && edit && !d.assignments.some((a) => a.cohortId === r.id) && (
                          <button
                            className="soft"
                            onClick={() => show({ cohortId: r.id }, true, 'assignments')}
                          >
                            <UserPlus size={15} /> Affecter
                          </button>
                        )}
                        {k === 'teachers' && mine && (
                          <Link className="soft" href={'/student/teacher/' + r.id}>
                            Avis
                          </Link>
                        )}
                        {k === 'exams' && (
                          <Link className="soft" href={'/campus/results?exam=' + r.id}>
                            Résultats
                          </Link>
                        )}
                        {edit &&
                          k === 'enrollments' &&
                          ['Terminée', 'Annulée', 'Refusée', 'Abandonnée'].includes(r.state) && (
                            <button
                              className="soft"
                              onClick={() => show({ studentId: r.studentId, courseId: r.courseId }, true)}
                            >
                              Réinscrire
                            </button>
                          )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <p className="p-10 text-center">Aucun élément à afficher.</p>}
          </section>
          {count > 1 && (
            <div className="flex items-center justify-end gap-3">
              <button className="soft" disabled={!index} onClick={() => go(index - 1)}>
                Précédent
              </button>
              {index + 1} / {count}
              <button className="soft" disabled={index === count - 1} onClick={() => go(index + 1)}>
                Suivant
              </button>
            </div>
          )}
        </>
      )}
    </div>
  );
}

Campus.shell = {
  title: ({ k, user }) => (k === 'centers' && user.role === 'director' ? 'Paramètres' : entities[k][0]),
  wide: true,
};

import { BookOpen, Users, Check } from 'lucide-react';

export default function TeacherGroups({ d, user, selected, choose }) {
  const assigned = new Set(d.assignments.filter((a) => a.teacherId === user.id).map((a) => a.cohortId));
  const groups = d.cohorts
    .filter((g) => assigned.has(g.id))
    .sort((a, b) => a.name.localeCompare(b.name, 'fr', { numeric: true }));
  const courses = d.courses
    .map((c) => ({ ...c, groups: groups.filter((g) => g.courseId === c.id) }))
    .filter((c) => c.groups.length);
  return (
    <section className="panel space-y-4" aria-label="Mes groupes par formation">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-forest-900">Mes groupes par formation</h2>
          <p className="text-sm text-ink-600">Choisissez un groupe pour afficher ses séances.</p>
        </div>
        <button className={!selected ? 'action' : 'soft'} aria-pressed={!selected} onClick={() => choose(null)}>
          <Users size={16} />
          Tous mes groupes ({groups.length})
        </button>
      </div>
      {!courses.length && <p className="text-sm">Aucun groupe affecté pour le moment.</p>}
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(min(100%,295px),1fr))' }}>
        {courses.map((c) => (
          <article className="rounded-2xl border border-forest-100 bg-forest-50 p-4" key={c.id}>
            <div className="flex items-start gap-3">
              <span className="bg-white text-forest-700 rounded-xl p-2">
                <BookOpen size={21} />
              </span>
              <div>
                <h4 className="text-base font-bold text-forest-900">{c.name}</h4>
                <p className="text-xs mt-1 text-forest-700">{[c.levelText, c.mode].filter(Boolean).join(' · ')}</p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              {c.groups.map((g) => (
                <button
                  type="button"
                  key={g.id}
                  aria-pressed={selected === g.id}
                  onClick={() => choose(g.id === selected ? null : g.id)}
                  className={selected === g.id ? 'action' : 'soft'}
                >
                  {selected === g.id ? <Check size={16} /> : <Users size={16} />}
                  {g.name} {!g.ready && ' · En attente (' + g.enrolled + '/4)'}
                </button>
              ))}
            </div>
          </article>
        ))}
      </div>
    </section>
  );
}

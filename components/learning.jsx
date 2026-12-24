import { useState } from 'react';
import {
  TrendingUp,
  Users,
  BookOpenCheck,
  CalendarDays,
  CheckCircle2,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react';
import { indicators, evolution } from '../lib/metrics';
import { Pick, options, date, label } from './controls';
import { api } from '../lib/apiClient';
import { useToast } from './toast';

const percent = (n, t) => (t ? Math.round((n * 100) / t) + ' %' : '—');
const num = (n) => (n == null ? '—' : n.toLocaleString('fr-FR', { maximumFractionDigits: 1 }));
const month = (s) =>
  new Date(s + '-01').toLocaleDateString('fr-FR', { month: 'long', year: 'numeric', timeZone: 'UTC' });
export function Insights({ d, period }) {
  const m = indicators(d, period);
  return (
    <section className="panel">
      <div className="flex flex-wrap justify-between gap-2">
        <h3>Suivi du centre</h3>
        <span className="kicker">
          {period ? (period.length === 10 ? date(period) : month(period)) : 'Toutes les périodes'}
        </span>
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          [Users, 'Professeurs présents', m.present, m.pending + ' séance(s) sans déclaration'],
          [
            TrendingUp,
            'Renouvellement',
            percent(m.renewed, m.finished),
            m.renewed + ' sur ' + m.finished + ' inscriptions terminées',
          ],
          [
            CalendarDays,
            'Abandon',
            percent(m.abandoned, m.total),
            m.abandoned + ' sur ' + m.total + ' inscriptions',
          ],
        ].map(([Icon, s, v, h]) => (
          <div className="rounded-2xl bg-forest-50 p-4" key={s}>
            <p className="flex items-center gap-2 text-sm font-bold text-forest-700">
              <Icon size={17} />
              {s}
            </p>
            <p className="my-2 text-3xl font-bold text-forest-900">{v}</p>
            <p className="text-xs text-ink-600">{h}</p>
          </div>
        ))}
        <div className="rounded-2xl border border-forest-100 p-4">
          <b className="text-sm text-forest-800">Séances par formule</b>
          {m.modes.map(({ mode, n }) => (
            <div key={mode} className="mt-1 text-xs">
              <div className="flex justify-between">
                {mode}
                <b>{n}</b>
              </div>
              <div className="mt-1 h-1.5 rounded-full bg-forest-50">
                <div
                  className="h-full rounded-full bg-forest-600"
                  style={{ width: (100 * n) / (m.sessions || 1) + '%' }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
      <details className="mt-2 text-sm text-ink-600">
        <summary>Comment lire ces chiffres ?</summary>
        <p>
          Les inscriptions sont regroupées par date d’inscription. Un renouvellement correspond à une formation
          terminée suivie d’une nouvelle inscription validée de la même personne à cette formation. Les transferts
          identifiés sont exclus.
        </p>
        <p>
          Le taux d’abandon porte sur les inscriptions acceptées, terminées ou marquées « Abandonnée ». Un tiret
          indique que le taux ne peut pas être calculé.
        </p>
        <p>
          Chaque professeur déclaré présent compte une seule fois dans la période. Les séances annulées sont
          exclues. Absence du professeur déclarée pour {m.absent} séance(s).
        </p>
      </details>
    </section>
  );
}
export function Report({ l, user, refresh }) {
  const toast = useToast();
  const [draft, set] = useState(null),
    [busy, wait] = useState(false);
  const editor =
    l.state !== 'Annulée' && (user.role === 'director' || (user.role === 'teacher' && user.id === l.teacherId));
  async function save() {
    wait(true);
    try {
      await api('/api/campus', { method: 'POST', json: { k: 'report', input: draft } });
      await refresh();
      set(null);
      toast.success('Compte rendu enregistré.');
    } catch (e) {
      toast.error(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <section className="rounded-2xl border border-forest-100 bg-forest-50 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <strong className="flex gap-2 items-center text-forest-800">
          <BookOpenCheck size={20} />
          Compte rendu de séance
        </strong>
        {editor && !draft && (
          <button
            className="soft"
            type="button"
            onClick={() =>
              set({
                lessonId: l.id,
                revision: l.reportRevision,
                taught: l.taught || '',
                exercises: l.exercises || '',
                teacherPresent: l.teacherPresent ?? null,
              })
            }
          >
            {l.reportRevision ? 'Modifier le compte rendu' : 'Saisir le compte rendu'}
          </button>
        )}
      </div>
      {draft && editor ? (
        <div className="space-y-3 mt-4 text-sm">
          <label className="block font-semibold">
            Présence du professeur
            <select
              value={draft.teacherPresent ?? ''}
              className="ctrl mt-1"
              onChange={(e) => set({ ...draft, teacherPresent: e.target.value === '' ? null : +e.target.value })}
            >
              <option value="">Non renseignée</option>
              <option value="1">Présent</option>
              <option value="0">Absent</option>
            </select>
          </label>
          {['taught', 'exercises'].map((k, i) => (
            <label className="block font-semibold" key={k}>
              {i ? 'Exercices et supports utilisés' : 'Contenu enseigné'}
              <textarea
                maxLength={6000}
                rows={i ? 2 : 4}
                className="ctrl mt-1 font-normal"
                placeholder={i ? 'Exercices, pages du manuel…' : 'Leçon, notions abordées, vocabulaire…'}
                value={draft[k]}
                onChange={(e) => set({ ...draft, [k]: e.target.value })}
              />
            </label>
          ))}
          <p>Les deux textes sont visibles par les étudiants du groupe.</p>
          <div className="flex flex-wrap justify-end gap-2">
            <button type="button" className="soft" disabled={busy} onClick={() => set(null)}>
              Annuler
            </button>
            <button type="button" className="action" disabled={busy} onClick={save}>
              <CheckCircle2 size={16} />
              Enregistrer le compte rendu
            </button>
          </div>
        </div>
      ) : (
        <div className="mt-2 space-y-2 text-sm">
          {user.role !== 'student' && (
            <span className="counter">
              Professeur ·{' '}
              {l.teacherPresent == null ? 'Présence non renseignée' : l.teacherPresent ? 'Présent' : 'Absent'}
            </span>
          )}
          <p className="whitespace-pre-wrap break-words">{l.taught || 'Contenu non renseigné.'}</p>
          {l.exercises && (
            <p className="whitespace-pre-wrap break-words">
              <b>Exercices et supports</b>
              <br />
              {l.exercises}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
export function Progress({ d, sid, own = false }) {
  const [group, set] = useState('');
  const ids = new Set(d.enrollments.filter((e) => e.studentId === sid).map((e) => e.cohortId));
  const groups = [...d.cohorts, ...(d.previousGroups || [])].filter((g) => ids.has(g.id) || own);
  const rows = evolution(d, sid, group);
  const last = rows[0],
    prev = rows[1];
  const metrics = [
    ['average', 'Moyenne', 20, ' / 20'],
    ['rate', 'Présence', 100, ' %'],
    ['participation', 'Participation', 5, ' / 5'],
    ['oral', 'Expression orale', 5, ' / 5'],
  ];
  const entries = d.lessons
    .filter((l) => (!group || l.cohortId === +group) && l.state !== 'Annulée' && (l.taught || l.exercises))
    .sort((a, b) => (b.dayDate + b.starts).localeCompare(a.dayDate + a.starts));
  return (
    <div className="space-y-4">
      <section className="panel">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3>{own ? 'Ma progression' : 'Progression individuelle'}</h3>
            {last && (
              <p className="mb-3 text-sm text-forest-700">
                Dernier mois renseigné · <b>{month(last.month)}</b>
                {prev ? ' · Comparé à ' + month(prev.month) : ''}
              </p>
            )}
          </div>
          <div className="w-full sm:w-64">
            <Pick
              items={options(d, 'cohorts', groups)}
              value={group}
              onChange={set}
              placeholder="Tous les groupes"
            />
          </div>
        </div>
        {!last ? (
          <p className="mt-4 text-sm">Les premières présences ou notes publiées apparaîtront ici.</p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-2 lg:grid-cols-4 mt-3">
              {metrics.map(([k, name, max, unit]) => {
                const n = last[k],
                  delta = n == null || prev?.[k] == null ? null : Math.round((n - prev[k]) * 10) / 10;
                return (
                  <div className="rounded-2xl bg-forest-50 p-4" key={k}>
                    <b className="text-sm text-forest-700">{name}</b>
                    <div className="my-2 text-xl font-bold">
                      {num(n)}
                      {n != null && unit}
                    </div>
                    {n != null && (
                      <div className="h-2 rounded-full bg-forest-100">
                        <div
                          className="h-full rounded-full bg-forest-600"
                          style={{ width: (100 * n) / max + '%' }}
                        />
                      </div>
                    )}
                    {delta !== null && (
                      <p
                        className={
                          'mt-2 flex items-center gap-1 text-xs font-bold ' +
                          (delta < 0 ? 'text-amber-800' : 'text-forest-700')
                        }
                      >
                        {delta > 0 ? <ArrowUpRight size={15} /> : delta < 0 ? <ArrowDownRight size={15} /> : null}
                        {delta === 0 ? 'Stable' : (delta > 0 ? '+' : '') + num(delta) + ' pt'}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left whitespace-nowrap">
                <thead>
                  <tr>
                    {['Mois', 'Moyenne', 'Présence', 'Retards', 'Participation', 'Oral', 'Niveau observé'].map(
                      (s) => (
                        <th key={s}>{s}</th>
                      ),
                    )}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((m) => (
                    <tr key={m.month}>
                      <td>{month(m.month)}</td>
                      <td>{m.tests ? num(m.average) + '/20' : '—'}</td>
                      <td>{m.n ? m.present + '/' + m.n + ' · ' + num(m.rate) + ' %' : '—'}</td>
                      <td>{m.n ? m.late : '—'}</td>
                      <td>{m.participation ? num(m.participation) + '/5' : '—'}</td>
                      <td>{m.oral ? num(m.oral) + '/5' : '—'}</td>
                      <td className="max-w-xs whitespace-normal break-words">{m.level || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs leading-5 text-ink-600">
              Notes publiées pondérées par coefficient. Les retards comptent comme présences. Les évaluations
              manquantes sont ignorées. Le niveau est la dernière observation du mois.
            </p>
          </>
        )}
      </section>
      {own && (
        <section className="panel">
          <h3>Mon cahier de cours</h3>
          {!entries.length && <p>Aucun contenu publié pour le moment.</p>}
          {entries.map((l) => (
            <details key={l.id} className="border-b border-forest-100 py-1">
              <summary>
                {date(l.dayDate)} · {l.starts} · {label(d, 'cohorts', l.cohortId)}
              </summary>
              <p className="whitespace-pre-wrap break-words">{l.taught}</p>
              {l.exercises && (
                <p className="mt-2 whitespace-pre-wrap break-words">
                  <b>Exercices et supports</b>
                  <br />
                  {l.exercises}
                </p>
              )}
            </details>
          ))}
        </section>
      )}
    </div>
  );
}

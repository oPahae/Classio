import { useState } from 'react';
import { useApi, buildQuery } from '../lib/apiClient';
import { summary } from '../lib/overview';
import { Pick } from './controls';
import { Spinner } from './ui';
import { GraduationCap, Wallet, Landmark, ChartNoAxesCombined } from 'lucide-react';
import Link from 'next/link';
const n = (v) => (v == null ? '—' : v.toLocaleString('fr-FR', { maximumFractionDigits: 2 }));
const money = (v) => n(v / 100) + ' DH',
  pct = (v) => (v == null ? '—' : n(v) + ' %');
export default function Overview({ compact = false }) {
  const [month, set] = useState(''),
    [by, group] = useState('center'),
    [center, choose] = useState(''),
    [search, filter] = useState('');
  const { data, error, loading } = useApi('/api/overview' + buildQuery({ month }));
  if (error) return <p role="alert">{error}</p>;
  if (!data) return <Spinner />;
  const { centers, courses, teachers, rows } = data;
  const names = new Map(centers.map((c) => [c.id, c.name]));
  const filtered = rows.filter((x) => !center || x.centerId === +center);
  const total = summary(filtered);
  const groups = by === 'center' ? centers : by === 'course' ? courses : teachers;
  const buckets = new Map();
  for (const r of filtered) {
    const key = r[by + 'Id'];
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(r);
  }
  const lines = groups
    .filter((x) => !center || x.centerId === +center)
    .map((x) => ({ ...x, ...summary(buckets.get(x.id) || []) }));
  if (by === 'teacher' && buckets.has(null))
    lines.push({ name: 'Sans affectation', id: 0, ...summary(buckets.get(null)) });
  const cols = [
    ['CA réel', 'revenue', money],
    ['Présence', 'rate', pct],
    ['Examens /20', 'grade', n],
    ['Quiz', 'quiz', pct],
    ['Heures', 'minutes', (v) => n(v / 60)],
    ['Inscriptions', 'enrolled', n],
    ['Abandons', 'dropped', n],
    ['Profs payés', 'paid', money],
    ...(by === 'center'
      ? [
          ['Autres dépenses', 'expenses', money],
          ['Solde', 'balance', money],
        ]
      : []),
  ];
  return (
    <section className="study8 space-y-4" aria-busy={loading}>
      <div className="heading8 row8">
        <div>
          <small>
            {center ? names.get(+center) : centers.length + ' centres'} · {month || 'Toutes périodes'}
          </small>
          <h2>Performances du réseau</h2>
        </div>
        {compact ? (
          <Link className="soft text-emerald-900" href="/overview">
            Comparer les centres →
          </Link>
        ) : (
          <div className="flex flex-wrap gap-2">
            <input
              aria-label="Mois"
              style={{ width: 'auto' }}
              type="month"
              value={month}
              onChange={(e) => set(e.target.value)}
            />
            <button onClick={() => set('')}>Tout</button>
          </div>
        )}
      </div>
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {[
          ['CA réel', money(total.revenue), Wallet],
          ['Solde de trésorerie', money(total.balance), Landmark],
          ['Présence', pct(total.rate), ChartNoAxesCombined],
          ['Moyenne sur 20', n(total.grade), GraduationCap],
        ].map(([label, value, Icon]) => (
          <div className="panel" key={label}>
            <Icon className="text-emerald-700 mb-3" />
            <p>{label}</p>
            <strong className="text-xl">{value}</strong>
          </div>
        ))}
      </div>
      {!compact && (
        <div className="panel space-y-4">
          <div className="flex flex-wrap gap-2">
            {[
              ['center', 'Centres'],
              ['course', 'Formations'],
              ['teacher', 'Professeurs'],
            ].map(([key, label]) => (
              <button
                className={key === by ? 'action' : 'soft'}
                key={key}
                onClick={() => {
                  group(key);
                  choose('');
                  filter('');
                }}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="grid sm:grid-cols-2 gap-2">
            <input
              placeholder="Rechercher dans le tableau"
              value={search}
              onChange={(e) => filter(e.target.value)}
            />
            {by !== 'center' && (
              <Pick
                items={centers.map((x) => ({ id: x.id, label: x.name }))}
                placeholder="Tous les centres"
                value={center}
                onChange={choose}
              />
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="w-full whitespace-nowrap text-sm text-right">
              <thead>
                <tr>
                  <th className="text-left p-3">Nom</th>
                  {cols.map(([l]) => (
                    <th key={l} className="p-3">
                      {l}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lines
                  .filter((x) => x.name.toLowerCase().includes(search.toLowerCase()))
                  .sort((a, b) => b.revenue - a.revenue)
                  .map((x) => (
                    <tr key={x.id} className="border-t hover:bg-emerald-50">
                      <th className="text-left p-3 sticky left-0 bg-white">
                        {x.name}
                        <p className="text-xs font-normal">{names.get(x.centerId)}</p>
                      </th>
                      {cols.map(([l, k, f]) => (
                        <td key={k} className="p-3">
                          {f(x[k])}
                          {k === 'rate' && x.rate != null && <progress value={x.rate} max="100" />}
                        </td>
                      ))}
                    </tr>
                  ))}
              </tbody>
              <tfoot className="bg-emerald-50 font-bold">
                <tr>
                  <td className="p-3 text-left">Ensemble</td>
                  {cols.map(([l, k, f]) => (
                    <td key={k} className="p-3">
                      {f(total[k])}
                    </td>
                  ))}
                </tr>
              </tfoot>
            </table>
          </div>
          <details className="text-sm">
            <summary>Comment lire les indicateurs ?</summary>
            <p>
              Le CA correspond aux paiements moins les remboursements. Le solde déduit les dépenses et les
              rémunérations réglées. Les heures et présences suivent le professeur de la séance. Les
              inscriptions hors transferts, les recettes et les évaluations suivent le professeur actuellement
              affecté. Les abandons sont comptés selon le mois d’inscription.
            </p>
            <p>
              Les retards comptent comme présences. Seules les notes publiées pondérées entrent dans la
              moyenne. Le score des quiz retient le meilleur essai par élève et activité, classé au mois de sa
              dernière tentative. Un tiret indique une absence de données. La recherche masque des lignes sans
              changer les totaux.
            </p>
          </details>
        </div>
      )}
    </section>
  );
}

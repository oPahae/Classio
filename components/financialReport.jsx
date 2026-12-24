import { totals, provision } from '../lib/shares';
import Link from 'next/link';
import { useApi } from '../lib/apiClient';
import { sum, dh } from '../lib/money';
import { TrendingUp } from 'lucide-react';
export function Stats({ items }) {
  return (
    <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
      {items.map(([name, value, danger]) => (
        <div
          key={name}
          className={
            'rounded-2xl p-4 border ' +
            (danger ? 'bg-amber-50 text-amber-900 border-amber-200' : 'bg-white border-forest-100 text-forest-900')
          }
        >
          <p className="text-xs font-semibold mb-1">{name}</p>
          <strong className="text-lg sm:text-xl break-words">
            {typeof value === 'number' ? dh(value) : value}
          </strong>
        </div>
      ))}
    </div>
  );
}
export function DashboardFinance({ period }) {
  const { data } = useApi('/api/finance');
  return data?.bills ? (
    <Link href="/finance?report=1" className="block space-y-3">
      <h2 className="font-bold flex gap-2">
        <TrendingUp /> Finances du centre ›
      </h2>
      <Report data={data} period={period} compact />
    </Link>
  ) : null;
}
export function Report({ data, period, compact }) {
  const inside = (s) => s && s.startsWith(period || '');
  let cash = 0,
    refunds = 0,
    sales = 0,
    late = 0;
  const groups = { Formation: {}, Groupe: {}, 'Langue / niveau': {}, Professeur: {} };
  function add(k, label, n) {
    const group = groups[k];
    const key = label || 'Non renseigné';
    group[key] = (Object.hasOwn(group, key) ? group[key] : 0) + n;
  }
  for (const b of data.bills.filter((b) => b.id)) {
    if (inside(b.issued)) sales += b.gross - b.discount;
    late += b.late;
    let received = 0;
    for (const e of b.entries.filter((e) => inside(e.dayDate))) {
      if (e.kind === 'credit') sales -= e.amount;
      if (e.kind === 'payment') {
        cash += e.amount;
        received += e.amount;
      }
      if (e.kind === 'refund') {
        refunds += e.amount;
        received -= e.amount;
      }
    }
    if (!received) continue;
    add('Formation', b.courseName, received);
    add('Groupe', b.groupName, received);
    add('Langue / niveau', b.levelText, received);
    const teachers = data.assignments.filter((a) => a.cohortId === b.cohortId);
    add('Professeur', teachers.map((a) => a.fullName).join(' + '), received);
  }
  const { shares, paid: salaries } = totals(data.work, period);
  const { net: actual, commission, remaining, missing } = provision(data.bills, data.assignments, period);
  const costs = salaries + sum(data.costs.filter((l) => inside(l.dayDate)));
  return (
    <div className="space-y-4">
      <Stats
        items={[
          ['CA réel encaissé', actual],
          ['Parts des professeurs', commission],
          ['CA après parts des professeurs', remaining],
          ['Impayés actuels', late, late > 0],
        ]}
      />
      {missing && (
        <p className="text-sm text-amber-800">
          Calcul provisoire · Vérifiez les groupes, les affectations et les pourcentages manquants. Les parts
          inconnues sont exclues.
        </p>
      )}
      {!compact && (
        <Stats
          items={[
            ['CA facturé net', sales],
            ['Encaissements', cash],
            ['Dépenses', costs],
            ['Remboursements', refunds],
          ]}
        />
      )}
      {!compact && (
        <>
          <Stats
            items={[
              ['Parts non réglées (toutes périodes)', sum(data.work, (l) => l.outstanding)],
              ['Dont professeurs réglés', salaries],
              ['Solde de trésorerie', cash - refunds - costs],
              ['Parts acquises sur les séances', shares],
            ]}
          />
          <p className="text-sm text-ink-500">
            Le CA réel correspond aux encaissements moins les remboursements. Le CA après parts déduit la part
            prévue pour toute la formation au pourcentage actuel du professeur affecté. Les parts acquises
            progressent avec les séances assurées. Seules les sommes marquées payées sont déduites de la
            trésorerie. Les impayés sont calculés à ce jour.
          </p>
          <div className="grid gap-4 lg:grid-cols-2">
            {Object.entries(groups).map(([name, g]) => (
              <div className="panel" key={name}>
                <h3 className="font-bold mb-3">{name}</h3>
                {!Object.keys(g).length && 'Aucun règlement.'}
                {Object.entries(g).map(([k, n]) => (
                  <div key={k} className="flex flex-wrap justify-between py-2 border-b border-forest-50 text-sm">
                    <span>{k}</span>
                    <b>{dh(n)}</b>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

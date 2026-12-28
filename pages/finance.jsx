import { totals } from '../lib/shares';
import { useState, useRef, useEffect } from 'react';
import { useRouter } from 'next/router';
import { getUserFromReq } from '../lib/auth';
import { api, useApi } from '../lib/apiClient';
import { useToast } from '../components/toast';
import { Modal, Spinner } from '../components/ui';
import { Pick, Person } from '../components/controls';
import { Stats, Report } from '../components/financialReport';
import { dh, cents, sum } from '../lib/money';
import { Wallet, Receipt, CalendarDays, Printer, CreditCard, BadgeCheck, Search } from 'lucide-react';
import Link from 'next/link';
export async function getServerSideProps({ req }) {
  const user = await getUserFromReq(req);
  return user ? { props: { user } } : { redirect: { destination: '/login', permanent: false } };
}
const names = {
  issue: 'Émettre la facture',
  payment: 'Encaisser',
  refund: 'Enregistrer un remboursement',
  credit: 'Remise ou avoir',
  plan: 'Modifier les échéances',
  salary: 'Marquer comme payé',
  cost: 'Ajouter une dépense',
  license: 'Nouvel abonnement',
  licensePaid: 'Marquer comme payé',
  checkout: 'Payer avec PayPal',
  remind: 'Envoyer une relance',
};
const labels = { payment: 'Reçu', refund: 'Remboursement', credit: 'Avoir' };
const number = (b, e) =>
  (e ? { payment: 'R', refund: 'RB', credit: 'A' }[e.kind] : 'F') + '-' + String(e?.id || b.id).padStart(6, '0');
const date = (s) => s?.slice(0, 10).split('-').reverse().join('/');
const str = (n) => (n / 100).toFixed(2);
function Name({ r }) {
  return (
    <Person name={r.fullName} src={r.avatarMime ? '/api/files/avatar/' + (r.teacherId || r.studentId) : null} />
  );
}
function None({ children }) {
  return <p className="panel text-center text-ink-500">{children || 'Aucun résultat pour cette sélection.'}</p>;
}
function Document({ b, e }) {
  return (
    <div className="classio-print space-y-5 text-forest-900">
      <div className="flex justify-between flex-wrap gap-3 border-b pb-4">
        <div>
          <strong className="text-xl">{b.centerName}</strong>
          <p>{b.address}</p>
          {b.phone}
        </div>
        <div>
          <b>
            {e ? labels[e.kind] : 'Facture'} {number(b, e)}
          </b>
          <p>{date(e?.dayDate || b.issued)}</p>
        </div>
      </div>
      <div>
        Étudiant · <b>{b.fullName}</b>
        <p>
          {b.courseName} · Inscription n° {b.enrollmentId}
        </p>
      </div>
      {e ? (
        <>
          <p>
            Facture {number(b)} · {e.method} {e.referenceId}
          </p>
          <p>{e.memo}</p>
          <strong className="block text-2xl">{dh(e.amount)}</strong>
        </>
      ) : (
        <>
          <p>
            {Number(b.hours)} h × {b.rate} DH = {dh(b.gross)}
          </p>
          {!!b.discount && (
            <p>
              {b.promotion} · −{dh(b.discount)}
            </p>
          )}
          <strong className="block text-xl">Total initial · {dh(b.gross - b.discount)}</strong>
          {b.entries
            .filter((x) => x.kind === 'credit')
            .map((x) => (
              <p key={x.id}>
                Avoir {number(b, x)} · −{dh(x.amount)}
              </p>
            ))}
          <p>
            Net · {dh(b.net)} &nbsp; Réglé net · {dh(b.paid)} &nbsp; Reste · {dh(b.due)}
          </p>
          {b.dues.map((d) => (
            <p key={d.id}>
              {date(d.dueDate)} · {dh(d.amount)} · {d.due ? 'Reste ' + dh(d.due) : 'Réglé'}
            </p>
          ))}
        </>
      )}
      <button className="action print:hidden" onClick={() => window.print()}>
        <Printer size={17} /> Imprimer / PDF
      </button>
    </div>
  );
}
function Bill({ b, student, dir, show, paypal, run, busy }) {
  const active = !['Annulée', 'Refusée', 'Abandonnée'].includes(b.state);
  return (
    <article className="panel space-y-4">
      <div className="flex flex-wrap gap-3 justify-between items-start">
        <div className="space-y-1">
          {!student && <Name r={b} />}
          <h2 className="font-bold text-lg">{b.courseName || b.name}</h2>
          <p className="text-sm text-ink-500">
            {b.groupName || 'Sans groupe'} · {b.state} {b.id ? ' · ' + number(b) + ' · ' + date(b.issued) : ''}
          </p>
        </div>
        {b.id ? (
          <span
            className={
              'rounded-full px-3 py-1 text-xs font-bold ' +
              (b.late || b.excess ? 'bg-amber-100 text-amber-900' : 'bg-forest-50 text-forest-800')
            }
          >
            {b.excess
              ? 'À rembourser · ' + dh(b.excess)
              : b.late
                ? 'Retard · ' + dh(b.late)
                : !b.due
                  ? 'Soldée'
                  : b.paid
                    ? 'Paiement partiel'
                    : 'À régler'}
          </span>
        ) : (
          <span className="text-sm">Non facturée</span>
        )}
      </div>
      {!b.id ? (
        <div className="flex flex-wrap justify-between items-center gap-2">
          <strong>{b.estimate ? dh(b.estimate) : 'Tarif à préciser par la direction'}</strong>
          {!student && !!b.estimate && (
            <button className="action" onClick={() => show('issue', b)}>
              Émettre la facture
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="grid gap-2 grid-cols-1 sm:grid-cols-3 bg-forest-50 p-4 rounded-2xl">
            {[
              ['Net facturé', b.net],
              ['Réglé net', b.paid],
              ['Reste à payer', b.due],
            ].map(([t, n]) => (
              <div key={t} className="flex justify-between sm:block">
                <p className="text-sm">{t}</p>
                <b className="text-lg">{dh(n)}</b>
              </div>
            ))}
          </div>
          <div className="flex flex-wrap gap-2">
            <button className="soft" onClick={() => show('doc', b)}>
              <Receipt size={16} /> Facture
            </button>
            {b.order ? (
              <button
                className="soft"
                disabled={!student || busy}
                onClick={() => run({ action: 'capture', token: b.order.token })}
              >
                {student ? 'Vérifier le paiement PayPal' : 'En vérification PayPal'}
              </button>
            ) : (
              <>
                {student &&
                  !!b.due &&
                  active &&
                  (paypal ? (
                    <button className="action" onClick={() => show('checkout', b)}>
                      <CreditCard size={17} /> Payer avec PayPal {!paypal.live && '· Test'}
                    </button>
                  ) : (
                    <small className="self-center">Paiement auprès du centre</small>
                  ))}
                {!student &&
                  !!b.due &&
                  active &&
                  ['payment', 'plan', 'remind'].map((a) => (
                    <button key={a} className={a === 'payment' ? 'action' : 'soft'} onClick={() => show(a, b)}>
                      {names[a]}
                    </button>
                  ))}
                {dir && b.net > 0 && (
                  <button className="soft" onClick={() => show('credit', b)}>
                    Remise ou avoir
                  </button>
                )}
                {dir && b.excess > 0 && (
                  <button className="soft" onClick={() => show('refund', b)}>
                    Remboursement
                  </button>
                )}
              </>
            )}
          </div>
          <div className="text-sm space-y-2">
            {b.dues.map((d) => (
              <div key={d.id} className={'flex flex-wrap gap-2 items-center ' + (d.late ? 'text-red-700' : '')}>
                <CalendarDays size={15} />
                {date(d.dueDate)} · {dh(d.amount)}
                <b className="ml-auto">{d.due ? (d.late ? 'En retard · ' : 'Reste · ') + dh(d.due) : 'Réglé'}</b>
              </div>
            ))}
          </div>
          {!!b.entries.length && (
            <details>
              <summary className="font-semibold text-sm cursor-pointer">
                Historique et documents ({b.entries.length})
              </summary>
              {b.entries.map((e) => (
                <div
                  className="flex flex-wrap items-center justify-between py-2 gap-2 border-b text-sm"
                  key={e.id}
                >
                  <span>
                    {date(e.dayDate)} · {labels[e.kind]} · {e.method} {e.memo}
                  </span>
                  <b>{dh(e.amount)}</b>
                  <button className="soft" onClick={() => show('doc', b, e)}>
                    {number(b, e)} <Printer size={14} />
                  </button>
                </div>
              ))}
            </details>
          )}
        </>
      )}
    </article>
  );
}
function Payroll({ list, teacher, show }) {
  const [ids, set] = useState([]);
  const groups = [...new Set(list.map((l) => l.teacherId))];
  if (!list.length) return <None>Les séances terminées avec présence du professeur apparaîtront ici.</None>;
  return (
    <>
      <Stats
        items={[
          ['Heures effectuées', (sum(list, (l) => l.minutesWorked) / 60).toFixed(2) + ' h'],
          ['Total estimé', sum(list)],
          ['Payé', sum(list, (l) => l.settled)],
          ['Reste estimé', sum(list, (l) => l.outstanding)],
        ]}
      />
      <p className="text-sm">
        Part = encaissements nets du groupe × pourcentage × heures assurées / volume de la formation. Seules les
        séances terminées avec présence déclarée comptent. Le premier règlement fixe le pourcentage de la séance.
      </p>
      {groups.map((t) => {
        const rows = list.filter((l) => l.teacherId === t),
          eligible = rows.filter((l) => l.outstanding > 0),
          chosen = eligible.filter((l) => ids.includes(l.id));
        return (
          <section className="panel space-y-3" key={t}>
            <div className="flex gap-3 items-center flex-wrap justify-between">
              <Name r={rows[0]} />
              <strong>{dh(sum(eligible, (l) => l.outstanding))} à régler</strong>
            </div>
            {!teacher && !!eligible.length && (
              <div className="flex gap-2 flex-wrap">
                <button
                  className="soft"
                  onClick={() => set(chosen.length === eligible.length ? [] : eligible.map((l) => l.id))}
                >
                  {chosen.length === eligible.length ? 'Désélectionner' : 'Tout sélectionner'}
                </button>
                <button
                  className="action"
                  disabled={!chosen.length}
                  onClick={() =>
                    show('salary', {
                      ids: chosen.map((l) => l.id),
                      total: sum(chosen, (l) => l.outstanding),
                      fullName: rows[0].fullName,
                    })
                  }
                >
                  Marquer comme payé · {dh(sum(chosen, (l) => l.outstanding))}
                </button>
              </div>
            )}
            {rows.map((l) => (
              <label
                className="flex flex-wrap items-center gap-3 text-sm py-2 border-t border-forest-100"
                key={l.id}
              >
                {!teacher && l.outstanding > 0 && (
                  <input
                    type="checkbox"
                    checked={ids.includes(l.id)}
                    onChange={(e) => set(e.target.checked ? [...ids, l.id] : ids.filter((i) => i !== l.id))}
                  />
                )}
                <span className="flex-1 min-w-40">
                  <b>
                    {l.courseName} · {l.groupName}
                  </b>
                  <br />
                  {date(l.dayDate)} · {l.starts} – {l.ends}
                </span>
                <span>
                  {l.legacy
                    ? 'Historique'
                    : l.sharePercent == null
                      ? 'Part à définir'
                      : Number(l.sharePercent) + ' %'}
                </span>
                <strong>{dh(l.amount)}</strong>
                {l.excess > 0 && <span className="text-amber-800">Trop versé · {dh(l.excess)}</span>}
                {!!l.settled && l.outstanding > 0 && <span>Reste · {dh(l.outstanding)}</span>}
                {l.history.map((e, i) => (
                  <span key={i} className="text-forest-700 flex gap-1 items-center">
                    <BadgeCheck size={16} /> Payé le {date(e.paid)} · {dh(e.amount)}
                  </span>
                ))}
              </label>
            ))}
          </section>
        );
      })}
    </>
  );
}
function Dialog({ draft, data, close, run, busy }) {
  const { action: a, b, e } = draft;
  const [x, update] = useState({
    action: a,
    id: b.id,
    enrollmentId: b.enrollmentId,
    version: b.entries?.length,
    ids: b.ids,
    total: b.total,
    month: data.today.slice(0, 7),
    date: data.today,
    plan: 'Starter',
    method: 'Espèces',
    rate: data.paypal?.rate,
    amount:
      a === 'refund'
        ? str(b.excess)
        : ['checkout', 'payment'].includes(a)
          ? str(b.dues.find((d) => d.due)?.due || b.due)
          : '',
  });
  const [plan, edit] = useState(() => b.dues?.map((d) => ({ date: d.dueDate, amount: str(d.amount) })) || []);
  function set(k, v) {
    update((r) => ({ ...r, [k]: v }));
  }
  function field(k, title, type = 'text', req = true) {
    return (
      <label className="block">
        {title}
        <input
          className="ctrl"
          required={req}
          type={type}
          value={x[k] || ''}
          onChange={(e) => set(k, e.target.value)}
          {...(type === 'number' ? { min: '0.01', step: '0.01' } : {})}
        />
      </label>
    );
  }
  const diff = b.net - sum(plan, (d) => cents(d.amount));
  return (
    <Modal open title={a === 'doc' ? (e ? labels[e.kind] : 'Facture') : names[a]} onClose={close}>
      {a === 'doc' ? (
        <Document b={b} e={e} />
      ) : (
        <form
          className="space-y-4"
          onSubmit={(ev) => {
            ev.preventDefault();
            run({ ...x, ...(a === 'plan' ? { plan } : {}), method: x.method === 'Autre' ? x.other : x.method });
          }}
        >
          <div className="rounded-xl bg-forest-50 p-4 text-sm">
            <b>{b.fullName || b.name || 'Centre'}</b> {b.courseName || ''}
            {b.due != null && <p>Reste à payer · {dh(b.due)}</p>}
            {a === 'salary' && (
              <p>
                {b.ids.length} séance(s) · <b>{dh(b.total)}</b>. Confirmez uniquement si le règlement a déjà été
                effectué. Aucun virement ne sera déclenché.
              </p>
            )}
            {a === 'licensePaid' && (
              <p>
                {b.monthKey} · {dh(b.amount)} déjà reçus.
              </p>
            )}
            {a === 'issue' && <p>{dh(b.estimate)} · Le prix sera figé à l’émission.</p>}
            {a === 'refund' && (
              <p>
                À rembourser · {dh(b.excess)}. Effectuez le remboursement auprès du moyen de paiement d’origine
                avant de le consigner ici.
              </p>
            )}
            {a === 'credit' && (
              <p>
                L’avoir réduit le net facturé de {dh(b.net)}. Tout excédent sera indiqué comme montant à
                rembourser.
              </p>
            )}
            {a === 'remind' && (
              <p>
                L’étudiant recevra un rappel du solde par notification et par email si le serveur SMTP est
                configuré.
              </p>
            )}
          </div>
          {a === 'license' && (
            <>
              <Pick
                items={data.centers.map((c) => ({ id: c.id, label: c.name }))}
                value={x.centerId}
                placeholder="Choisir le centre"
                onChange={(v) => set('centerId', v)}
              />
              <label>
                Offre
                <select className="ctrl" value={x.plan} onChange={(e) => set('plan', e.target.value)}>
                  {['Starter', 'Professional', 'Business', 'Enterprise'].map((p) => (
                    <option key={p}>{p}</option>
                  ))}
                </select>
              </label>
              {field('month', 'Mois', 'month')}
            </>
          )}
          {a === 'plan' && (
            <>
              <p className="text-sm">
                Répartissez les {dh(b.net)} sur les dates souhaitées. Les règlements déjà reçus couvrent les
                premières échéances.
              </p>
              {plan.map((d, i) => (
                <div key={i} className="flex gap-2 items-end">
                  <label className="min-w-0 flex-1">
                    Date
                    <input
                      className="ctrl"
                      type="date"
                      required
                      value={d.date}
                      onChange={(e) => edit(plan.map((r, j) => (i === j ? { ...r, date: e.target.value } : r)))}
                    />
                  </label>
                  <label className="min-w-0 flex-1">
                    DH
                    <input
                      className="ctrl"
                      type="number"
                      step="0.01"
                      min="0.01"
                      required
                      value={d.amount}
                      onChange={(e) => edit(plan.map((r, j) => (i === j ? { ...r, amount: e.target.value } : r)))}
                    />
                  </label>
                  <button
                    type="button"
                    className="soft"
                    aria-label="Supprimer la tranche"
                    disabled={plan.length === 1}
                    onClick={() => edit(plan.filter((_, j) => j !== i))}
                  >
                    ×
                  </button>
                </div>
              ))}
              <div className="flex gap-2 flex-wrap">
                <button
                  type="button"
                  className="soft"
                  onClick={() => edit([...plan, { date: '', amount: diff > 0 ? str(diff) : '' }])}
                >
                  + Tranche
                </button>
                <button
                  type="button"
                  className="soft"
                  onClick={() =>
                    edit(
                      plan.map((r, i) => ({
                        ...r,
                        amount: str(Math.floor(b.net / plan.length) + (i < b.net % plan.length ? 1 : 0)),
                      })),
                    )
                  }
                >
                  Répartir également
                </button>
              </div>
              <p>Écart · {dh(diff)}</p>
            </>
          )}
          {a === 'issue' && field('date', 'Première échéance', 'date')}
          {a === 'cost' && (
            <>
              {field('category', 'Catégorie')}
              {field('date', 'Date', 'date')}
            </>
          )}
          {['license', 'payment', 'checkout', 'cost', 'refund', 'credit'].includes(a) &&
            field('amount', 'Montant (DH)', 'number')}
          {a === 'checkout' && (
            <div className="rounded-xl bg-blue-50 p-4 text-sm">
              <b>{data.paypal.live ? 'PayPal' : 'PayPal Sandbox · test uniquement'}</b>
              <p>1 EUR = {x.rate} DH · Montant à confirmer sur PayPal</p>
              <strong className="text-xl">{str(Math.round(cents(x.amount) / x.rate))} EUR</strong>
            </div>
          )}
          {['payment', 'refund'].includes(a) && (
            <>
              <label className="block">
                Moyen de règlement
                <select className="ctrl" value={x.method} onChange={(e) => set('method', e.target.value)}>
                  {['Espèces', 'Virement', 'Carte bancaire', ...(a === 'refund' ? ['PayPal'] : []), 'Autre'].map(
                    (m) => (
                      <option key={m}>{m}</option>
                    ),
                  )}
                </select>
              </label>
              {x.method === 'Autre' && field('other', 'Précisez le moyen')}
            </>
          )}
          {['credit', 'cost', 'payment', 'refund'].includes(a) &&
            field(
              'memo',
              a === 'payment'
                ? 'Référence (facultative)'
                : a === 'cost'
                  ? 'Description (facultative)'
                  : 'Motif ou référence',
              'text',
              ['credit', 'refund'].includes(a),
            )}
          <div className="flex justify-end gap-2 flex-wrap">
            <button type="button" className="soft" onClick={close}>
              Annuler
            </button>
            <button className="action" disabled={busy || (a === 'plan' && diff !== 0)}>
              {busy ? 'Traitement…' : a === 'checkout' ? 'Continuer sur PayPal' : 'Confirmer'}
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}
export default function Finance({ user }) {
  const { data, error, refresh } = useApi('/api/finance'),
    router = useRouter(),
    toast = useToast();
  const dir = user.role === 'director',
    teacher = user.role === 'teacher',
    admin = user.role === 'super_admin',
    student = user.role === 'student';
  const tabs = admin
    ? ['Abonnements']
    : teacher
      ? ['Mes séances']
      : student
        ? ['Mes factures']
        : ['Factures', 'Impayés', ...(dir ? ['Professeurs', 'Dépenses', 'Bilan'] : [])];
  const [tab, select] = useState(dir && router.query.report ? 'Bilan' : tabs[0]),
    [q, search] = useState(''),
    [period, when] = useState(''),
    [draft, set] = useState(null),
    [busy, wait] = useState(false),
    [filter, filterBy] = useState('Toutes');
  const handled = useRef(false),
    lock = useRef(false);
  const show = (action, b = {}, e) => set({ action, b, e });
  async function run(json) {
    if (lock.current) return;
    lock.current = true;
    wait(true);
    try {
      const result = await api('/api/finance', { method: 'POST', json });
      if (result.redirect) {
        window.location.assign(result.redirect);
        return;
      }
      set(null);
      await refresh();
      toast.success(
        result.pending
          ? 'Paiement en attente de confirmation PayPal.'
          : json.action === 'capture'
            ? 'Paiement PayPal confirmé.'
            : 'Opération enregistrée.',
      );
    } catch (e) {
      toast.error(e.message);
      await refresh();
    } finally {
      lock.current = false;
      wait(false);
    }
  }
  useEffect(() => {
    if (!router.isReady || handled.current || !student) return;
    if (router.query.retour || router.query.annule) {
      handled.current = true;
      if (router.query.retour) run({ action: 'capture', token: router.query.retour });
      else toast.success('Paiement annulé.');
      router.replace('/finance', undefined, { shallow: true });
    }
  }, [router.isReady]);
  if (error) return <None>{error.message || error}</None>;
  if (!data) return <Spinner />;
  const match = (...args) => args.join(' ').toLowerCase().includes(q.trim().toLowerCase());
  const salaries = teacher || tab === 'Professeurs',
    report = tab === 'Bilan',
    costs = tab === 'Dépenses';
  const invoices = !admin && !salaries && !report && !costs;
  const bills = (data.bills || []).filter(
    (b) =>
      (!router.query.student || b.studentId === +router.query.student) &&
      match(
        b.fullName,
        b.name,
        b.courseName,
        b.groupName,
        b.id && number(b),
        b.entries
          ?.map((e) => [e.method, e.memo, number(b, e)])
          .flat()
          .join(' '),
      ) &&
      (tab !== 'Impayés' || b.late > 0) &&
      (tab === 'Impayés' ||
        filter === 'Toutes' ||
        (filter === 'Soldées' && b.id && !b.due && !b.excess) ||
        (filter === 'À régler' && b.due > 0) ||
        (filter === 'Non facturées' && !b.id) ||
        (filter === 'À rembourser' && b.excess > 0)),
  );
  const licenses = data.licenses?.filter((l) => l.monthKey.startsWith(period) && match(l.name, l.planName));
  const expenses = data.costs?.filter((l) => l.dayDate.startsWith(period) && match(l.category, l.memo));
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-4 rounded-3xl bg-forest-900 p-6 text-white">
        <Wallet size={30} />
        <div className="flex-1">
          <p className="text-xs font-bold uppercase tracking-widest text-pistachio-300">
            {admin
              ? 'Classio · SaaS'
              : teacher
                ? 'Espace professeur'
                : student
                  ? 'Espace étudiant'
                  : 'Gestion du centre'}
          </p>
          <h1 className="text-2xl font-bold">
            {teacher ? 'Mes rémunérations' : student ? 'Mes paiements' : admin ? 'Abonnements' : 'Finances'}
          </h1>
        </div>
        {teacher && (
          <strong>
            {data.sharePercent == null
              ? 'Part à définir par la direction'
              : 'Ma part · ' + Number(data.sharePercent) + ' %'}
          </strong>
        )}
        {admin && (
          <button className="soft" onClick={() => show('license')}>
            + Abonnement
          </button>
        )}
        {costs && (
          <button className="soft" onClick={() => show('cost')}>
            + Dépense
          </button>
        )}
      </div>
      {dir && (
        <p className="text-xs font-semibold text-ink-500">
          Centre n° {data.centerId} ·{' '}
          {data.paypal
            ? data.paypal.live
              ? 'PayPal actif'
              : 'PayPal Sandbox · test uniquement'
            : 'PayPal non configuré · règlements sur place disponibles'}
        </p>
      )}
      {tabs.length > 1 && (
        <nav className="flex gap-2 flex-wrap">
          {tabs.map((t) => (
            <button
              key={t}
              className={t === tab ? 'action' : 'soft'}
              onClick={() => {
                select(t);
                search('');
                filterBy('Toutes');
              }}
            >
              {t}
            </button>
          ))}
        </nav>
      )}
      <div className="flex flex-wrap gap-3 items-center">
        {!report && (
          <label className="relative flex-1 min-w-48">
            <Search className="absolute left-3 top-3" size={17} />
            <input
              className="ctrl pl-10"
              aria-label="Rechercher"
              placeholder={invoices ? 'Nom, formation, groupe, référence…' : 'Rechercher…'}
              value={q}
              onChange={(e) => search(e.target.value)}
            />
          </label>
        )}
        {invoices && tab !== 'Impayés' && (
          <label>
            <select
              aria-label="État financier"
              className="ctrl"
              value={filter}
              onChange={(e) => filterBy(e.target.value)}
            >
              {['Toutes', 'À régler', 'Soldées', 'À rembourser', 'Non facturées'].map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
        )}
        {router.query.student && (
          <Link className="soft" href="/finance">
            Tous les étudiants
          </Link>
        )}
        {!invoices && (
          <>
            <input
              aria-label="Mois"
              type="month"
              className="ctrl max-w-52"
              value={period.length === 7 ? period : ''}
              onChange={(e) => when(e.target.value)}
            />
            <button className="soft" onClick={() => when(data.today.slice(0, 7))}>
              Ce mois
            </button>
            {report && (
              <button className="soft" onClick={() => when(data.today)}>
                Aujourd’hui
              </button>
            )}
            <button className="soft" onClick={() => when('')}>
              Tout
            </button>
            {period && <strong>{period}</strong>}
          </>
        )}
      </div>
      {invoices && (
        <>
          <Stats
            items={[
              ['Facturé net', sum(bills, (b) => b.net || 0)],
              ['Réglé net', sum(bills, (b) => b.paid || 0)],
              ['Reste à payer', sum(bills, (b) => b.due || 0)],
              ['En retard', sum(bills, (b) => b.late || 0), bills.some((b) => b.late)],
            ]}
          />
          {!bills.length && (
            <None>
              {tab === 'Impayés'
                ? 'Aucun retard pour cette sélection.'
                : 'Aucune inscription pour cette sélection.'}
            </None>
          )}
          {bills.map((b) => (
            <Bill key={b.enrollmentId} {...{ b, student, dir, show, run, busy, paypal: data.paypal }} />
          ))}
        </>
      )}
      {dir && salaries && (
        <Link className="soft inline-flex" href="/campus/teachers">
          Définir les pourcentages dans Professeurs → Modifier
        </Link>
      )}
      {salaries && (
        <Payroll
          list={data.work.filter(
            (l) => l.dayDate.startsWith(period) && match(l.fullName, l.courseName, l.groupName),
          )}
          {...{ teacher, show }}
        />
      )}
      {costs && (
        <>
          <Stats
            items={[
              ['Autres dépenses', sum(expenses)],
              ['Professeurs', totals(data.work, period).paid],
            ]}
          />
          <p>Les règlements des professeurs sont déjà comptabilisés dans le bilan.</p>
          {expenses.map((e) => (
            <article className="panel flex flex-wrap gap-3 justify-between" key={e.id}>
              <b>{e.category}</b>
              {date(e.dayDate)} · {e.memo} <strong>{dh(e.amount)}</strong>
            </article>
          ))}
        </>
      )}
      {report && <Report data={data} period={period} />}
      {admin && (
        <>
          <Stats
            items={[
              ['Total des abonnements', sum(licenses)],
              ['Perçu', sum(licenses.filter((l) => l.paid))],
              ['En attente', sum(licenses.filter((l) => !l.paid))],
            ]}
          />
          {licenses.map((l) => (
            <div className="panel flex flex-wrap items-center justify-between gap-3" key={l.id}>
              <strong>{l.name}</strong>
              {l.planName} · {l.monthKey} · {dh(l.amount)}
              {l.paid ? (
                <b>Payé le {date(l.paid)}</b>
              ) : (
                <button className="action" onClick={() => show('licensePaid', l)}>
                  Marquer comme payé
                </button>
              )}
            </div>
          ))}
          {!licenses.length && <None>Aucun abonnement enregistré.</None>}
        </>
      )}
      {draft && <Dialog {...{ draft, data, run, busy }} close={() => !busy && set(null)} />}
    </div>
  );
}
Finance.shell = {
  title: ({ user }) =>
    ({ teacher: 'Mes rémunérations', student: 'Mes paiements', super_admin: 'Abonnements' })[user.role] ||
    'Finances',
};

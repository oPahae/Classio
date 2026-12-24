import { usage, today } from '../lib/availability';
import { DoorOpen } from 'lucide-react';
const hours = (m) => (m / 60).toLocaleString('fr-FR', { maximumFractionDigits: 2 }) + ' h';
export default function RoomUsage({ d, period }) {
  const month = period || today().slice(0, 7);
  const rooms = usage(d, month);
  const total = rooms.reduce((a, r) => ({ used: a.used + r.used, available: a.available + r.available }), {
    used: 0,
    available: 0,
  });
  return (
    <section className="panel">
      <h3 className="flex gap-2 items-center">
        <DoorOpen size={19} /> Utilisation des salles
      </h3>
      <p className="text-sm mb-3 text-ink-600">
        {month.split('-').reverse().join('/')} · Heures réservées sur les heures d’ouverture. Les séances annulées
        et les salles indisponibles sont exclues.
      </p>
      {[{ name: 'Toutes les salles', ...total }, ...rooms].map((r, i) => {
        const rate = r.available ? (100 * r.used) / r.available : 0;
        return (
          <div key={i} className={i ? 'p-3' : 'p-3 rounded-xl bg-forest-50'}>
            <div className="flex items-center flex-wrap gap-2 text-sm">
              <b>{r.name}</b>
              <span className="ml-auto">
                {hours(r.used)} / {hours(r.available)}
              </span>
              <strong className="text-forest-700">
                {r.available ? rate.toLocaleString('fr-FR', { maximumFractionDigits: 1 }) + ' %' : 'Fermée'}
              </strong>
            </div>
            <div className="h-2 mt-2 overflow-hidden rounded-full bg-forest-100">
              <div className="h-full rounded-full bg-forest-700" style={{ width: rate + '%' }} />
            </div>
          </div>
        );
      })}
    </section>
  );
}

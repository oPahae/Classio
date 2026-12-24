import { dh, quote, cents } from '../lib/money';
import { Wallet } from 'lucide-react';
export function PricePreview({ r }) {
  const q = quote(r);
  return (
    <span className="block sm:col-span-2 rounded-2xl border border-forest-100 bg-forest-50 p-4 text-forest-900">
      <span className="flex items-center gap-2 text-xs font-bold uppercase">
        <Wallet size={16} /> Prix par étudiant
      </span>
      <strong className="block text-xl mt-1">{q.total > 0 ? dh(q.total) : 'Tarif à préciser'}</strong>
      {q.total > 0 && (
        <span className="text-sm">
          {Number(r.hours)} h × {dh(cents(r.hourlyRate))}{' '}
          {q.discount > 0 ? ' = ' + dh(q.gross) + ' · Remise de ' + dh(q.discount) : ''}
        </span>
      )}
    </span>
  );
}

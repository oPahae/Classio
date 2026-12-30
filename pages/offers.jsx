import { requireRole } from '../lib/guard';
import { useApi } from '../lib/apiClient';
import { useSend } from '../components/v9';
import { Copier } from '../components/growth';
import { date } from '../components/controls';
export const getServerSideProps = requireRole('student');
export default function Offers() {
  const { data: d, error, refresh } = useApi('/api/offers'),
    { send, busy } = useSend('/api/offers', refresh);
  if (!d) return error || 'Chargement…';
  return (
    <div className="study8 space-y-5">
      <div className="heading8">
        <small>Mes avantages</small>
        <h1>Inviter un proche</h1>
        <p>
          Votre filleul bénéficie de 10 % sur sa première inscription dans votre centre. Dès son acceptation,
          vous gagnez un bon personnel de 10 % pour une prochaine formation.
        </p>
      </div>
      <section className="panel space-y-4">
        <h2 className="text-lg font-bold">Mes codes</h2>
        {!d.eligible ? (
          <p>Le parrainage devient disponible après une première inscription acceptée.</p>
        ) : (
          !d.codes.some((k) => k.kind === 'Parrainage') && (
            <button className="action" disabled={busy} onClick={() => send({ action: 'refer' }, 'Code créé')}>
              Créer mon code de parrainage
            </button>
          )
        )}
        {d.codes.map((k) => (
          <div key={k.id} className="line10">
            <div>
              <span className="badge10">{k.kind}</span>
              <strong className="mt-3 block">{k.code}</strong>
              <small>
                Jusqu’au {date(k.ends)} ·{' '}
                {k.kind === 'Bonus'
                  ? k.used
                    ? 'Déjà utilisé'
                    : 'Usage personnel'
                  : k.validated + ' parrainage(s) validé(s)'}
              </small>
            </div>
            {k.used < k.maxUses && <Copier value={k.code}>Copier</Copier>}
          </div>
        ))}
        <p className="note8">
          Saisissez le code dans la demande d’inscription du catalogue. Les réductions ne se cumulent pas avec
          les promotions.
        </p>
      </section>
      {d.center && (
        <section className="panel space-y-3">
          <h2 className="font-bold">Offres de mon centre par email</h2>
          <p>{d.active ? 'Abonnement actif' : 'Vous ne recevez pas les campagnes du centre.'}</p>
          <button
            disabled={busy}
            className="soft"
            onClick={() => send({ action: 'subscribe', active: !d.active }, 'Préférence enregistrée')}
          >
            {d.active ? 'Me désabonner' : 'Recevoir les offres par email'}
          </button>
        </section>
      )}
    </div>
  );
}
Offers.shell = { title: 'Parrainage' };

import { useState } from 'react';
import { requireRole } from '../lib/guard';
import { useApi } from '../lib/apiClient';
import { useSend, Selection, Field9, Letters } from '../components/v9';
import { ConfirmModal } from '../components/ui';
export const getServerSideProps = requireRole('director');
export default function Families() {
  const { data: d, error, refresh } = useApi('/api/families'),
    { send, busy } = useSend('/api/families', refresh);
  const [selected, set] = useState(null),
    [ask, confirm] = useState(false);
  if (!d) return <p>{error || 'Chargement…'}</p>;
  const p = d.parents.find((x) => x.id === selected) || d.parents[0];
  const submit = (action) => (e) => {
    e.preventDefault();
    const f = e.currentTarget;
    send(
      { ...Object.fromEntries(new FormData(f)), parentId: p.id, action },
      action === 'send' ? 'Message envoyé' : 'Accès mis à jour',
      () => f.reset(),
    );
  };
  return (
    <div className="study8 space-y-4">
      <header className="heading8">
        <small>Relations familiales</small>
        <h1>Accès parents</h1>
        <p>Créez la fiche dans Parents et associez les enfants avant de donner accès à leur suivi.</p>
      </header>
      {p && (
        <div key={p.id} className="space-y-4">
          <section className="panel space-y-3">
            <Selection
              label="Parent"
              rows={d.parents.map((x) => ({ id: x.id, label: x.name + ' · ' + (x.email || x.id) }))}
              selected={p.id}
              onChange={set}
            />
            <p className="note8">
              {d.children
                .filter((x) => x.parentId === p.id)
                .map((x) => x.fullName)
                .join(' · ') || 'Aucun enfant associé'}
            </p>
          </section>
          <div className="grid lg:grid-cols-2 gap-4">
            <form key={p.login} className="panel space-y-3" onSubmit={submit('activate')}>
              <h2>{p.enabled ? 'Compte actif' : p.login ? 'Compte suspendu' : 'Activer le compte'}</h2>
              <Field9
                required
                label="Email de connexion"
                name="login"
                type="email"
                defaultValue={p.login || p.email}
              />
              <Field9
                required
                label="Nouveau mot de passe"
                autoComplete="new-password"
                type="password"
                name="password"
                minLength={8}
                maxLength={72}
              />
              <p>
                8 caractères minimum avec une lettre et un chiffre. Transmettez les accès au parent en privé.
              </p>
              <div className="row8">
                <button disabled={busy} className="action">
                  {p.enabled ? 'Réinitialiser les accès' : 'Activer'}
                </button>
                {!!p.enabled && (
                  <button type="button" className="soft" onClick={() => confirm(true)}>
                    Suspendre
                  </button>
                )}
              </div>
            </form>
            {!!p.enabled && (
              <form className="panel space-y-3" onSubmit={submit('send')}>
                <h2>Écrire à {p.name}</h2>
                <Field9 required label="Objet" name="subject" maxLength={150} />
                <Field9 area required label="Message" name="body" maxLength={5000} />
                <button disabled={busy} className="action">
                  Envoyer dans l’espace parent
                </button>
              </form>
            )}
          </div>
          <Letters rows={d.letters.filter((x) => x.parentId === p.id)} />
          <ConfirmModal
            open={ask}
            title="Suspendre le compte ?"
            message="L’accès aux enfants et aux messages sera interrompu."
            onClose={() => confirm(false)}
            onConfirm={() =>
              send({ action: 'disable', parentId: p.id }, 'Compte suspendu', () => confirm(false))
            }
          />
        </div>
      )}
    </div>
  );
}
Families.shell = { title: 'Accès parents' };

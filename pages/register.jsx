import { useState } from 'react';
import Link from 'next/link';
import AuthLayout from '../components/authLayout';
import { api } from '../lib/apiClient';
import { redirectIfAuthenticated } from '../lib/guard';
export const getServerSideProps = redirectIfAuthenticated;
export default function Register() {
  const [busy, set] = useState(false),
    [error, warn] = useState(''),
    [done, finish] = useState(false);
  async function submit(e) {
    e.preventDefault();
    set(true);
    warn('');
    const data = Object.fromEntries(new FormData(e.target));
    try {
      await api('/api/auth/register', { method: 'POST', json: { ...data, consent: !!data.consent } });
      finish(true);
    } catch (e) {
      warn(e.message);
    } finally {
      set(false);
    }
  }
  return (
    <AuthLayout title="Créer mon compte">
      {done ? (
        <div>
          <h1 className="text-2xl font-bold">Votre compte est prêt</h1>
          <p className="my-5">Après connexion, ouvrez Formations pour choisir votre centre.</p>
          <Link href="/login" className="action">
            Me connecter
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="grid gap-4">
          <p className="kicker">Espace étudiant</p>
          <h1 className="text-3xl font-bold text-forest-900">Créer mon compte</h1>
          <p className="text-sm text-ink-600">
            Vous choisirez votre centre et votre formation quand vous le souhaiterez.
          </p>
          {Object.entries({
            name: 'Nom complet',
            email: 'Email',
            phone: 'Téléphone (facultatif)',
            password: 'Mot de passe · 8 caractères minimum, lettres et chiffres',
          }).map(([k, l]) => (
            <label key={k} className="text-sm">
              {l}
              <input
                name={k}
                required={k !== 'phone'}
                type={{ password: 'password', phone: 'tel', email: 'email' }[k] || 'text'}
                className="ctrl mt-1"
              />
            </label>
          ))}
          <label className="text-sm">
            <input type="checkbox" name="consent" required /> J’accepte le traitement de mes données pour gérer mon
            compte et ma scolarité auprès du centre que je choisirai.
          </label>
          {error && (
            <div role="alert" className="danger">
              {error}
            </div>
          )}
          <button className="action" disabled={busy}>
            Créer mon compte
          </button>
          <Link href="/login" className="text-center text-sm underline">
            Déjà inscrit ? Me connecter
          </Link>
        </form>
      )}
    </AuthLayout>
  );
}

import { useState } from 'react';
import Link from 'next/link';
import AuthLayout from '../components/authLayout';
import { api } from '../lib/apiClient';
import { Field9 } from '../components/v9';
export default function Recover() {
  const [step, set] = useState(0),
    [busy, wait] = useState(false),
    [error, fail] = useState(''),
    [email, address] = useState('');
  async function submit(e) {
    e.preventDefault();
    const v = Object.fromEntries(new FormData(e.currentTarget));
    if (step && v.password !== v.repeat) return fail('Les mots de passe ne correspondent pas.');
    wait(true);
    fail('');
    try {
      await api('/api/auth/recover', {
        method: 'POST',
        json: { action: step ? 'reset' : 'request', email, code: v.code, password: v.password },
        redirectOnAuth: false,
      });
      set(step + 1);
    } catch (e) {
      fail(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <AuthLayout title="Récupération">
      <div className="study8 space-y-4">
        <h1>{['Mot de passe oublié', 'Vérifiez vos emails', 'Mot de passe modifié'][step]}</h1>
        {step === 2 ? (
          <p>Vous pouvez maintenant vous connecter avec votre nouveau mot de passe.</p>
        ) : (
          <form onSubmit={submit} className="space-y-4">
            <Field9
              label="Email de connexion"
              value={email}
              type="email"
              readOnly={!!step}
              required
              onChange={(e) => address(e.target.value)}
            />
            {!!step && (
              <>
                <p>
                  Si cette adresse est associée à un compte actif, un code valable 10 minutes a été envoyé.
                  Vérifiez aussi vos spams.
                </p>
                <Field9
                  required
                  name="code"
                  autoComplete="one-time-code"
                  inputMode="numeric"
                  pattern="[0-9]{6}"
                  label="Code à six chiffres"
                />
                <Field9
                  required
                  name="password"
                  autoComplete="new-password"
                  type="password"
                  label="Nouveau mot de passe"
                  minLength={8}
                />
                <p>8 caractères minimum, une lettre et un chiffre.</p>
                <Field9
                  required
                  name="repeat"
                  autoComplete="new-password"
                  type="password"
                  label="Confirmer le mot de passe"
                />
              </>
            )}
            {error && (
              <p role="alert" className="text-red-700">
                {error}
              </p>
            )}
            <button className="action w-full" disabled={busy}>
              {busy ? 'Veuillez patienter…' : step ? 'Modifier le mot de passe' : 'Envoyer le code'}
            </button>
            {!!step && (
              <button
                type="button"
                disabled={busy}
                onClick={() => {
                  fail('');
                  set(0);
                }}
              >
                Modifier l’adresse ou redemander un code
              </button>
            )}
          </form>
        )}
        <Link href="/login" className="soft">
          Retour à la connexion
        </Link>
      </div>
    </AuthLayout>
  );
}

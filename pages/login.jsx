import { useState } from 'react';
import Link from 'next/link';
import { LogIn } from 'lucide-react';
import AuthLayout from '../components/authLayout';
import { Button, Field, inputClass } from '../components/ui';
import { api } from '../lib/apiClient';
import { redirectIfAuthenticated } from '../lib/guard';

export async function getServerSideProps(ctx) {
  const { family } = require('../lib/family');
  if (await family(ctx.req)) return { redirect: { destination: '/family', permanent: false } };
  return redirectIfAuthenticated(ctx);
}

export default function Login() {
  const [choose, toggle] = useState(false);
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState('');
  const [loading, setLoading] = useState(false);

  function update(field, value) {
    toggle(false);
    setForm((current) => ({ ...current, [field]: value }));
    setErrors((current) => ({ ...current, [field]: undefined }));
  }

  async function submit(event, space) {
    event.preventDefault();
    const nextErrors = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim()))
      nextErrors.email = 'Saisissez une adresse email valide.';
    if (!form.password) nextErrors.password = 'Saisissez votre mot de passe.';
    setErrors(nextErrors);
    setMessage('');
    if (Object.keys(nextErrors).length) return;
    setLoading(true);
    try {
      const data = await api('/api/auth/login', {
        method: 'POST',
        json: { ...form, space },
        redirectOnAuth: false,
      });
      if (data.choose) {
        toggle(true);
        setLoading(false);
        return;
      }
      window.location.href = data.redirect;
    } catch (error) {
      setMessage(error.message);
      setLoading(false);
    }
  }

  return (
    <AuthLayout title="Connexion">
      <h1 className="text-2xl font-bold tracking-tight text-forest-900">Bon retour parmi nous</h1>
      <p className="mt-1.5 text-sm text-ink-500">Connectez-vous pour retrouver votre espace.</p>
      <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
        {message && (
          <div
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {message}
          </div>
        )}
        <Field label="Adresse email" htmlFor="email" error={errors.email}>
          <input
            id="email"
            type="email"
            autoComplete="email"
            className={inputClass}
            value={form.email}
            onChange={(event) => update('email', event.target.value)}
          />
        </Field>
        <Field label="Mot de passe" htmlFor="password" error={errors.password}>
          <input
            id="password"
            type="password"
            autoComplete="current-password"
            className={inputClass}
            value={form.password}
            onChange={(event) => update('password', event.target.value)}
          />
        </Field>
        {choose ? (
          <div>
            <p>Ces identifiants correspondent à deux espaces. Lequel ouvrir ?</p>
            <div className="flex gap-2 mt-2">
              {['user', 'parent'].map((v) => (
                <button
                  type="button"
                  key={v}
                  className="action"
                  disabled={loading}
                  onClick={(e) => submit(e, v)}
                >
                  {v === 'parent' ? 'Famille' : 'Espace principal'}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <Button type="submit" size="lg" className="w-full" loading={loading} icon={LogIn}>
            Se connecter
          </Button>
        )}
      </form>
      <Link className="block text-center font-semibold text-emerald-800 mt-5" href="/recover">
        Mot de passe oublié ?
      </Link>
      {
        <p className="mt-6 text-center text-sm text-ink-600">
          Pas encore de compte ?{' '}
          <Link href="/register" className="font-semibold text-pistachio-700 hover:underline">
            Créer un compte
          </Link>
        </p>
      }
    </AuthLayout>
  );
}

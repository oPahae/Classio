import { UserPlus } from 'lucide-react';
import { Pick, label } from './controls';
export default function CenterDirector({ value = {}, change, d }) {
  const mode = value?.mode || '';
  const old = d.directors.find((x) => x.id === value.id);
  function field(key, title, type = 'text') {
    return (
      <label className="block">
        {title} *
        <input
          className="ctrl mt-1"
          required
          type={type}
          autoComplete={type === 'password' ? 'new-password' : 'off'}
          value={value[key] || ''}
          onChange={(e) => change({ ...value, [key]: e.target.value })}
        />
      </label>
    );
  }
  return (
    <section className="sm:col-span-2 rounded-2xl p-4 space-y-3 bg-forest-50 border border-forest-100">
      <label className="flex items-center gap-2 font-bold text-forest-900" htmlFor="assignDirector">
        <UserPlus size={18} />
        Directeur du centre
      </label>
      <select id="assignDirector" className="ctrl" value={mode} onChange={(e) => change({ mode: e.target.value })}>
        <option value="">Affecter plus tard</option>
        <option value="new">Créer un compte directeur</option>
        <option value="existing">Affecter un directeur existant</option>
      </select>
      {mode === 'new' && (
        <div className="grid gap-3 sm:grid-cols-2">
          {field('name', 'Nom complet')}
          {field('email', 'Email', 'email')}
          {field('password', 'Mot de passe', 'password')}
          <span className="text-xs text-ink-600 self-center">8 caractères minimum, avec lettres et chiffres.</span>
        </div>
      )}
      {mode === 'existing' && (
        <>
          <Pick
            items={d.directors
              .filter((x) => x.state === 'Actif')
              .map((x) => ({ id: x.id, label: x.name + ' · ' + x.email }))}
            value={value.id}
            placeholder="Choisir un directeur"
            clear={false}
            onChange={(id) => change({ mode, id: +id })}
          />
          {old?.centerId && (
            <label className="flex items-start gap-3 rounded-xl bg-amber-50 p-3 text-amber-900">
              <input
                className="mt-1"
                type="checkbox"
                required
                checked={value.from === old.centerId}
                onChange={(e) => change({ ...value, from: e.target.checked ? old.centerId : null })}
              />
              Je confirme le transfert depuis « {label(d, 'centers', old.centerId)} ». Ce directeur perdra son
              accès à cet ancien centre.
            </label>
          )}
        </>
      )}
    </section>
  );
}

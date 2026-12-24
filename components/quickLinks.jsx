import { UserPlus, X } from 'lucide-react';
import { Pick, options, reference } from './controls';
import { fields } from '../lib/model';

const relations = fields('kin')
  .find((f) => f.key === 'relation')
  .type.split('|');
const settings = {
  parents: ['students', 'Enfants associés', 'Ajouter un étudiant'],
  students: ['parents', 'Parents et tuteurs', 'Ajouter un parent'],
  cohorts: ['teachers', 'Professeur du groupe', 'Ajouter un professeur'],
};

export default function QuickLinks({ k, d, links = [], change }) {
  const [target, title, placeholder] = settings[k];
  const group = k === 'cohorts';
  if (group)
    return (
      <section className="quick-links sm:col-span-2 rounded-2xl bg-forest-50 p-4 space-y-2">
        <h3>Professeur du groupe *</h3>
        <Pick
          items={options(
            d,
            'teachers',
            d.teachers.filter((t) => t.state === 'Actif'),
          )}
          value={links[0]?.id || ''}
          placeholder="Choisir un professeur"
          onChange={(id) => change(id ? [{ id: +id }] : [])}
        />
      </section>
    );
  const available = d[target].filter((p) => (!group || p.state === 'Actif') && !links.some((x) => x.id === p.id));
  return (
    <section className="quick-links sm:col-span-2 rounded-2xl border border-forest-100 bg-forest-50 p-4 space-y-3">
      <h3 className="flex items-center gap-2 font-bold text-forest-900">
        <UserPlus size={18} />
        {title}
        <span className="ml-auto text-xs font-medium">Facultatif</span>
      </h3>
      {links.map((link) => (
        <div key={link.id} className="flex flex-wrap items-center gap-2 rounded-xl bg-white p-3 shadow-sm">
          <div className="flex-1 min-w-0 break-words font-semibold">{reference(d, target, link.id)}</div>
          {!group && (
            <select
              className="ctrl sm:!w-44"
              aria-label={'Parenté pour ' + d[target].find((x) => x.id === link.id)?.name}
              required
              value={link.relation}
              onChange={(e) => change(links.map((x) => (x === link ? { ...x, relation: e.target.value } : x)))}
            >
              <option value="">Parenté *</option>
              {relations.map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          )}
          <button
            className="soft"
            type="button"
            aria-label="Retirer de la sélection"
            onClick={() => change(links.filter((x) => x !== link))}
          >
            <X size={16} />
          </button>
        </div>
      ))}
      {available.length > 0 ? (
        <Pick
          items={options(d, target, available)}
          clear={false}
          value=""
          placeholder={placeholder}
          onChange={(id) => id && change([...links, { id: +id, relation: '' }])}
        />
      ) : (
        <p className="text-sm">
          {links.length
            ? 'Toutes les personnes disponibles sont sélectionnées.'
            : 'Aucune personne disponible. Vous pourrez compléter la fiche plus tard.'}
        </p>
      )}
    </section>
  );
}

const channels = [
  'Site web',
  'Facebook',
  'Instagram',
  'LinkedIn',
  'TikTok',
  'X',
  'Email',
  'Téléphone',
  'Accueil',
  'Parrainage',
  'Autre',
];
const stages = ['Nouveau', 'Contacté', 'Qualifié', 'Offre proposée', 'À relancer', 'Perdu'];
const social = ['Facebook', 'Instagram', 'LinkedIn', 'TikTok', 'X'];
function stats(list, key = 'channel') {
  const map = new Map();
  for (const r of list) {
    const k = r[key],
      v = map.get(k) || { key: k, count: 0, won: 0 };
    v.count++;
    if (r.acceptedAt || ['Acceptée', 'Terminée', 'Abandonnée'].includes(r.enrollmentState)) v.won++;
    map.set(k, v);
  }
  return [...map.values()].map((v) => ({ ...v, rate: Math.round((100 * v.won) / v.count) }));
}
module.exports = { channels, stages, social, stats };

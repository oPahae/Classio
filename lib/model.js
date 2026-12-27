const active = 'Actif|Inactif',
  mode = 'Présentiel|En ligne|Hybride';
const entities = {
  centers: [
    'Centres',
    'name:Nom;city:Ville?;address:Adresse?;phone:Téléphone?;email:Email:email?;logo:Logo:image?;state:Statut:' +
      active,
  ],
  directors: ['Direction', 'centerId:Centre:@centers'],
  reception: ['Réception', ''],
  students: [
    'Étudiants',
    'birth:Naissance:date?;school:Établissement?;study:Études?;goal:Objectifs:area?;initial:Niveau initial?;consent:Accord de traitement:Non renseigné|Accord enregistré|Retiré',
  ],
  parents: ['Parents', 'name:Nom complet;phone:Téléphone?;email:Email:email?;address:Adresse?'],
  kin: [
    'Liens familiaux',
    'studentId:Étudiant:@students;parentId:Parent:@parents;relation:Parenté:Mère|Père|Tuteur|Tutrice|Frère|Sœur|Grand-père|Grand-mère|Oncle|Tante|Autre',
  ],
  cv: ['Mon CV', 'cv:CV:file'],
  teachers: ['Professeurs', 'specialty:Spécialité?;experience:Expérience:area?;cv:CV:file?'],
  qualifications: [
    'Diplômes et certifications',
    'teacherId:Professeur:@teachers;kind:Type:Diplôme|Certification;name:Titre;attachment:Document:file',
  ],
  subjects: ['Langues enseignées', 'teacherId:Professeur:@teachers;languageId:Langue:@languages'],
  slots: [
    'Disponibilités',
    'teacherId:Professeur:@teachers;weekday:Jour:Lundi|Mardi|Mercredi|Jeudi|Vendredi|Samedi|Dimanche;starts:Début:time;ends:Fin:time',
  ],
  languages: ['Langues', 'name:Langue'],
  levels: ['Niveaux', 'name:Niveau;languageId:Langue:@languages'],
  courses: [
    'Formations',
    'name:Formation;levelText:Niveau?;mode:Formule:' +
      mode +
      ';hours:Volume horaire (h):number?;hourlyRate:Tarif horaire (DH):number?;promoPercent:Promotion (%):number?;duration:Durée?;description:Description:area?;program:Programme:area?;state:Statut:' +
      active,
  ],
  cohorts: [
    'Groupes',
    'name:Groupe;courseId:Formation:@courses;capacity:Capacité:int;firstDay:Début:date;lastDay:Fin:date;state:Statut:' +
      active,
  ],
  assignments: ['Affectations', 'cohortId:Groupe:@cohorts;teacherId:Professeur:@teachers'],
  rooms: [
    'Salles',
    'name:Salle;capacity:Capacité:int;state:Statut:Disponible|Indisponible;opens:Ouverture:time;closes:Fermeture:time;openDays:Jours ouverts:weekdays;equipment:Équipements?',
  ],
  enrollments: [
    'Inscriptions',
    'studentId:Étudiant:@students;courseId:Formation:@courses;cohortId:Groupe:@cohorts?;preference:Créneaux souhaités:slot?;state:Statut:En attente|Acceptée|Refusée|Annulée|Terminée|Abandonnée',
  ],
  lessons: [
    'Planning',
    'cohortId:Groupe:@cohorts;teacherId:Professeur:@teachers;dayDate:Date:date;starts:Début:time;ends:Fin:time;mode:Formule:' +
      mode +
      ';roomId:Salle:@rooms?;state:Statut:Programmée|Terminée|Annulée',
  ],
  attendance: [
    'Présences',
    'lessonId:Séance:@lessons;studentId:Étudiant:@students;state:Statut:Présent|Absent|En retard|Absence justifiée;participation:Participation sur 5:1|2|3|4|5?;oral:Expression orale sur 5:1|2|3|4|5?;observedLevel:Niveau observé?;note:Observation:area?;proof:Justificatif:file?',
  ],
  exams: [
    'Examens',
    'name:Examen;cohortId:Groupe:@cohorts;dayDate:Date:date;kind:Type:Oral|Écrit|Compréhension orale|Compréhension écrite;scale:Barème:number;weight:Coefficient:number;description:Description:area?;questions:Questions:questions?',
  ],
  results: [
    'Résultats',
    'examId:Examen:@exams;studentId:Étudiant:@students;score:Note:score;note:Appréciation:area?;state:Statut:Brouillon|Publiée',
  ],
  records: ['Dossiers privés', 'studentId:Étudiant:@students;name:Document;attachment:Fichier:file'],
  profile: [
    'Mon profil',
    'phone:Téléphone?;address:Adresse?;photo:Photo:image?;goal:Objectifs:area?;consent:Accord de traitement:Non renseigné|Accord enregistré|Retiré',
  ],
  progress: ['Ma progression', ''],
  dashboard: ['Tableau de bord', ''],
};
const roles = { directors: 'director', reception: 'receptionist', teachers: 'teacher', students: 'student' };
const admin =
  'students parents kin teachers subjects slots languages levels courses cohorts assignments rooms enrollments lessons attendance exams results records';
const nested = ['assignments', 'slots', 'languages', 'levels', 'subjects', 'kin', 'qualifications'];
const menu = {
  super_admin: 'centers directors',
  director: admin + ' reception centers',
  receptionist: admin,
  teacher: 'cohorts assignments students lessons attendance exams results slots',
  student: 'courses enrollments cohorts assignments teachers lessons attendance exams results progress profile',
};
const editable = {
  super_admin: 'centers directors',
  director: menu.director + ' qualifications',
  receptionist: 'students parents kin enrollments attendance records lessons',
  student: 'profile',
  teacher: 'attendance exams results slots qualifications',
};
const tables = menu.director.split(' ').concat('qualifications');
for (const role in menu)
  menu[role] = menu[role]
    .split(' ')
    .filter((x) => !nested.includes(x))
    .join(' ');
menu.teacher += ' teachers';
const available = 'dashboard students teachers parents reception centers directors profile courses cohorts enrollments lessons attendance rooms slots records exams results progress'.split(' ');
for (const role in menu)
  menu[role] = menu[role]
    .split(' ')
    .filter((k) => available.includes(k))
    .join(' ');
const times = Array.from(
  { length: 29 },
  (_, i) => String(7 + Math.floor(i / 2)).padStart(2, '0') + ':' + (i % 2 ? '30' : '00'),
);
function can(role, k) {
  return editable[role]?.split(' ').includes(k);
}
function fields(k) {
  let raw = entities[k][1];
  if (roles[k])
    raw = [
      'name:Nom complet;email:Email:email;password:Mot de passe:password;phone:Téléphone?;address:Adresse?;photo:Photo:image?;state:Statut:' +
        active,
      raw,
    ]
      .filter(Boolean)
      .join(';');
  return raw
    ? raw.split(';').map((s) => {
        const [key, label, type = 'text'] = s.replace(/\?$/, '').split(':');
        return { key, label, type, optional: s.endsWith('?'), ref: type.startsWith('@') ? type.slice(1) : null };
      })
    : [];
}
function title(k, r, d) {
  if (!r) return '—';
  const ref = (t, id) =>
    title(
      t,
      d[t]?.find((v) => v.id === Number(id)) ||
        (t === 'cohorts' && d.previousGroups?.find((g) => g.id === Number(id))),
      d,
    );
  if (k === 'levels') return ref('languages', r.languageId) + ' · ' + r.name;
  if (k === 'courses') return [r.name, r.levelText, r.mode].filter(Boolean).join(' · ');
  if (k === 'lessons') return ref('cohorts', r.cohortId) + ' · ' + r.dayDate + ' ' + r.starts;
  if (k === 'exams') return r.name + ' · ' + ref('cohorts', r.cohortId);
  return r.name || '#' + r.id;
}
module.exports = { tables, times, entities, roles, menu, fields, can, title };

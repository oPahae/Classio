import { reference, Person, people } from './controls';
import { Avatar } from './ui';
import { Progress } from './learning';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import { ArrowLeft, Plus } from 'lucide-react';
import { can, title, entities, fields } from '../lib/model';
import { duration, rate, averages } from './academy';
import { label, roster, date, Badge } from './controls';
import { Modal } from './ui';
export function FileLink({ url, name }) {
  const [preview, open] = useState(false);
  const privateUrl = url.startsWith('/api/');
  const src = privateUrl ? url + '&inline=1' : url;
  return (
    <div className="flex flex-wrap gap-2">
      <button type="button" className="soft" onClick={() => open(true)}>
        Consulter
      </button>
      <a
        className="soft"
        href={url}
        download={privateUrl ? true : name + '.' + url.split('/')[1].split(';')[0]}
      >
        Télécharger
      </a>
      <Modal size="lg" open={preview} title={name} onClose={() => open(false)}>
        {url.startsWith('data:image') ? (
          <img src={src} alt={name} className="mx-auto max-h-[60vh]" />
        ) : (
          <iframe className="h-[65vh] w-full" title={name} src={src} />
        )}
      </Modal>
    </div>
  );
}
export function Overview({ d, courseId, choose, groupId }) {
  const groups = d.cohorts.filter((g) => g.courseId === +courseId);
  return (
    <div className="my-4 rounded-2xl bg-forest-50 p-4 text-sm">
      <h3>{label(d, 'courses', courseId)}</h3>
      {!groups.length && <p className="mt-2">Aucun groupe créé.</p>}
      {groups.map((g) => {
        const n = roster(d, g.id).length;
        const lessons = d.lessons
          .filter((l) => l.cohortId === g.id && l.state === 'Programmée')
          .sort((a, b) => (a.dayDate + a.starts).localeCompare(b.dayDate + b.starts));
        return (
          <div key={g.id} className="mt-3 rounded-xl bg-white p-3">
            <div className="flex flex-wrap items-center gap-3">
              <b className="flex-1">{g.name}</b>
              <span>
                {n} / {g.capacity} inscrits {!g.ready && ' · 4 nécessaires pour démarrer'}
              </span>
              {choose && (
                <button
                  type="button"
                  className="soft"
                  disabled={g.state !== 'Actif' || n >= g.capacity}
                  onClick={() => choose(g.id)}
                >
                  {+groupId === g.id
                    ? 'Sélectionné'
                    : g.state !== 'Actif'
                      ? 'Inactif'
                      : n >= g.capacity
                        ? 'Complet'
                        : 'Choisir'}
                </button>
              )}
            </div>
            <details className="mt-2">
              <summary className="cursor-pointer text-forest-700">
                {lessons.length
                  ? lessons.length + ' séances · ' + date(lessons[0].dayDate) + ' à ' + lessons[0].starts
                  : 'Aucune séance programmée'}
              </summary>
              {lessons.map((l) => (
                <p key={l.id}>
                  {date(l.dayDate)} · {l.starts}–{l.ends} · {reference(d, 'teachers', l.teacherId)}
                </p>
              ))}
            </details>
          </div>
        );
      })}
    </div>
  );
}
export function Related({ k, r, d, show, user }) {
  const containers = {
    parents: ['kin', 'parentId'],
    cohorts: ['assignments', 'cohortId'],
    students: ['kin', 'studentId'],
  };
  const [t, key] = containers[k] || [];
  if (!t || !d[t]) return null;
  return <RelatedRows {...{ t, field: key, id: r.id, d, show, user }} />;
}
export function RelatedRows({ t, field, id, d, show, user }) {
  const rows = d[t]?.filter((r) => r[field] === id) || [];
  const edit = can(user.role, t);
  const heading =
    t === 'kin'
      ? field === 'parentId'
        ? 'Enfants associés'
        : 'Parents et tuteurs'
      : t === 'assignments'
        ? 'Professeur du groupe'
        : entities[t][0];
  return (
    <section className="panel">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3>{heading}</h3>
        {edit && (t !== 'assignments' || !rows.length) && (
          <button className="soft" type="button" onClick={() => show({ [field]: id }, true, t)}>
            <Plus size={15} className="inline" /> Ajouter
          </button>
        )}
      </div>
      {!rows.length && <p className="mt-3 text-sm text-ink-500">Aucune information renseignée.</p>}
      {rows.map((r) => (
        <div className="line" key={r.id}>
          <div className="flex-1">
            {fields(t)
              .filter((f) => f.key !== field && f.type !== 'file')
              .map((f) =>
                f.ref && ['teachers', 'students'].includes(f.ref) && user.role !== 'student' ? (
                  <Link
                    key={f.key}
                    href={'/campus/' + f.ref + '?fiche=' + r[f.key]}
                    className="mr-2 font-semibold underline"
                  >
                    {reference(d, f.ref, r[f.key])}
                  </Link>
                ) : (
                  <span key={f.key} className="mr-3">
                    {f.ref ? reference(d, f.ref, r[f.key]) : r[f.key]}
                  </span>
                ),
              )}
          </div>
          {r.attachment && <FileLink url={r.attachment} name={r.name} />}
          {edit && (
            <button type="button" className="soft" onClick={() => show(r, true, t)}>
              Modifier
            </button>
          )}
        </div>
      ))}
    </section>
  );
}
export function Info({ d, r, k, user }) {
  const fs = fields(k).filter(
    (f) =>
      f.type !== 'password' &&
      f.type !== 'questions' &&
      r[f.key] != null &&
      r[f.key] !== '' &&
      !(user.role === 'student' && f.key === 'studentId'),
  );
  return (
    <dl className="grid gap-4 sm:grid-cols-2">
      {k === 'courses' && user.role === 'director' && (
        <div className="sm:col-span-2">
          <dt className="kicker">Programme pédagogique</dt>
          <dd>
            <Link className="soft" href={'/modules?courseId=' + r.id}>
              Gérer les modules →
            </Link>
          </dd>
        </div>
      )}
      {fs.map((f) => {
        const val = r[f.key];
        return (
          <div key={f.key} className={'min-w-0 ' + (f.type === 'area' ? 'sm:col-span-2' : '')}>
            <dt className="mb-1 text-xs font-semibold text-ink-500">{f.label}</dt>
            <dd className="whitespace-pre-line break-words text-sm font-medium">
              {f.key === 'name' && people.includes(k) ? (
                <Person row={r} />
              ) : f.ref ? (
                (f.key === 'cohortId' && r.groupName) || reference(d, f.ref, val)
              ) : f.type === 'weekdays' ? (
                [...val].map((n) => ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'][+n - 1]).join(' · ')
              ) : f.type === 'date' ? (
                date(val)
              ) : ['file', 'image'].includes(f.type) ? (
                <FileLink url={val} name={f.label} />
              ) : f.key === 'state' ? (
                <Badge value={val} />
              ) : (
                val
              )}
            </dd>
          </div>
        );
      })}
      {k === 'enrollments' && r.withdrawnAt && (
        <div className="sm:col-span-2 rounded-xl bg-amber-50 p-4 break-words">
          <b>Abandon le {date(r.withdrawnAt)}</b>
          {r.withdrawalReason && <p className="whitespace-pre-wrap">{r.withdrawalReason}</p>}
        </div>
      )}
      {k === 'enrollments' && <div>Demande du {date(r.registered)}</div>}
    </dl>
  );
}
export function Details({ k, r, d, user, show }) {
  const router = useRouter();
  useEffect(() => {
    const leave = (e) => {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[data-classio-modal]'))
        router.push('/campus/' + k);
    };
    document.addEventListener('keydown', leave);
    return () => document.removeEventListener('keydown', leave);
  }, [k, router]);
  const student = k === 'students',
    teacher = k === 'teachers',
    group = k === 'cohorts',
    mine = user.role === 'student',
    uid = r.id;
  const assoc = d.assignments.filter((a) => (teacher ? a.teacherId === uid : a.cohortId === uid));
  const regs = d.enrollments.filter((e) =>
    student ? e.studentId === uid : group ? e.cohortId === uid : assoc.some((a) => a.cohortId === e.cohortId),
  );
  const ids = teacher ? assoc.map((a) => a.cohortId) : group ? [uid] : regs.map((e) => e.cohortId);
  const att = d.attendance.filter((a) =>
    student
      ? a.studentId === uid
      : d.lessons.some((l) => l.id === a.lessonId && (group ? l.cohortId === uid : l.teacherId === uid)),
  );
  const ls = d.lessons
    .filter((l) =>
      teacher
        ? l.teacherId === uid
        : student
          ? att.some((a) => a.lessonId === l.id) ||
            regs.some(
              (e) =>
                e.state === 'Acceptée' && l.cohortId === e.cohortId && l.dayDate >= e.registered.slice(0, 10),
            )
          : ids.includes(l.cohortId),
    )
    .sort((a, b) => (b.dayDate + b.starts).localeCompare(a.dayDate + a.starts));
  const exams = d.exams.filter((e) => ids.includes(e.cohortId));
  const results = d.results.filter(
    (x) => exams.some((e) => e.id === x.examId) && (!student || x.studentId === uid),
  );
  const logs = (d.logs || []).filter((x) => (group ? x.cohortId === uid : x.userId === uid));
  const common = { d, user, show },
    edit = can(user.role, k);
  return (
    <div className="space-y-5">
      <Link href={'/campus/' + k} className="soft float-right" aria-label="Fermer la fiche">
        ✕
      </Link>
      <Link className="inline-flex items-center gap-2 text-sm font-semibold" href={'/campus/' + k}>
        <ArrowLeft size={16} />
        {entities[k][0]}
      </Link>
      <div className="hero flex flex-wrap items-center gap-4">
        {(student || teacher) && <Avatar name={r.name} src={r.avatar} size="lg" />}
        <div className="flex-1">
          <p>
            {student
              ? 'CL-' + String(uid).padStart(5, '0')
              : teacher
                ? 'Professeur'
                : label(d, 'courses', r.courseId)}
          </p>
          <h1>{r.name}</h1>
          {teacher && user.role === 'director' && (
            <p>Part du professeur · {r.sharePercent == null ? 'À définir' : Number(r.sharePercent) + ' %'}</p>
          )}
          {group && (
            <p>
              {r.startedAt
                ? 'Formation démarrée'
                : r.ready
                  ? 'Prêt à démarrer'
                  : 'En attente de 4 étudiants · ' + r.enrolled + ' / 4'}
            </p>
          )}
          {student && ['director', 'receptionist'].includes(user.role) && (
            <Link className="soft" href={'/finance?student=' + uid}>
              Factures et paiements
            </Link>
          )}
          {r.createdAt && <span>Compte créé le {date(r.createdAt)}</span>}
        </div>
        {edit && (
          <button className="soft" onClick={() => show(r, true)}>
            Modifier
          </button>
        )}
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        {[
          ['Séances', ls.length],
          [teacher ? 'Heures effectuées' : 'Présence', teacher ? duration(ls).toFixed(1) + ' h' : rate(att)],
          [
            group && !mine ? 'Effectif' : 'Examens',
            group && !mine ? roster(d, uid).length + ' / ' + r.capacity : exams.length,
          ],
        ].map(([a, b]) => (
          <div className="panel" key={a}>
            <p className="kicker">{a}</p>
            <strong className="text-2xl">{b}</strong>
          </div>
        ))}
      </div>
      <section className="panel">
        <h3>Informations générales</h3>
        <Info {...{ d, r, k, user }} />
        {r.bio && <p>{r.bio}</p>}
        {r.degrees && <p>Diplômes antérieurs · {r.degrees}</p>}
        {r.certs && <p>Certifications antérieures · {r.certs}</p>}
      </section>
      <Related {...{ k, r, ...common }} />
      {teacher && user.role !== 'student' && (
        <>
          {(user.role !== 'teacher' || uid === user.id) && (
            <RelatedRows t="slots" field="teacherId" id={uid} {...common} />
          )}
          {d.qualifications && (user.role === 'director' || uid === user.id) && (
            <RelatedRows t="qualifications" field="teacherId" id={uid} {...common} />
          )}
          {user.role === 'director' && (
            <button className="soft" onClick={() => show({}, true, 'languages')}>
              Ajouter une langue au répertoire des professeurs
            </button>
          )}
          {d.subjects && <RelatedRows t="subjects" field="teacherId" id={uid} {...common} />}
          <section className="panel">
            <h3>Groupes affectés</h3>
            {assoc.map((a) => (
              <Link key={a.id} className="line" href={'/campus/cohorts?fiche=' + a.cohortId}>
                {label(d, 'cohorts', a.cohortId)} →
              </Link>
            ))}
          </section>
        </>
      )}
      {student && <Progress key={uid} d={d} sid={uid} />}
      {student && d.records && <RelatedRows t="records" field="studentId" id={uid} {...common} />}
      {!teacher && (
        <section className="panel">
          <h3>{student ? 'Historique des inscriptions' : 'Étudiants et inscriptions'}</h3>
          {regs.map((e) => (
            <div className="line" key={e.id}>
              <div className="flex-1">
                {!student && !mine && (
                  <Link className="font-bold" href={'/campus/students?fiche=' + e.studentId}>
                    {reference(d, 'students', e.studentId)}
                  </Link>
                )}
                <p>
                  {date(e.registered)} · {label(d, 'courses', e.courseId)} · {label(d, 'cohorts', e.cohortId)}
                </p>
              </div>
              <Badge value={e.state} />
              {can(user.role, 'enrollments') && (
                <button className="soft" onClick={() => show(e, true, 'enrollments')}>
                  Affecter / modifier
                </button>
              )}
            </div>
          ))}
        </section>
      )}
      <section className="panel">
        <h3>Planning et historique des séances</h3>
        {!ls.length && 'Aucune séance.'}
        {ls.map((l) => (
          <button
            key={l.id}
            className="line w-full text-left hover:bg-paper"
            onClick={() => show(l, false, 'lessons')}
          >
            <b>
              {date(l.dayDate)} · {l.starts}–{l.ends}
            </b>
            <span className="flex-1">
              {label(d, 'cohorts', l.cohortId)} · {l.roomId ? label(d, 'rooms', l.roomId) : l.mode}
            </span>
            <Badge value={l.state} />
            {student || mine ? (
              <Badge value={att.find((a) => a.lessonId === l.id)?.state} />
            ) : (
              <span>{att.filter((a) => a.lessonId === l.id).length} pointages →</span>
            )}
          </button>
        ))}
      </section>
      {d.logs && (
        <details className="panel">
          <summary>Connexions aux classes virtuelles ({logs.length})</summary>
          {logs.map((x, i) => (
            <div className="line" key={i}>
              {x.title} · {reference(d, x.userId === x.teacherId ? 'teachers' : 'students', x.userId)} ·{' '}
              {x.joinedAt} → {x.leftAt || 'Sortie non enregistrée'} UTC
            </div>
          ))}
        </details>
      )}
      <section className="panel">
        <h3>Examens et résultats</h3>
        {!exams.length && 'Aucun examen.'}
        {exams.map((e) => (
          <div className="line" key={e.id}>
            <button className="flex-1 text-left" onClick={() => show(e, false, 'exams')}>
              {date(e.dayDate)} · {e.name}
            </button>
            {student || mine ? (
              <strong>
                {results.find((x) => x.examId === e.id)?.score ?? '—'} / {Number(e.scale)}
              </strong>
            ) : (
              <Link className="soft" href={'/campus/results?exam=' + e.id}>
                Résultats →
              </Link>
            )}
          </div>
        ))}
        {(student || mine) &&
          averages(d, results).map((s, i) => (
            <p className="mt-2" key={i}>
              {s}
            </p>
          ))}
      </section>
    </div>
  );
}

import { route } from '../../lib/api';
import { query, withTransaction } from '../../lib/db';
import { id } from '../../lib/validate';
import { check, rows } from '../../lib/pedagogy';
import { snapshot } from '../../lib/award';
import { dispatch } from '../../lib/mail';
import { randomBytes } from 'crypto';
import QRCode from 'qrcode';
export const config = { api: { bodyParser: { sizeLimit: '400kb' } } };
const base =
  ' FROM enrollments e JOIN users u ON u.id=e.studentId JOIN courses f ON f.id=e.courseId JOIN centers c ON c.id=e.centerId LEFT JOIN cohorts g ON g.id=e.cohortId LEFT JOIN assignments a ON a.cohortId=g.id LEFT JOIN users t ON t.id=a.teacherId ';
const fields =
  'SELECT e.id,e.studentId,e.state,e.transferred,u.fullName,u.avatarMime,c.name center,c.city,f.name course,f.levelText,f.hours,t.fullName teacher,g.name groupName ';
export default route({
  GET: async (req, res, u) => {
    check(['director', 'student'].includes(u.role));
    res.setHeader('Cache-Control', 'private, no-store');
    const director = u.role === 'director';
    const filter = ' WHERE e.centerId=?' + (director ? '' : ' AND e.studentId=?');
    const args = director ? [u.centerId] : [u.centerId, u.id];
    if (req.query.id) {
      const [a] = await query(
        'SELECT w.* FROM awards w JOIN enrollments e ON e.id=w.enrollmentId' + filter + ' AND w.id=?',
        [...args, id(req.query.id)],
      );
      check(a && !a.revoked);
      const url = new URL('/verify/' + a.code, process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000')
        .href;
      return res.json({
        ...JSON.parse(a.snapshot),
        code: a.code,
        issued: a.issued,
        url,
        qr: await QRCode.toDataURL(url, { margin: 2, width: 300 }),
      });
    }
    const awards = await query(
      'SELECT w.id,e.studentId,w.enrollmentId,w.issued,w.revoked,w.snapshot FROM awards w JOIN enrollments e ON e.id=w.enrollmentId' +
        filter +
        ' ORDER BY w.id DESC',
      args,
    );
    const eligible = director
      ? await query(
          fields +
            base +
            filter +
            " AND e.state='Terminée' AND e.transferred=0 AND NOT EXISTS(SELECT 1 FROM awards w WHERE w.enrollmentId=e.id AND w.revoked IS NULL) ORDER BY u.fullName",
          args,
        )
      : [];
    res.json({
      awards: awards.map(({ snapshot, ...r }) => {
        const { name, course } = JSON.parse(snapshot);
        return { ...r, name, course };
      }),
      eligible,
    });
  },
  POST: async (req, res, u) => {
    check(u.role === 'director');
    const v = req.body;
    const event = await withTransaction(async (db) => {
      if (v.action === 'revoke') {
        const [a] = await rows(
          db,
          'SELECT w.id,e.studentId FROM awards w JOIN enrollments e ON e.id=w.enrollmentId WHERE w.id=? AND e.centerId=? AND w.revoked IS NULL FOR UPDATE',
          [id(v.id), u.centerId],
        );
        check(a);
        await db.query('UPDATE awards SET revoked=UTC_TIMESTAMP() WHERE id=?', [a.id]);
        return [
          [a.studentId],
          'Certificat révoqué',
          'Contactez la direction pour toute question.',
          '/certificates',
        ];
      }
      check(v.action === 'issue');
      const [e] = await rows(db, fields + base + ' WHERE e.id=? AND e.centerId=? FOR UPDATE', [
        id(v.enrollmentId),
        u.centerId,
      ]);
      check(e);
      check(
        !(await rows(db, 'SELECT id FROM awards WHERE enrollmentId=? AND revoked IS NULL FOR UPDATE', [e.id]))
          .length,
        'Un certificat est déjà actif.',
      );
      const record = snapshot(e, v);
      await db.query('INSERT INTO awards SET ?', {
        code: randomBytes(24).toString('hex'),
        snapshot: JSON.stringify(record),
        issuer: u.id,
        enrollmentId: e.id,
        issued: new Date().toLocaleDateString('sv-SE', { timeZone: 'Africa/Casablanca' }),
      });
      return [[e.studentId], 'Votre certificat est disponible', e.course, '/certificates'];
    });
    await dispatch([event]).catch(() => {});
    res.json({ ok: true });
  },
});

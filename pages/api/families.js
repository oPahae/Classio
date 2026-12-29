import { route, ApiError } from '../../lib/api';
import { query, queryOne } from '../../lib/db';
import { id, password, email, text } from '../../lib/validate';
import { check } from '../../lib/pedagogy';
import bcrypt from 'bcrypt';
export default route({
  GET: async (req, res, u) => {
    check(u.role === 'director');
    res.setHeader('Cache-Control', 'no-store');
    const parents = await query(
      'SELECT p.id,p.name,p.email,a.login,a.enabled FROM parents p LEFT JOIN familyAccounts a ON a.parentId=p.id WHERE p.centerId=? ORDER BY p.name',
      [u.centerId],
    );
    const children = await query(
      'SELECT k.parentId,s.fullName FROM kin k JOIN users s ON s.id=k.studentId WHERE k.centerId=? AND s.centerId=k.centerId',
      [u.centerId],
    );
    const letters = await query(
      'SELECT l.* FROM familyLetters l JOIN parents p ON p.id=l.parentId WHERE p.centerId=? ORDER BY l.id DESC',
      [u.centerId],
    );
    res.json({ parents, children, letters });
  },
  POST: async (req, res, u) => {
    check(u.role === 'director');
    const v = req.body,
      p = id(v.parentId);
    const row = await queryOne(
      'SELECT p.id,a.enabled FROM parents p LEFT JOIN familyAccounts a ON a.parentId=p.id WHERE p.id=? AND p.centerId=?',
      [p, u.centerId],
    );
    check(row);
    if (v.action === 'activate') {
      const login = email(v.login),
        hash = await bcrypt.hash(password(v.password), 12);
      try {
        if (row.enabled == null)
          await query('INSERT INTO familyAccounts(parentId,login,passwordHash) VALUES(?,?,?)', [
            p,
            login,
            hash,
          ]);
        else
          await query(
            'UPDATE familyAccounts SET login=?,passwordHash=?,enabled=1,revision=revision+1 WHERE parentId=?',
            [login, hash, p],
          );
      } catch (e) {
        if (e.code === 'ER_DUP_ENTRY')
          throw new ApiError(409, 'Cette adresse est déjà utilisée par un compte parent.');
        throw e;
      }
    } else if (v.action === 'disable')
      await query('UPDATE familyAccounts SET enabled=0, revision=revision+1 WHERE parentId=?', [p]);
    else {
      check(v.action === 'send' && row.enabled === 1);
      await query('INSERT INTO familyLetters SET ?', {
        parentId: p,
        senderId: u.id,
        subject: text(v.subject, 'Objet', { max: 150 }),
        body: text(v.body, 'Message', { max: 5000 }),
      });
    }
    res.json({ ok: true });
  },
});

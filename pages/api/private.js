import { route, ApiError } from '../../lib/api';
import { id } from '../../lib/validate';
import { queryOne } from '../../lib/db';
import { sendBuffer } from '../../lib/files';
export default route({
  GET: async (req, res, user) => {
    const { k } = req.query;
    const record = id(req.query.id);
    let row;
    if (k === 'qualifications' && user.role === 'director')
      row = await queryOne('SELECT attachment AS file FROM qualifications WHERE id=? AND centerId=?', [
        record,
        user.centerId,
      ]);
    if (k === 'qualifications' && user.role === 'teacher')
      row = await queryOne(
        'SELECT attachment AS file FROM qualifications WHERE id=? AND centerId=? AND teacherId=?',
        [record, user.centerId, user.id],
      );
    if (k === 'records' && ['director', 'receptionist'].includes(user.role))
      row = await queryOne('SELECT attachment AS file FROM records WHERE id=? AND centerId=?', [
        record,
        user.centerId,
      ]);
    if (k === 'attendance') {
      const sql = {
        director: '1',
        receptionist: '1',
        student: 'a.studentId=?',
        teacher: 'EXISTS(SELECT 1 FROM assignments t WHERE t.cohortId=l.cohortId AND t.teacherId=?)',
      }[user.role];
      if (sql)
        row = await queryOne(
          'SELECT a.proof AS file FROM attendance a JOIN lessons l ON l.id=a.lessonId WHERE a.id=? AND a.centerId=? AND ' +
            sql,
          [record, user.centerId, user.id],
        );
    }
    if (!row?.file) throw new ApiError(404, 'Document introuvable.');
    const [mime, encoded] = row.file.split(';base64,');
    res.setHeader('Cache-Control', 'private, no-store');
    sendBuffer(req, res, {
      buffer: Buffer.from(encoded, 'base64'),
      name: 'document-' + record + '.' + mime.split('/')[1],
      inline: req.query.inline === '1',
    });
  },
});

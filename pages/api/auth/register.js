import { route, ApiError } from '../../../lib/api';
import { query, withTransaction } from '../../../lib/db';
import { check, clean, saveUser } from '../../../lib/school';
import { dispatch } from '../../../lib/mail';
import { hit } from '../../../lib/rateLimit';
import { id, text } from '../../../lib/validate';
export default route({
  GET: {
    public: true,
    handler: async (req, res) =>
      res.json(
        await query(
          "SELECT f.id,f.name,f.program,f.description,f.mode,f.hours,f.hourlyRate,f.promoPercent,f.duration,f.centerId,f.levelText,l.name AS levelName,b.name AS languageName,c.name AS centerName,c.city FROM courses f LEFT JOIN levels l ON l.id=f.levelId LEFT JOIN languages b ON b.id=l.languageId JOIN centers c ON c.id=f.centerId WHERE c.state='Actif' AND f.state='Actif'",
        ),
      ),
  },
  POST: {
    public: true,
    handler: async (req, res) => {
      if (!hit('apply:' + req.socket.remoteAddress, 10, 900000).allowed)
        throw new ApiError(429, 'Réessayez plus tard.');
      const { name, email, password, phone, consent } = req.body;
      check(consent === true, 'Accord requis.');
      const row = clean('students', {
        name,
        email,
        password,
        phone,
        state: 'Actif',
        consent: 'Accord enregistré',
      });
      try {
        const events = await withTransaction(async (db) => {
          const uid = await saveUser(db, 'students', row, null, null);
          return [[[uid], 'Compte créé', 'Choisissez votre centre et votre formation dans le catalogue.']];
        });
        res.json(await dispatch(events).catch(() => ({ failed: 1 })));
      } catch (e) {
        if (e.code === 'ER_DUP_ENTRY')
          throw new ApiError(409, 'Email déjà utilisé. Connectez-vous pour demander une autre formation.');
        throw e;
      }
    },
  },
});

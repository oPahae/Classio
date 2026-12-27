import { useState } from 'react';
import { Modal } from './ui';
import { api } from '../lib/apiClient';
import { useToast } from './toast';
import { FileCheck2, Upload } from 'lucide-react';
export default function Copy({ h, x, user, refresh }) {
  const [open, set] = useState(false),
    [busy, wait] = useState(false),
    toast = useToast();
  const student = user.role === 'student',
    teacher = user.role === 'teacher';
  if (!x || (!student && !x.submitted)) return null;
  async function submit(e) {
    e.preventDefault();
    const form = new FormData(e.currentTarget);
    if (!form.get('files')?.size) form.delete('files');
    form.set('studentId', x.studentId);
    form.set('homeworkId', h.id);
    form.set('revision', x.revision || 0);
    wait(true);
    try {
      await api('/api/copies', { method: 'POST', form });
      set(false);
      await refresh();
      toast.success(student ? 'Copie déposée' : 'Correction publiée');
    } catch (err) {
      toast.error(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button className={x.submitted ? 'soft' : 'action'} onClick={() => set(true)}>
        {x.submitted ? <FileCheck2 size={17} /> : <Upload size={17} />}
        {x.corrected
          ? 'Correction ' + (x.grade != null ? x.grade + '/20' : '')
          : x.submitted
            ? teacher
              ? 'Corriger'
              : 'Voir la copie'
            : 'Déposer ma copie'}
      </button>
      {open && (
        <Modal open onClose={() => set(false)} title={student ? h.title : x.fullName + ' · ' + h.title}>
          <form className="study8 space-y-4" onSubmit={submit}>
            <p>{h.instructions}</p>
            {x.submitted && (
              <div className="note8">
                <b>
                  Copie déposée le {new Date(x.submitted.replace(' ', 'T') + 'Z').toLocaleString('fr-FR')}
                </b>
                <p className="whitespace-pre-wrap break-words">{x.answer}</p>
                {x.filename && (
                  <a
                    className="underline"
                    href={'/api/copies?homeworkId=' + h.id + '&studentId=' + x.studentId}
                  >
                    {x.filename}
                  </a>
                )}
              </div>
            )}
            {student && !x.corrected && (
              <>
                {x.submitted && <p>Un nouvel envoi remplace le texte et le fichier précédents.</p>}
                <label>
                  Ma réponse
                  <textarea name="answer" rows="5" maxLength={12000} defaultValue={x.answer || ''} />
                </label>
                <label>
                  Joindre une copie
                  <input type="file" name="files" />
                </label>
                <button disabled={busy} className="action">
                  {x.submitted ? 'Remplacer ma copie' : 'Envoyer ma copie'}
                </button>
              </>
            )}
            {teacher ? (
              <>
                <label>
                  Correction
                  <textarea required name="feedback" rows="5" defaultValue={x.feedback || ''} />
                </label>
                <label>
                  Note sur 20 · facultative
                  <input
                    type="number"
                    step=".01"
                    min="0"
                    max="20"
                    name="grade"
                    defaultValue={x.grade ?? ''}
                  />
                </label>
                <button disabled={busy} className="action">
                  Publier la correction
                </button>
              </>
            ) : (
              x.corrected && (
                <div className="note8">
                  <b>Correction {x.grade != null && ' · ' + x.grade + '/20'}</b>
                  <p className="whitespace-pre-wrap break-words">{x.feedback}</p>
                </div>
              )
            )}
          </form>
        </Modal>
      )}
    </>
  );
}

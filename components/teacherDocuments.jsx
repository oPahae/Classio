import { useState } from 'react';
import { FileText } from 'lucide-react';
import { api, useApi } from '../lib/apiClient';
import { Editor } from './editor';
import { RelatedRows, FileLink } from './details';
import { ConfirmModal, Spinner } from './ui';
import { useToast } from './toast';

export default function TeacherDocuments({ user }) {
  const { data: d, error, refresh } = useApi('/api/campus');
  const toast = useToast();
  const [box, setBox] = useState(null);
  const [confirm, ask] = useState(false);
  const [busy, wait] = useState(false);
  if (error)
    return (
      <p role="alert">
        {error}{' '}
        <button className="soft" onClick={refresh}>
          Réessayer
        </button>
      </p>
    );
  if (!d) return <Spinner />;
  const cv = d.teachers.find((t) => t.id === user.id)?.cv;
  function show(r, write, k) {
    setBox({ k, write, r: k === 'qualifications' ? { kind: 'Diplôme', ...r, teacherId: user.id } : r });
  }
  async function remove() {
    wait(true);
    try {
      await api('/api/campus', { method: 'POST', json: { k: 'cv', remove: true } });
      await refresh();
      toast.success('CV supprimé.');
      ask(false);
    } catch (e) {
      toast.error(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="mb-6 grid gap-4 lg:grid-cols-[1fr_1.6fr]">
      <section className="panel space-y-3">
        <h3 className="flex gap-2 items-center">
          <FileText size={20} /> Mon CV
        </h3>
        {cv && <FileLink name="CV" url={cv} />}
        <p className="text-sm text-ink-500">
          PDF ou image, 2 Mo maximum par document. La direction peut les consulter sur votre fiche.
        </p>
        <div className="flex gap-2 flex-wrap">
          <button className="action" onClick={() => show({}, true, 'cv')}>
            {cv ? 'Remplacer le CV' : 'Ajouter un CV'}
          </button>
          {cv && (
            <button className="soft text-red-700" onClick={() => ask(true)}>
              Supprimer le CV
            </button>
          )}
        </div>
      </section>
      <RelatedRows {...{ d, user, show }} t="qualifications" field="teacherId" id={user.id} />
      {box && <Editor {...{ box, d, user, show, refresh }} close={() => setBox(null)} />}
      <ConfirmModal
        open={confirm}
        loading={busy}
        title="Supprimer le CV ?"
        message="Le fichier sera retiré de votre fiche."
        confirmLabel="Supprimer"
        onClose={() => ask(false)}
        onConfirm={remove}
      />
    </div>
  );
}

import { useState } from 'react';
import { useApi } from '../lib/apiClient';
import { Modal } from './ui';
import { Roll } from './teaching';
import { Editor } from './editor';
import { label } from './controls';
export default function MeetingRoll({ user, lessonId, close }) {
  const { data: d, error, refresh } = useApi('/api/campus');
  const [box, setBox] = useState(null);
  const lesson = d?.lessons.find((l) => l.id === lessonId && l.teacherId === user.id);
  function show(r) {
    setBox({ k: 'attendance', write: true, r: { state: 'Présent', ...r } });
  }
  return (
    <div className="text-ink-800">
      <Modal
        open
        onClose={close}
        size="xl"
        title={lesson ? 'Présences · ' + label(d, 'lessons', lesson.id) : 'Présences et compte rendu'}
      >
        {error ? (
          <p className="danger">{error}</p>
        ) : !d ? (
          <p>Chargement de la séance…</p>
        ) : lesson ? (
          <Roll user={user} l={lesson} d={d} refresh={refresh} show={show} />
        ) : (
          <p>Séance indisponible.</p>
        )}
      </Modal>
      {box && lesson && <Editor {...{ user, box, d, show, refresh }} close={() => setBox(null)} />}
    </div>
  );
}

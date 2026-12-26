import { Pick } from './controls';
import { useState } from 'react';
import DocumentBrowser from './documentBrowser';
import { useApi } from '../lib/apiClient';
export default function GroupFiles({ user }) {
  const { data: d, error } = useApi('/api/campus'),
    [key, set] = useState('');
  const edit = user.role === 'teacher';
  const choices =
    d?.assignments
      .filter((a) => !edit || a.teacherId === user.id)
      .map((a) => ({
        ...a,
        person: d.teachers.find((t) => t.id === a.teacherId),
        label:
          d.cohorts.find((g) => g.id === a.cohortId)?.name +
          ' · ' +
          d.teachers.find((t) => t.id === a.teacherId)?.name,
      })) || [];
  if (edit) choices.push({ id: -1, cohortId: 0, teacherId: user.id, label: 'Archives privées V1' });
  const a = choices.find((x) => x.id === Number(key)) || choices[0];
  return (
    <>
      {error ||
        (!d ? (
          'Chargement…'
        ) : !a ? (
          'Aucun groupe affecté.'
        ) : (
          <>
            <div className="mb-5">
              <Pick placeholder="Groupe" items={choices} value={a.id} onChange={set} clear={false} />
            </div>
            <DocumentBrowser
              key={a.id}
              editable={edit && a.id !== -1}
              cohortId={a.cohortId}
              teacherId={a.teacherId}
              rootLabel={a.label}
            />
          </>
        ))}
    </>
  );
}

GroupFiles.shell = { title: 'Documents' };

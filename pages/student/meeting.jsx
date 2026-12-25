import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import MeetingRoom from '../../components/meetingRoom';
import { Button } from '../../components/ui';
import { api } from '../../lib/apiClient';
import { requireRole } from '../../lib/guard';

export const getServerSideProps = requireRole('student');

export default function StudentMeeting({ user }) {
  const router = useRouter();
  const [meetingId, setMeetingId] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!router.isReady) return;
    if (router.query.id) {
      setMeetingId(Number(router.query.id));
      return;
    }
    if (router.query.code) {
      api('/api/meetings/join', { method: 'POST', json: { code: router.query.code } })
        .then((data) => setMeetingId(data.meetingId))
        .catch((err) => setError(err.message));
    } else {
      router.replace('/student/meetings');
    }
  }, [router.isReady, router.query.id, router.query.code]);

  if (error) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-forest-950 p-5">
        <div className="w-full max-w-md rounded-3xl bg-white p-7 text-center shadow-pop">
          <h1 className="text-xl font-bold text-forest-900">Impossible de rejoindre</h1>
          <p className="mt-2 text-sm text-ink-600">{error}</p>
          <Button className="mt-6" onClick={() => router.push('/student/meetings')}>
            Retour aux réunions
          </Button>
        </div>
      </div>
    );
  }
  if (!meetingId) return null;
  return <MeetingRoom user={user} meetingId={meetingId} backHref="/student/meetings" />;
}

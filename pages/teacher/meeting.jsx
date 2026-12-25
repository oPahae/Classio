import { useRouter } from 'next/router';
import MeetingRoom from '../../components/meetingRoom';
import { requireRole } from '../../lib/guard';

export const getServerSideProps = requireRole('teacher');

export default function TeacherMeeting({ user }) {
  const router = useRouter();
  if (!router.isReady || !router.query.id) return null;
  return <MeetingRoom user={user} meetingId={Number(router.query.id)} backHref="/teacher/meetings" />;
}

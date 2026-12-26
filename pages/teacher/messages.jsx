import ChatPanel from '../../components/chatPanel';
import { requireRole } from '../../lib/guard';

export const getServerSideProps = requireRole('teacher');

export default function Messages({ user }) {
  return (
    <>
      <ChatPanel user={user} />
    </>
  );
}

Messages.shell = { title: 'Messages', wide: true };

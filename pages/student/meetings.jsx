import { Person } from '../../components/controls';
import { useState } from 'react';
import { useRouter } from 'next/router';
import Link from 'next/link';
import { KeyRound, Radio, Video } from 'lucide-react';
import { useToast } from '../../components/toast';
import { Badge, Button, Card, EmptyState, PageHeader, Spinner, inputClass } from '../../components/ui';
import { api, useApi } from '../../lib/apiClient';
import { timeAgo } from '../../lib/format';
import { useLive } from '../../lib/realtime';
import { requireRole } from '../../lib/guard';

export const getServerSideProps = requireRole('student');

export default function StudentMeetings({ user }) {
  const router = useRouter();
  const toast = useToast();
  const { data, loading, refresh } = useApi('/api/meetings/live');
  useLive(refresh, ['meeting:changed', 'notification:new', 'subscription:changed']);
  const [code, setCode] = useState('');
  const [joining, setJoining] = useState(false);

  async function join(event) {
    event.preventDefault();
    if (!code.trim()) return;
    setJoining(true);
    try {
      const result = await api('/api/meetings/join', { method: 'POST', json: { code } });
      router.push(`/student/meeting?id=${result.meetingId}`);
    } catch (error) {
      toast.error(error.message);
      setJoining(false);
    }
  }

  return (
    <>
      <PageHeader
        title="Réunions en ligne"
        subtitle="Rejoignez une réunion avec le code fourni par votre professeur."
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <Card className="self-start p-6">
          <div className="flex items-center gap-3">
            <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-pistachio-100 text-pistachio-700">
              <KeyRound className="h-5 w-5" />
            </span>
            <div>
              <h2 className="text-base font-semibold text-forest-900">Rejoindre avec un code</h2>
              <p className="text-xs text-ink-500">Exemple : ABCD-2345</p>
            </div>
          </div>
          <form onSubmit={join} className="mt-5 space-y-3">
            <input
              className={`${inputClass} text-center text-lg font-semibold uppercase tracking-widest`}
              placeholder="XXXX-XXXX"
              maxLength={12}
              value={code}
              onChange={(event) => setCode(event.target.value)}
              aria-label="Code de réunion"
            />
            <Button
              type="submit"
              className="w-full"
              size="lg"
              icon={Video}
              loading={joining}
              disabled={!code.trim()}
            >
              Rejoindre la réunion
            </Button>
          </form>
        </Card>
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-base font-semibold text-forest-900">En direct chez vos professeurs</h2>
            <Button variant="ghost" size="sm" onClick={refresh}>
              Actualiser
            </Button>
          </div>
          {loading && !data && <Spinner />}
          {data && data.meetings.length === 0 && (
            <EmptyState
              icon={Radio}
              title="Aucune réunion en cours"
              text="Les réunions démarrées par vos professeurs apparaîtront ici. Vous serez aussi notifié."
            />
          )}
          {data && data.meetings.length > 0 && (
            <div className="space-y-3">
              {data.meetings.map((meeting) => (
                <Card
                  key={meeting.id}
                  className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <Badge>En direct</Badge>
                      <span className="text-xs text-ink-400">
                        démarrée {timeAgo(meeting.startedAt).toLowerCase()}
                      </span>
                    </div>
                    <p className="mt-1.5 truncate font-semibold text-forest-900">{meeting.title}</p>
                    <Link
                      href={`/student/teacher/${meeting.teacherId}`}
                      className="text-sm text-ink-500 hover:underline"
                    >
                      <Person
                        name={meeting.teacherName}
                        src={meeting.avatarMime ? '/api/files/avatar/' + meeting.teacherId : null}
                      />
                    </Link>
                  </div>
                  <Link href={`/student/meeting?id=${meeting.id}`}>
                    <Button icon={Video}>Rejoindre</Button>
                  </Link>
                </Card>
              ))}
            </div>
          )}
        </section>
      </div>
    </>
  );
}

StudentMeetings.shell = { title: 'Réunions' };

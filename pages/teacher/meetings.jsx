import { Person } from '../../components/controls';
import { Pick } from '../../components/controls';
import { useState } from 'react';
import { useRouter } from 'next/router';
import { ChevronDown, Copy, Play, Plus, Radio, Square, Trash2, Users, Video } from 'lucide-react';
import { useToast } from '../../components/toast';
import {
  Badge,
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  Field,
  Modal,
  PageHeader,
  Spinner,
  inputClass,
} from '../../components/ui';
import { api, useApi } from '../../lib/apiClient';
import { formatDateTime } from '../../lib/format';
import { requireRole } from '../../lib/guard';

export const getServerSideProps = requireRole('teacher');

const statusLabels = { live: ['En direct', 'green'], scheduled: ['Prête', 'gray'], ended: ['Terminée', 'dark'] };

export default function TeacherMeetings({ user }) {
  const router = useRouter();
  const toast = useToast();
  const { data, loading, refresh } = useApi('/api/meetings');
  const [creating, setCreating] = useState(false);
  const campus = useApi('/api/campus').data;
  const [form, setForm] = useState({ title: '', description: '' });
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [open, setOpen] = useState(null);
  const [attendees, setAttendees] = useState({});

  async function create() {
    setBusy(true);
    try {
      await api('/api/meetings', { method: 'POST', json: form });
      toast.success('Réunion créée. Partagez son code avec vos étudiants.');
      setCreating(false);
      setForm({ title: '', description: '' });
      refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function copy(code) {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('Code copié dans le presse-papiers.');
    } catch (error) {
      toast.error(`Copie impossible. Le code est ${code}.`);
    }
  }

  async function runConfirm() {
    setBusy(true);
    try {
      if (confirm.type === 'end') {
        await api(`/api/meetings/${confirm.meeting.id}`, { method: 'PATCH', json: { action: 'end' } });
        toast.success('Réunion terminée.');
      } else {
        await api(`/api/meetings/${confirm.meeting.id}`, { method: 'DELETE' });
        toast.success('Réunion supprimée.');
      }
      setConfirm(null);
      refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setBusy(false);
    }
  }

  async function toggleAttendees(meeting) {
    if (open === meeting.id) {
      setOpen(null);
      return;
    }
    setOpen(meeting.id);
    try {
      const result = await api(`/api/meetings/${meeting.id}`);
      setAttendees((current) => ({ ...current, [meeting.id]: result.meeting.attendees }));
    } catch (error) {
      toast.error(error.message);
    }
  }

  return (
    <>
      <PageHeader
        title="Mes réunions"
        subtitle="Créez une réunion, partagez son code puis démarrez-la quand vous êtes prêt."
        actions={
          <Button icon={Plus} onClick={() => setCreating(true)}>
            Nouvelle réunion
          </Button>
        }
      />
      {loading && !data && <Spinner />}
      {data && data.meetings.length === 0 && (
        <EmptyState
          icon={Video}
          title="Aucune réunion"
          text="Créez votre première réunion pour recevoir un code unique à partager."
          action={
            <Button icon={Plus} onClick={() => setCreating(true)}>
              Créer une réunion
            </Button>
          }
        />
      )}
      {data && data.meetings.length > 0 && (
        <div className="space-y-4">
          {data.meetings.map((meeting) => {
            const [label, tone] = statusLabels[meeting.status];
            return (
              <Card key={meeting.id} className="p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <Badge tone={tone}>
                        {meeting.status === 'live' && <Radio className="h-3 w-3" />}
                        {label}
                      </Badge>
                      <span className="text-xs text-ink-400">Créée le {formatDateTime(meeting.createdAt)}</span>
                    </div>
                    <h2 className="mt-1.5 truncate text-base font-semibold text-forest-900">{meeting.title}</h2>
                    <p className="text-xs text-ink-500">
                      {campus?.cohorts.find((g) => g.id === meeting.cohortId)?.name}{' '}
                      {campus?.lessons.find((l) => l.id === meeting.lessonId)?.dayDate}
                    </p>
                    {meeting.description && (
                      <p className="mt-0.5 line-clamp-2 text-sm text-ink-600">{meeting.description}</p>
                    )}
                    <div className="mt-3 flex flex-wrap items-center gap-3">
                      {meeting.status !== 'ended' && (
                        <button
                          type="button"
                          onClick={() => copy(meeting.code)}
                          className="inline-flex items-center gap-2 rounded-xl border border-dashed border-pistachio-400 bg-pistachio-50 px-3 py-1.5 text-sm font-bold tracking-widest text-forest-900 hover:bg-pistachio-100"
                          title="Copier le code"
                        >
                          {meeting.code}
                          <Copy className="h-4 w-4 text-pistachio-700" />
                        </button>
                      )}
                      <span className="inline-flex items-center gap-1.5 text-sm text-ink-500">
                        <Users className="h-4 w-4" />
                        {meeting.participants} participant{meeting.participants > 1 ? 's' : ''}
                      </span>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {meeting.status === 'scheduled' && (
                      <Button icon={Play} onClick={() => router.push(`/teacher/meeting?id=${meeting.id}`)}>
                        Démarrer
                      </Button>
                    )}
                    {meeting.status === 'live' && (
                      <>
                        <Button icon={Video} onClick={() => router.push(`/teacher/meeting?id=${meeting.id}`)}>
                          Rejoindre
                        </Button>
                        <Button
                          variant="dangerSoft"
                          icon={Square}
                          onClick={() => setConfirm({ type: 'end', meeting })}
                        >
                          Terminer
                        </Button>
                      </>
                    )}
                    {meeting.status !== 'live' && (
                      <Button
                        variant="secondary"
                        icon={Trash2}
                        onClick={() => setConfirm({ type: 'delete', meeting })}
                      >
                        Supprimer
                      </Button>
                    )}
                    <Button variant="ghost" onClick={() => toggleAttendees(meeting)}>
                      Participants
                      <ChevronDown className={`h-4 w-4 transition ${open === meeting.id ? 'rotate-180' : ''}`} />
                    </Button>
                  </div>
                </div>
                {open === meeting.id && (
                  <div className="mt-4 border-t border-forest-100 pt-4">
                    {!attendees[meeting.id] && <Spinner />}
                    {attendees[meeting.id] && attendees[meeting.id].length === 0 && (
                      <p className="text-sm text-ink-500">Aucun étudiant n'a rejoint cette réunion.</p>
                    )}
                    {attendees[meeting.id] && attendees[meeting.id].length > 0 && (
                      <ul className="grid gap-2 sm:grid-cols-2">
                        {attendees[meeting.id].map((person) => (
                          <li
                            key={person.id}
                            className="flex items-center justify-between rounded-xl bg-paper px-3 py-2 text-sm"
                          >
                            <span className="font-medium text-forest-900">
                              <Person
                                name={person.fullName}
                                src={person.avatarMime ? '/api/files/avatar/' + person.id : null}
                              />
                            </span>
                            <span className="text-xs text-ink-500">
                              Arrivé à{' '}
                              {new Date(person.firstJoinedAt).toLocaleTimeString('fr-FR', {
                                hour: '2-digit',
                                minute: '2-digit',
                              })}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}
      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Nouvelle réunion"
        footer={
          <>
            <Button variant="secondary" onClick={() => setCreating(false)}>
              Annuler
            </Button>
            <Button loading={busy} disabled={!form.lessonId || form.title.trim().length < 3} onClick={create}>
              Créer la réunion
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="Séance en ligne ou hybride">
            <Pick
              placeholder="Choisir la séance"
              items={(campus?.lessons || [])
                .filter((l) => l.teacherId === user.id && l.state === 'Programmée' && l.mode !== 'Présentiel')
                .map((l) => ({
                  id: l.id,
                  label:
                    campus.cohorts.find((g) => g.id === l.cohortId)?.name + ' · ' + l.dayDate + ' à ' + l.starts,
                }))}
              value={form.lessonId}
              onChange={(id) => setForm({ ...form, lessonId: id })}
            />
          </Field>
          <Field label="Titre" htmlFor="title">
            <input
              id="title"
              className={inputClass}
              maxLength={150}
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              placeholder="Séance de révision, chapitre 3"
            />
          </Field>
          <Field label="Description (facultative)" htmlFor="description">
            <textarea
              id="description"
              rows={3}
              className={inputClass}
              maxLength={1000}
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </Field>
          <p className="text-xs text-ink-500">Un code unique sera généré automatiquement.</p>
        </div>
      </Modal>
      <ConfirmModal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        onConfirm={runConfirm}
        loading={busy}
        title={confirm && confirm.type === 'end' ? 'Terminer la réunion' : 'Supprimer la réunion'}
        message={
          confirm && confirm.type === 'end'
            ? 'Tous les participants seront déconnectés et la réunion ne pourra plus être rejointe.'
            : 'La réunion et son historique de participants seront définitivement supprimés.'
        }
        confirmLabel={confirm && confirm.type === 'end' ? 'Terminer' : 'Supprimer'}
      />
    </>
  );
}

TeacherMeetings.shell = { title: 'Réunions' };

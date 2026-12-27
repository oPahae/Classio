import { useState } from 'react';
import Link from 'next/link';
import { Pencil, Save, Star, Trash2 } from 'lucide-react';
import { useToast } from '../../components/toast';
import {
  Avatar,
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  Modal,
  PageHeader,
  Spinner,
  StarInput,
  Stars,
  inputClass,
} from '../../components/ui';
import { api, useApi } from '../../lib/apiClient';
import { formatDate } from '../../lib/format';
import { requireRole } from '../../lib/guard';

export const getServerSideProps = requireRole('student');

export default function Reviews({ user }) {
  const toast = useToast();
  const { data, loading, refresh } = useApi('/api/reviews');
  const subscriptions = useApi('/api/subscriptions');
  const [editing, setEditing] = useState(null);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [deleting, setDeleting] = useState(null);

  function startEdit(review) {
    setEditing(review);
    setRating(review.rating);
    setComment(review.comment || '');
  }

  async function save() {
    setSaving(true);
    try {
      await api('/api/reviews', { method: 'POST', json: { teacherId: editing.teacherId, rating, comment } });
      toast.success('Votre évaluation a été modifiée.');
      setEditing(null);
      refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove() {
    setSaving(true);
    try {
      await api(`/api/reviews?teacherId=${deleting.teacherId}`, { method: 'DELETE' });
      toast.success('Votre évaluation a été supprimée.');
      setDeleting(null);
      refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  const reviewed = data ? data.reviews.map((review) => review.teacherId) : [];
  const pending = subscriptions.data
    ? subscriptions.data.teachers.filter((teacher) => !reviewed.includes(teacher.id))
    : [];

  return (
    <>
      <PageHeader
        title="Mes évaluations"
        subtitle="Retrouvez, modifiez ou supprimez les avis que vous avez publiés."
      />
      {loading && !data && <Spinner />}
      {data && data.reviews.length === 0 && (
        <EmptyState
          icon={Star}
          title="Vous n'avez pas encore publié d'avis"
          text="Évaluez un professeur de votre groupe depuis son profil."
        />
      )}
      {data && data.reviews.length > 0 && (
        <div className="grid gap-4 lg:grid-cols-2">
          {data.reviews.map((review) => (
            <Card key={review.id} className="p-5">
              <div className="flex items-start gap-3">
                <Avatar src={review.teacherAvatarUrl} name={review.teacherName} size="md" />
                <div className="min-w-0 flex-1">
                  <Link
                    href={`/student/teacher/${review.teacherId}`}
                    className="block truncate font-semibold text-forest-900 hover:underline"
                  >
                    {review.teacherName}
                  </Link>
                  <p className="text-xs text-ink-500">{review.specialty}</p>
                </div>
                <span className="text-xs text-ink-400">{formatDate(review.updatedAt)}</span>
              </div>
              <div className="mt-3">
                <Stars value={review.rating} size="md" />
                {review.comment ? (
                  <p className="mt-2 whitespace-pre-line text-sm text-ink-700">{review.comment}</p>
                ) : (
                  <p className="mt-2 text-sm text-ink-400">Aucun commentaire</p>
                )}
              </div>
              <div className="mt-4 flex gap-2">
                {review.isSubscribed ? (
                  <Button variant="secondary" size="sm" icon={Pencil} onClick={() => startEdit(review)}>
                    Modifier
                  </Button>
                ) : (
                  <span className="self-center text-xs text-ink-500">Groupe terminé.</span>
                )}
                <Button variant="dangerSoft" size="sm" icon={Trash2} onClick={() => setDeleting(review)}>
                  Supprimer
                </Button>
              </div>
            </Card>
          ))}
        </div>
      )}
      {pending.length > 0 && (
        <section className="mt-10">
          <h2 className="mb-3 text-base font-semibold text-forest-900">Professeurs à évaluer</h2>
          <div className="flex flex-wrap gap-3">
            {pending.map((teacher) => (
              <Link
                key={teacher.id}
                href={`/student/teacher/${teacher.id}`}
                className="flex items-center gap-3 rounded-2xl border border-forest-100 bg-white px-4 py-3 shadow-card hover:bg-paper"
              >
                <Avatar src={teacher.avatarUrl} name={teacher.fullName} size="sm" />
                <span className="text-sm font-semibold text-forest-900">{teacher.fullName}</span>
              </Link>
            ))}
          </div>
        </section>
      )}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Évaluation de ${editing.teacherName}` : ''}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>
              Annuler
            </Button>
            <Button icon={Save} loading={saving} onClick={save}>
              Enregistrer
            </Button>
          </>
        }
      >
        <div className="space-y-4">
          <StarInput value={rating} onChange={setRating} />
          <textarea
            rows={4}
            maxLength={1000}
            className={inputClass}
            placeholder="Votre commentaire (facultatif)"
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
        </div>
      </Modal>
      <ConfirmModal
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={remove}
        loading={saving}
        title="Supprimer cette évaluation"
        message="Cette action est définitive. La note moyenne du professeur sera recalculée."
        confirmLabel="Supprimer"
      />
    </>
  );
}

Reviews.shell = { title: 'Mes avis' };

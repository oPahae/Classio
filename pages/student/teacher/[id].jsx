import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import { ArrowLeft, FolderOpen, MessageSquare, Pencil, Save, Trash2, Users, Video } from 'lucide-react';
import { useToast } from '../../../components/toast';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmModal,
  EmptyState,
  Spinner,
  StarInput,
  Stars,
  inputClass,
} from '../../../components/ui';
import { api, useApi } from '../../../lib/apiClient';
import { formatDate } from '../../../lib/format';
import { useLive } from '../../../lib/realtime';
import { requireRole } from '../../../lib/guard';

export const getServerSideProps = requireRole('student');

export default function TeacherProfile({ user }) {
  const router = useRouter();
  const toast = useToast();
  const { id } = router.query;
  const { data, loading, error, refresh } = useApi(id ? `/api/teachers/${id}` : null);
  useLive(refresh, ['subscription:changed', 'notification:new']);
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [editing, setEditing] = useState(false);

  const mine = data ? data.reviews.find((review) => review.isMine) : null;

  useEffect(() => {
    if (mine) {
      setRating(mine.rating);
      setComment(mine.comment || '');
      setEditing(false);
    } else {
      setRating(0);
      setComment('');
      setEditing(true);
    }
  }, [mine ? mine.id : null, mine ? mine.updatedAt : null]);

  async function saveReview(event) {
    event.preventDefault();
    if (!rating) {
      toast.error('Choisissez une note entre 1 et 5 étoiles.');
      return;
    }
    setSaving(true);
    try {
      await api('/api/reviews', { method: 'POST', json: { teacherId: Number(id), rating, comment } });
      toast.success(mine ? 'Votre évaluation a été modifiée.' : 'Merci pour votre évaluation.');
      await refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function removeReview() {
    setRemoving(true);
    try {
      await api(`/api/reviews?teacherId=${id}`, { method: 'DELETE' });
      toast.success('Votre évaluation a été supprimée.');
      setConfirm(false);
      await refresh();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setRemoving(false);
    }
  }

  const teacher = data ? data.teacher : null;
  const others = data ? data.reviews.filter((review) => !review.isMine) : [];

  return (
    <>
      <Link
        href={router.query.from === 'chat' ? '/student/messages?userId=' + Number(id) : '/campus/teachers'}
        replace={router.query.from === 'chat'}
        className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-ink-600 hover:text-forest-900"
      >
        <ArrowLeft className="h-4 w-4" />
        {router.query.from === 'chat' ? 'Retour à la conversation' : 'Retour aux professeurs'}
      </Link>
      {loading && !data && <Spinner />}
      {error && !data && <EmptyState icon={Users} title="Professeur introuvable" text={error} />}
      {teacher && (
        <div className="grid gap-6 lg:grid-cols-[1.6fr_1fr]">
          <div className="space-y-6">
            <Card className="p-6">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
                <Avatar src={teacher.avatarUrl} name={teacher.fullName} size="xl" />
                <div className="min-w-0 flex-1">
                  <h1 className="text-2xl font-bold tracking-tight text-forest-900">{teacher.fullName}</h1>
                  <Badge className="mt-2">{teacher.specialty}</Badge>
                  <div className="mt-3 flex flex-wrap items-center gap-3 text-sm text-ink-600">
                    <span className="inline-flex items-center gap-2">
                      <Stars value={teacher.ratingAvg} size="md" />
                      {teacher.ratingCount > 0
                        ? `${teacher.ratingAvg.toFixed(1)} sur 5 (${teacher.ratingCount} avis)`
                        : 'Aucun avis'}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Users className="h-4 w-4" />
                      {teacher.subscribers} inscrit{teacher.subscribers > 1 ? 's' : ''}
                    </span>
                  </div>
                </div>
              </div>
              <p className="mt-5 whitespace-pre-line text-sm leading-relaxed text-ink-700">{teacher.bio}</p>
              {teacher.isSubscribed && (
                <div className="mt-5 flex flex-wrap gap-2 border-t border-forest-100 pt-5">
                  <Link
                    href={`/student/messages?userId=${teacher.id}`}
                    className="inline-flex items-center gap-2 rounded-xl bg-forest-800 px-4 py-2.5 text-sm font-semibold text-white hover:bg-forest-700"
                  >
                    <MessageSquare className="h-4 w-4" />
                    Écrire au professeur
                  </Link>
                  <Link
                    href={`/student/documents?teacherId=${teacher.id}`}
                    className="inline-flex items-center gap-2 rounded-xl border border-forest-100 bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-paper"
                  >
                    <FolderOpen className="h-4 w-4" />
                    Documents
                  </Link>
                  <Link
                    href="/student/meetings"
                    className="inline-flex items-center gap-2 rounded-xl border border-forest-100 bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-paper"
                  >
                    <Video className="h-4 w-4" />
                    Réunions
                  </Link>
                </div>
              )}
            </Card>

            <Card className="p-6">
              <h2 className="text-lg font-semibold text-forest-900">Avis des étudiants</h2>
              {data.reviews.length === 0 && (
                <p className="mt-3 text-sm text-ink-500">Personne n'a encore évalué ce professeur.</p>
              )}
              <ul className="mt-4 divide-y divide-forest-50">
                {mine && (
                  <li className="py-4">
                    <ReviewItem review={mine} />
                  </li>
                )}
                {others.map((review) => (
                  <li key={review.id} className="py-4">
                    <ReviewItem review={review} />
                  </li>
                ))}
              </ul>
            </Card>
          </div>

          <div className="space-y-6">
            <Card className="p-6">
              <p className="text-sm text-ink-500">Note moyenne</p>
              <p className="mt-1 text-4xl font-bold tracking-tight text-forest-900">
                {teacher.ratingCount > 0 ? teacher.ratingAvg.toFixed(1) : '-'}
              </p>
              <div className="mt-4 space-y-2">
                {[5, 4, 3, 2, 1].map((star) => {
                  const count = teacher.distribution[star - 1];
                  const percent = teacher.ratingCount ? (count / teacher.ratingCount) * 100 : 0;
                  return (
                    <div key={star} className="flex items-center gap-3 text-xs text-ink-600">
                      <span className="w-3 text-right">{star}</span>
                      <div className="h-2 flex-1 overflow-hidden rounded-full bg-forest-50">
                        <div className="h-full rounded-full bg-pistachio-400" style={{ width: `${percent}%` }} />
                      </div>
                      <span className="w-6 text-right">{count}</span>
                    </div>
                  );
                })}
              </div>
            </Card>

            <Card className="p-6">
              <h2 className="text-base font-semibold text-forest-900">
                {mine ? 'Votre évaluation' : 'Évaluer ce professeur'}
              </h2>
              {!teacher.isSubscribed ? (
                <p className="mt-2 text-sm text-ink-500">
                  {teacher.subscription === 'pending'
                    ? "Votre demande d'abonnement est en attente d'acceptation par le professeur."
                    : "Abonnez-vous à ce professeur pour pouvoir l'évaluer."}
                </p>
              ) : mine && !editing ? (
                <div className="mt-3">
                  <Stars value={mine.rating} size="md" />
                  {mine.comment && <p className="mt-2 text-sm text-ink-700">{mine.comment}</p>}
                  <div className="mt-4 flex gap-2">
                    <Button variant="secondary" size="sm" icon={Pencil} onClick={() => setEditing(true)}>
                      Modifier
                    </Button>
                    <Button variant="dangerSoft" size="sm" icon={Trash2} onClick={() => setConfirm(true)}>
                      Supprimer
                    </Button>
                  </div>
                </div>
              ) : (
                <form onSubmit={saveReview} className="mt-3 space-y-4">
                  <StarInput value={rating} onChange={setRating} />
                  <textarea
                    rows={4}
                    maxLength={1000}
                    className={inputClass}
                    placeholder="Votre commentaire (facultatif)"
                    value={comment}
                    onChange={(event) => setComment(event.target.value)}
                  />
                  <div className="flex gap-2">
                    <Button type="submit" icon={Save} loading={saving}>
                      {mine ? 'Enregistrer' : 'Publier mon avis'}
                    </Button>
                    {mine && (
                      <Button variant="ghost" onClick={() => setEditing(false)}>
                        Annuler
                      </Button>
                    )}
                  </div>
                </form>
              )}
            </Card>
          </div>
        </div>
      )}
      <ConfirmModal
        open={confirm}
        onClose={() => setConfirm(false)}
        onConfirm={removeReview}
        loading={removing}
        title="Supprimer votre évaluation"
        message="Votre note et votre commentaire seront supprimés. Vous pourrez en publier un nouveau à tout moment."
        confirmLabel="Supprimer"
      />
    </>
  );
}

function ReviewItem({ review }) {
  return (
    <div className="flex gap-3">
      <Avatar src={review.studentAvatarUrl} name={review.studentName} size="sm" />
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-sm font-semibold text-forest-900">
            {review.isMine ? 'Vous' : review.studentName}
          </span>
          <Stars value={review.rating} />
          <span className="text-xs text-ink-400">{formatDate(review.updatedAt)}</span>
        </div>
        {review.comment && <p className="mt-1 whitespace-pre-line text-sm text-ink-700">{review.comment}</p>}
      </div>
    </div>
  );
}

TeacherProfile.shell = { title: 'Profil du professeur' };

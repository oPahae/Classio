import TeacherDocuments from '../../components/teacherDocuments';
import { useEffect, useState } from 'react';
import { Camera, Save, Trash2 } from 'lucide-react';
import { useToast } from '../../components/toast';
import { Avatar, Button, Card, Field, Spinner, Stars, inputClass } from '../../components/ui';
import { api, useApi } from '../../lib/apiClient';
import { formatDate } from '../../lib/format';
import { requireRole } from '../../lib/guard';

export const getServerSideProps = requireRole('teacher');

export default function TeacherProfile({ user, onIdentity }) {
  const toast = useToast();
  const reviews = useApi(`/api/teachers/${user.id}`);
  const [current, setCurrent] = useState(user);
  const [form, setForm] = useState({
    fullName: user.fullName,
    specialty: user.specialty || '',
    bio: user.bio || '',
    email: user.email,
    currentPassword: '',
  });
  const [avatar, setAvatar] = useState(null);
  const [preview, setPreview] = useState(null);
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!avatar) {
      setPreview(null);
      return undefined;
    }
    const url = URL.createObjectURL(avatar);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatar]);

  function update(field, value) {
    setForm((state) => ({ ...state, [field]: value }));
    setErrors((state) => ({ ...state, [field]: undefined }));
  }

  function pickAvatar(event) {
    const file = event.target.files[0];
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 3 * 1024 * 1024) {
      toast.error('Choisissez une image JPG, PNG ou WebP de 3 Mo maximum.');
      return;
    }
    setAvatar(file);
    setRemoveAvatar(false);
  }

  async function submit(event) {
    event.preventDefault();
    const found = {};
    if (form.fullName.trim().length < 2) found.fullName = 'Saisissez votre nom complet.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(form.email.trim())) found.email = 'Adresse email invalide.';
    if (form.email.trim().toLowerCase() !== current.email && !form.currentPassword)
      found.currentPassword = 'Requis pour modifier votre adresse email.';
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    const data = new FormData();
    data.append('fullName', form.fullName.trim());
    data.append('specialty', form.specialty.trim());
    data.append('bio', form.bio.trim());
    data.append('email', form.email.trim());
    if (form.currentPassword) data.append('currentPassword', form.currentPassword);
    if (avatar) data.append('avatar', avatar);
    if (removeAvatar) data.append('removeAvatar', 'true');
    try {
      const result = await api('/api/teachers/profile', { method: 'PUT', form: data });
      setCurrent(result.user);
      onIdentity(result.user);
      setAvatar(null);
      setRemoveAvatar(false);
      update('currentPassword', '');
      toast.success('Votre profil a été mis à jour.');
      reviews.refresh();
    } catch (error) {
      toast.error(error.message);
    } finally {
      setSaving(false);
    }
  }

  const shownAvatar = removeAvatar ? null : preview || current.avatarUrl;
  const teacher = reviews.data ? reviews.data.teacher : null;

  return (
    <>
      <TeacherDocuments user={user} />
      <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr]">
        <Card className="p-6">
          <h1 className="text-xl font-bold tracking-tight text-forest-900">Informations du profil</h1>
          <form onSubmit={submit} className="mt-6 space-y-5" noValidate>
            <div className="flex items-center gap-4">
              <Avatar src={shownAvatar} name={form.fullName} size="xl" />
              <div className="flex flex-wrap gap-2">
                <label className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-forest-100 bg-white px-4 py-2.5 text-sm font-semibold text-ink-700 hover:bg-paper">
                  <Camera className="h-4 w-4" />
                  Changer la photo
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    className="hidden"
                    onChange={pickAvatar}
                  />
                </label>
                {(current.avatarUrl || avatar) && !removeAvatar && (
                  <Button
                    variant="dangerSoft"
                    icon={Trash2}
                    onClick={() => {
                      setRemoveAvatar(true);
                      setAvatar(null);
                    }}
                  >
                    Retirer
                  </Button>
                )}
              </div>
            </div>
            <Field label="Nom complet" htmlFor="fullName" error={errors.fullName}>
              <input
                id="fullName"
                className={inputClass}
                value={form.fullName}
                onChange={(event) => update('fullName', event.target.value)}
              />
            </Field>
            <Field label="Spécialité" htmlFor="specialty" error={errors.specialty}>
              <input
                id="specialty"
                className={inputClass}
                value={form.specialty}
                onChange={(event) => update('specialty', event.target.value)}
              />
            </Field>
            <Field label="Biographie" htmlFor="bio" error={errors.bio}>
              <textarea
                id="bio"
                rows={5}
                className={inputClass}
                value={form.bio}
                onChange={(event) => update('bio', event.target.value)}
              />
            </Field>
            <Field label="Adresse email" htmlFor="email" error={errors.email}>
              <input
                id="email"
                type="email"
                className={inputClass}
                value={form.email}
                onChange={(event) => update('email', event.target.value)}
              />
            </Field>
            {form.email.trim().toLowerCase() !== current.email && (
              <Field
                label="Mot de passe actuel"
                htmlFor="currentPassword"
                error={errors.currentPassword}
                hint="Par sécurité, votre mot de passe est demandé pour changer d'adresse email."
              >
                <input
                  id="currentPassword"
                  type="password"
                  autoComplete="current-password"
                  className={inputClass}
                  value={form.currentPassword}
                  onChange={(event) => update('currentPassword', event.target.value)}
                />
              </Field>
            )}
            <Button type="submit" icon={Save} loading={saving}>
              Enregistrer les modifications
            </Button>
          </form>
        </Card>

        <Card className="p-6 self-start">
          <h2 className="text-base font-semibold text-forest-900">Évaluations reçues</h2>
          {reviews.loading && !teacher && <Spinner />}
          {teacher && (
            <>
              <div className="mt-3 flex items-center gap-3">
                <span className="text-3xl font-bold text-forest-900">
                  {teacher.ratingCount ? teacher.ratingAvg.toFixed(1) : '-'}
                </span>
                <div>
                  <Stars value={teacher.ratingAvg} size="md" />
                  <p className="text-xs text-ink-500">{teacher.ratingCount} évaluation(s)</p>
                </div>
              </div>
              {reviews.data.reviews.length === 0 ? (
                <p className="mt-4 text-sm text-ink-500">Aucun avis reçu pour le moment.</p>
              ) : (
                <ul className="mt-4 max-h-[28rem] divide-y divide-forest-50 overflow-y-auto">
                  {reviews.data.reviews.map((review) => (
                    <li key={review.id} className="py-3">
                      <div className="flex items-center gap-2">
                        <Avatar src={review.studentAvatarUrl} name={review.studentName} size="xs" />
                        <span className="text-sm font-semibold text-forest-900">{review.studentName}</span>
                        <span className="ml-auto text-xs text-ink-400">{formatDate(review.updatedAt)}</span>
                      </div>
                      <div className="mt-1.5">
                        <Stars value={review.rating} />
                      </div>
                      {review.comment && <p className="mt-1 text-sm text-ink-700">{review.comment}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </Card>
      </div>
    </>
  );
}

TeacherProfile.shell = { title: 'Mon profil' };

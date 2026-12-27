import { useState } from 'react';
import Link from 'next/link';
import { Avatar, Modal } from './ui';
import {
  BookOpen,
  Mail,
  MapPin,
  Phone,
  User,
  Target,
  ShieldCheck,
  Pencil,
  ArrowRight,
  LogOut,
  TrendingUp,
} from 'lucide-react';
import { api } from '../lib/apiClient';
import { useToast } from './toast';
import { label } from './controls';

export function Withdrawal({ r, d, refresh }) {
  const [open, setOpen] = useState(false),
    [reason, setReason] = useState(''),
    [busy, wait] = useState(false);
  const toast = useToast();
  async function submit() {
    if (busy) return;
    wait(true);
    try {
      const result = await api('/api/campus', {
        method: 'POST',
        json: { k: 'withdraw', input: { id: r.id, reason } },
      });
      setOpen(false);
      toast.success('Formation quittée. Votre historique est conservé.');
      if (result.failed) toast.info('Envoi du message par email incomplet.');
      await refresh();
    } catch (e) {
      toast.error(e.message);
    } finally {
      wait(false);
    }
  }
  return (
    <>
      <button className="soft !text-red-700" onClick={() => setOpen(true)}>
        <LogOut size={15} />
        Abandonner
      </button>
      <Modal
        open={open}
        onClose={() => {
          if (!busy) setOpen(false);
        }}
        title="Quitter cette formation ?"
        footer={
          <>
            <button className="soft" disabled={busy} onClick={() => setOpen(false)}>
              Annuler
            </button>
            <button className="action !bg-red-700" disabled={busy} onClick={submit}>
              Confirmer l’abandon
            </button>
          </>
        }
      >
        <div className="space-y-4 text-sm">
          <div className="rounded-xl bg-forest-50 p-4">
            <b>{label(d, 'courses', r.courseId)}</b>
            <p>{r.groupName}</p>
          </div>
          <p>
            Votre place sera libérée immédiatement. Vous perdrez l’accès au groupe, aux cours à venir et aux
            réunions. Vos notes publiées et vos présences resteront disponibles.
          </p>
          <p>La direction sera prévenue. Pour revenir, vous devrez demander une nouvelle inscription.</p>
          <label className="block font-semibold">
            Motif pour la direction (facultatif)
            <textarea
              className="ctrl mt-2"
              maxLength={500}
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              rows={3}
            />
          </label>
        </div>
      </Modal>
    </>
  );
}
export function StudentProfile({ user, d, show }) {
  const r = d.profile[0],
    active = d.enrollments.filter((e) => e.state === 'Acceptée');
  return (
    <div className="space-y-5">
      <section className="profile-banner hero flex flex-wrap items-center gap-5">
        <Avatar src={r.avatar || user.avatarUrl} name={user.fullName} size="xl" className="ring-4 ring-white/20" />
        <div className="min-w-0 flex-1">
          <p>Étudiant · CL-{String(user.id).padStart(5, '0')}</p>
          <h1 className="break-words">{user.fullName}</h1>
          <span>{d.centers[0]?.name || 'Aucun centre sélectionné'}</span>
        </div>
        <button className="soft" onClick={() => show(r, true)}>
          <Pencil size={16} />
          Modifier mon profil
        </button>
      </section>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <section className="panel">
          <h3>Informations personnelles</h3>
          {[
            [Mail, 'Adresse email', user.email],
            [Phone, 'Téléphone', r.phone],
            [MapPin, 'Adresse', r.address],
            [ShieldCheck, 'Accord de traitement', r.consent],
          ].map(([Icon, name, v]) => (
            <div key={name} className="line">
              <span className="rounded-xl bg-forest-50 p-3 text-forest-700">
                <Icon size={19} />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-xs text-ink-600">{name}</p>
                <div className="break-words font-semibold">{v || 'Non renseigné'}</div>
              </div>
            </div>
          ))}
        </section>
        <div className="space-y-5">
          <section className="panel">
            <h3>Mes objectifs</h3>
            <p className="whitespace-pre-wrap break-words text-sm">
              {r.goal || 'Ajoutez vos objectifs depuis « Modifier mon profil ».'}
            </p>
          </section>
          <section className="panel">
            <h3>
              Formations en cours <span className="counter">{active.length}</span>
            </h3>
            {active.map((e) => (
              <Link key={e.id} className="line" href={'/campus/cohorts?fiche=' + e.cohortId}>
                <BookOpen size={18} />
                <div className="flex-1">
                  <b>{label(d, 'courses', e.courseId)}</b>
                  <p>{e.groupName}</p>
                </div>
                <ArrowRight size={16} />
              </Link>
            ))}
            <div className="mt-4 flex flex-col sm:flex-row sm:flex-wrap gap-2">
              <Link href={active.length ? '/campus/enrollments' : '/campus/courses'} className="soft">
                {active.length ? 'Mes inscriptions' : 'Choisir une formation'}
              </Link>
              <Link href="/campus/progress" className="action">
                <TrendingUp size={16} />
                Ma progression
              </Link>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}

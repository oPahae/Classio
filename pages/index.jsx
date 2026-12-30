import Head from 'next/head';
import Link from 'next/link';
import { ArrowRight, FolderTree, GraduationCap, Leaf, MessageSquare, Star, Video } from 'lucide-react';
import { redirectIfAuthenticated } from '../lib/guard';

export const getServerSideProps = redirectIfAuthenticated;

const features = [
  { icon: Video, title: 'Réunions en direct', text: 'Visioconférence avec partage d\'écran, chat et prise de parole, directement dans le navigateur.' },
  { icon: MessageSquare, title: 'Messagerie privée', text: 'Échangez avec vos professeurs, envoyez images et documents, retrouvez tout l\'historique.' },
  { icon: FolderTree, title: 'Ressources organisées', text: 'Cours, exercices et examens classés par dossiers, consultables et téléchargeables à tout moment.' },
  { icon: Star, title: 'Avis des étudiants', text: 'Notez vos professeurs et consultez les retours de la communauté de votre centre.' }
];

export default function Home() {
  return (
    <div className="min-h-screen bg-paper text-ink-800">
      <Head>
        <title>Classio - Votre centre de langues</title>
      </Head>
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <div className="flex items-center gap-2.5">
          <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-pistachio-400 text-forest-900">
            <Leaf className="h-5 w-5" />
          </span>
          <span className="text-lg font-bold tracking-tight text-forest-900">Classio</span>
        </div>
        <div className="flex items-center gap-2">
          <Link href="/login" className="rounded-xl px-4 py-2 text-sm font-semibold text-ink-700 hover:bg-forest-50">
            Se connecter
          </Link>
          <Link href="/register" className="rounded-xl bg-forest-800 px-4 py-2 text-sm font-semibold text-white hover:bg-forest-700">
            Créer un compte
          </Link>
        </div>
      </header>
      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 py-14 lg:grid-cols-2 lg:py-24">
          <div>
            <h1 className="text-4xl font-bold leading-tight tracking-tight text-forest-900 sm:text-5xl">
              Votre centre de langues, à portée de main.
            </h1>
            <p className="mt-5 max-w-lg text-lg text-ink-600">
              Choisissez une formation, rejoignez vos cours en ligne, posez vos questions et retrouvez vos documents au même endroit.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link href="/catalogue" className="inline-flex items-center gap-2 rounded-xl bg-pistachio-400 px-5 py-3 text-sm font-semibold text-forest-900 hover:bg-pistachio-300">
                Voir les formations
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link className="soft" href="/contact">Contacter un centre</Link>
              <Link href="/login" className="inline-flex items-center rounded-xl border border-forest-200 bg-white px-5 py-3 text-sm font-semibold text-ink-700 hover:bg-forest-50">
                J'ai déjà un compte
              </Link>
            </div>
          </div>
          <div className="rounded-3xl bg-forest-900 p-6 shadow-pop sm:p-8">
            <div className="rounded-2xl bg-forest-800 p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-11 w-11 items-center justify-center rounded-full bg-pistachio-400 text-forest-900">
                  <GraduationCap className="h-6 w-6" />
                </span>
                <div>
                  <p className="font-semibold text-white">Espace professeur</p>
                  <p className="text-sm text-forest-200">Réunions, documents, messages et avis</p>
                </div>
              </div>
              <div className="mt-5 grid grid-cols-3 gap-3 text-center">
                {['Groupes', 'Réunions', 'Documents'].map((label) => (
                  <div key={label} className="rounded-xl bg-forest-900 px-2 py-4">
                    <p className="text-sm font-semibold text-pistachio-300">{label}</p>
                  </div>
                ))}
              </div>
            </div>
            <p className="mt-5 text-sm text-forest-200">La direction, la réception, les professeurs et les étudiants disposent chacun de leur espace.</p>
          </div>
        </section>
        <section className="mx-auto max-w-6xl px-5 pb-20">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature) => {
              const Icon = feature.icon;
              return (
                <div key={feature.title} className="rounded-2xl border border-forest-100 bg-white p-5 shadow-card">
                  <span className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-pistachio-100 text-pistachio-700">
                    <Icon className="h-5 w-5" />
                  </span>
                  <h3 className="font-semibold text-forest-900">{feature.title}</h3>
                  <p className="mt-1.5 text-sm text-ink-600">{feature.text}</p>
                </div>
              );
            })}
          </div>
        </section>
      </main>
    </div>
  );
}

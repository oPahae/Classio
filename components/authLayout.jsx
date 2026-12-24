import Head from 'next/head';
import Link from 'next/link';
import { Leaf, ShieldCheck, Video, FolderTree } from 'lucide-react';

export default function AuthLayout({ title, children }) {
  return (
    <div className="grid min-h-screen bg-paper lg:grid-cols-[1fr_1.1fr]">
      <Head>
        <title>{title} - Classio</title>
      </Head>
      <aside className="relative hidden flex-col justify-between bg-forest-900 p-10 text-forest-100 lg:flex">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-pistachio-400 text-forest-900">
            <Leaf className="h-5 w-5" />
          </span>
          <span className="text-xl font-bold tracking-tight text-white">Classio</span>
        </Link>
        <div>
          <h2 className="max-w-md text-3xl font-bold leading-tight text-white">Votre classe, vos professeurs, au même endroit.</h2>
          <ul className="mt-8 space-y-4 text-sm">
            <li className="flex items-center gap-3">
              <Video className="h-5 w-5 text-pistachio-300" />
              Réunions en ligne avec partage d'écran
            </li>
            <li className="flex items-center gap-3">
              <FolderTree className="h-5 w-5 text-pistachio-300" />
              Cours et exercices classés par dossiers
            </li>
            <li className="flex items-center gap-3">
              <ShieldCheck className="h-5 w-5 text-pistachio-300" />
              Accès aux ressources de vos groupes
            </li>
          </ul>
        </div>
        <p className="text-xs text-forest-200">Classio, la plateforme éducative des étudiants et de leurs professeurs.</p>
      </aside>
      <main className="flex items-center justify-center px-5 py-10">
        <div className="w-full max-w-md">
          <Link href="/" className="mb-8 flex items-center gap-2.5 lg:hidden">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-pistachio-400 text-forest-900">
              <Leaf className="h-5 w-5" />
            </span>
            <span className="text-lg font-bold tracking-tight text-forest-900">Classio</span>
          </Link>
          {children}
        </div>
      </main>
    </div>
  );
}

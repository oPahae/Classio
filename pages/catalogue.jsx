import Link from 'next/link';
import Catalog from '../components/catalog';
import { redirectIfAuthenticated } from '../lib/guard';
export const getServerSideProps = redirectIfAuthenticated;
export default function Public() {
  return (
    <main className="mx-auto max-w-5xl p-6">
      <nav className="mb-6 flex justify-between">
        <Link href="/" className="text-xl font-bold">
          Classio
        </Link>
        <Link href="/login">Se connecter</Link>
      </nav>
      <Catalog />
    </main>
  );
}

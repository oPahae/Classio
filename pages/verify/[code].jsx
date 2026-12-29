import { queryOne } from '../../lib/db';
import { publicView } from '../../lib/award';
import { BadgeCheck, ShieldX } from 'lucide-react';
import Head from 'next/head';
export async function getServerSideProps({ params, res }) {
  res.setHeader('Cache-Control', 'private, no-store, max-age=0');
  res.setHeader('Referrer-Policy', 'no-referrer');
  const record = /^[a-f0-9]{48}$/.test(params.code)
    ? await queryOne('SELECT snapshot,issued,revoked FROM awards WHERE code=?', [params.code])
    : null;
  return { props: { d: publicView(record) } };
}
export default function Verify({ d }) {
  const good = d.status === 'valid';
  return (
    <main className="study8 max-w-xl mx-auto px-4 py-12">
      <Head>
        <title>Classio · Vérification</title>
        <meta name="robots" content="noindex,nofollow,noarchive" />
      </Head>
      <div className="panel space-y-5">
        <p className="kicker">Classio · Vérification du certificat</p>
        {good ? (
          <BadgeCheck size={60} className="text-emerald-700" />
        ) : (
          <ShieldX size={60} className="text-red-700" />
        )}
        <h1>
          {good
            ? 'Certificat valide'
            : d.status === 'revoked'
              ? 'Certificat révoqué'
              : 'Certificat introuvable'}
        </h1>
        {good ? (
          <>
            <p>Vérifiez que ces informations correspondent au document présenté.</p>
            <section className="note8 space-y-2">
              <h2>{d.name}</h2>
              <b>{d.course}</b>
              <p>
                {d.language} · {d.level} · {d.hours} h
              </p>
              <p>
                {d.center} · {d.city}
              </p>
              <p>Émis le {d.issued}</p>
            </section>
          </>
        ) : (
          <p>Ce document ne peut pas être validé. Contactez le centre émetteur.</p>
        )}
      </div>
    </main>
  );
}

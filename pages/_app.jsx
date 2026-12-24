import { useState, useCallback } from 'react';
import AppShell from '../components/appShell';
import Motion from '../components/motion';
import Head from 'next/head';
import { ToastProvider } from '../components/toast';
import UploadTray from '../components/uploadTray';
import { UploadProvider } from '../lib/uploadManager';
import '../styles/globals.css';
import '../styles/study.css';

function Workspace({ Component, pageProps }) {
  const { user } = pageProps;
  const [identity, setIdentity] = useState(null);
  const onIdentity = useCallback((value) => setIdentity({ source: user, value }), [user]);
  const { title, wide } = Component.shell;
  return (
    <AppShell
      user={identity?.source === user ? identity.value : user}
      title={typeof title === 'function' ? title(pageProps) : title}
      wide={wide}
    >
      <Component {...pageProps} onIdentity={onIdentity} />
    </AppShell>
  );
}

export default function App({ Component, pageProps }) {
  return (
    <ToastProvider>
      <Motion />
      <Head>
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <link
          rel="icon"
          href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Crect width='32' height='32' rx='8' fill='%2393c572'/%3E%3Cpath d='M9 22c0-8 5-12 14-12 0 9-4 14-12 14' fill='none' stroke='%2314301f' stroke-width='2.4' stroke-linecap='round' stroke-linejoin='round'/%3E%3C/svg%3E"
        />
      </Head>
      <UploadProvider>
        {Component.shell && pageProps.user ? (
          <Workspace key={pageProps.user.id} Component={Component} pageProps={pageProps} />
        ) : (
          <Component {...pageProps} />
        )}
        <UploadTray />
      </UploadProvider>
    </ToastProvider>
  );
}

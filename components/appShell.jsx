import { menu, entities } from '../lib/model';
import {
  Wallet,
  ListChecks,
  MessageSquarePlus,
  TrendingUp,
  CalendarDays,
  Users,
  School,
  Languages,
  DoorOpen,
  ClipboardList,
  BookOpen,
  FileCheck,
  Settings,
  Contact,
  Network,
  Clock,
  Library,
  Building2,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import {
  Bell,
  BookMarked,
  FolderOpen,
  GraduationCap,
  LayoutDashboard,
  Leaf,
  LogOut,
  Menu,
  MessageSquare,
  Star,
  UserCircle,
  UserPlus,
  Video,
} from 'lucide-react';
import { api } from '../lib/apiClient';
import { closeSocket, getSocket } from '../lib/socketClient';
import { timeAgo } from '../lib/format';
import { useToast } from './toast';
import { Avatar, cx } from './ui';

const studentNav = [
  { href: '/student/meetings', label: 'Réunions', icon: Video },
  { href: '/student/messages', label: 'Messages', icon: MessageSquare, badge: true },
  { href: '/student/documents', label: 'Documents', icon: FolderOpen },
  { href: '/student/reviews', label: 'Mes avis', icon: Star },
];

const teacherNav = [
  { href: '/teacher/meetings', label: 'Réunions', icon: Video },
  { href: '/teacher/messages', label: 'Messages', icon: MessageSquare, badge: true },
  { href: '/teacher/documents', label: 'Documents', icon: FolderOpen },
];

function NotificationBell({ dark }) {
  const toast = useToast();
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [router.asPath]);
  useEffect(() => {
    const close = (e) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('keydown', close);
    return () => document.removeEventListener('keydown', close);
  }, []);
  const [data, setData] = useState({ notifications: [], unread: 0 });
  const box = useRef(null);

  const load = useCallback(async () => {
    try {
      setData(await api('/api/notifications', { redirectOnAuth: false }));
    } catch (error) {
      return;
    }
  }, []);

  useEffect(() => {
    load();
    const socket = getSocket();
    const onNew = (item) => {
      load();
      toast.info(item.title + (item.body ? ' · ' + item.body : ''), () => openItem(item));
    };
    socket.on('notification:new', onNew);
    socket.io.on('reconnect', load);
    const poll = setInterval(load, 30000);
    return () => {
      socket.off('notification:new', onNew);
      socket.io.off('reconnect', load);
      clearInterval(poll);
    };
  }, [load, toast]);

  useEffect(() => {
    if (!open) return undefined;
    const onClick = (event) => {
      if (box.current && !box.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('mousedown', onClick);
    return () => document.removeEventListener('mousedown', onClick);
  }, [open]);

  async function markAll() {
    await api('/api/notifications', { method: 'PATCH', json: { all: true } });
    load();
  }

  async function openItem(item) {
    setOpen(false);
    if (item.id && !item.isRead) {
      await api('/api/notifications', { method: 'PATCH', json: { id: item.id } }).catch(() => {});
      load();
    }
    if (item.link?.startsWith('/') && !item.link.startsWith('//')) router.push(item.link);
  }

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        className={cx(
          'relative rounded-xl p-2.5 transition',
          dark ? 'text-ink-600 hover:bg-forest-50' : 'text-ink-600 hover:bg-forest-50',
        )}
        aria-label="Notifications"
      >
        <Bell className="h-5 w-5" />
        {data.unread > 0 && (
          <span className="absolute right-1 top-1 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-pistachio-500 px-1 text-[10px] font-bold text-white">
            {data.unread > 9 ? '9+' : data.unread}
          </span>
        )}
      </button>
      {open && (
        <div className="absolute right-0 z-40 mt-2 w-80 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-forest-100 bg-white shadow-pop">
          <div className="flex items-center justify-between border-b border-forest-100 px-4 py-3">
            <span className="text-sm font-semibold text-forest-900">Notifications</span>
            <button type="button" aria-label="Fermer" className="ml-auto mr-2" onClick={() => setOpen(false)}>
              ✕
            </button>
            {data.unread > 0 && (
              <button
                type="button"
                onClick={markAll}
                className="text-xs font-medium text-pistachio-700 hover:underline"
              >
                Tout marquer comme lu
              </button>
            )}
          </div>
          <div className="max-h-96 overflow-y-auto">
            {data.notifications.length === 0 && (
              <p className="px-4 py-8 text-center text-sm text-ink-500">
                Aucune notification pour le moment.
              </p>
            )}
            {data.notifications.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => openItem(item)}
                className={cx(
                  'block w-full border-b border-forest-50 px-4 py-3 text-left hover:bg-paper',
                  !item.isRead && 'bg-pistachio-50',
                )}
              >
                <p className="text-sm font-semibold text-forest-900">{item.title}</p>
                {item.body && <p className="mt-0.5 text-xs text-ink-600">{item.body}</p>}
                <p className="mt-1 text-[11px] text-ink-400">{timeAgo(item.createdAt)}</p>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function AppShell({ user, title, children, wide = false }) {
  const router = useRouter();
  const toast = useToast();
  const [drawer, setDrawer] = useState(false);
  const [unread, setUnread] = useState(0);
  const [pendingRequests, setPendingRequests] = useState(0);
  const parent = user.role === 'parent';
  const isTeacher = user.role === 'teacher';
  const roleName = {
    parent: 'Parent',
    director: 'Direction',
    receptionist: 'Réception',
    super_admin: 'Administration',
    teacher: 'Professeur',
    student: 'Étudiant',
  }[user.role];
  const icons = {
    dashboard: LayoutDashboard,
    centers: Building2,
    directors: Contact,
    students: GraduationCap,
    parents: Users,
    kin: Network,
    teachers: Contact,
    subjects: Library,
    slots: Clock,
    languages: Languages,
    levels: BookMarked,
    courses: BookOpen,
    cohorts: School,
    assignments: Network,
    rooms: DoorOpen,
    enrollments: ClipboardList,
    lessons: CalendarDays,
    attendance: FileCheck,
    exams: BookOpen,
    results: Star,
    progress: TrendingUp,
    records: FolderOpen,
    profile: Settings,
  };
  const profileLink = isTeacher ? '/teacher/profile' : user.role === 'student' ? '/campus/profile' : null;
  const Identity = profileLink ? Link : 'div';
  const nav = parent
    ? ['Présences', 'Résultats', 'Devoirs', 'Échéances', 'Messages'].map((label, i) => ({
        label,
        href: '/family?tab=' + i,
        icon: [FileCheck, GraduationCap, ListChecks, Wallet, MessageSquare][i],
        badge: i === 4,
      }))
    : ['dashboard', ...menu[user.role].split(' ')]
        .filter((k) => k !== 'profile')
        .map((k) => ({
          href:
            user.role === 'teacher' && k === 'teachers'
              ? '/campus/teachers?fiche=' + user.id
              : '/campus/' + k,
          label:
            user.role === 'teacher' && k === 'teachers'
              ? 'Ma fiche et mes horaires'
              : k === 'centers' && user.role === 'director'
                ? 'Paramètres'
                : entities[k][0],
          icon: icons[k] || UserPlus,
        }))
        .concat(['director','receptionist'].includes(user.role)?[{href:'/crm',label:'Prospects',icon:Contact}]:[])
        .concat(user.role==='director'?[{href:'/marketing',label:'Marketing',icon:TrendingUp}]:user.role==='student'?[{href:'/offers',label:'Parrainage',icon:Star}]:[])
        .concat(
          user.role === 'director' ? [{ href: '/families', label: 'Accès parents', icon: Contact }] : [],
        )
        .concat(
          ['student', 'teacher', 'director'].includes(user.role)
            ? [{ href: '/placement', label: 'Tests de niveau', icon: ListChecks }]
            : [],
        )
        .concat(
          ['student', 'director'].includes(user.role)
            ? [{ href: '/certificates', label: 'Certificats', icon: GraduationCap }]
            : [],
        )
        .concat(isTeacher ? teacherNav : user.role === 'student' ? studentNav : [])
        .concat(
          ['student', 'teacher', 'director'].includes(user.role)
            ? [
                { href: '/modules', label: 'Modules', icon: GraduationCap },
                { href: '/homework', label: 'Devoirs', icon: ListChecks },
              ]
            : [],
        )
        .concat(
          user.role === 'super_admin'
            ? [{ href: '/overview', label: 'Comparatif des centres', icon: ListChecks }]
            : [],
        )
        .concat({
          href: '/finance',
          label:
            {
              teacher: 'Mes rémunérations',
              student: 'Mes paiements',
              super_admin: 'Abonnements',
              receptionist: 'Paiements',
            }[user.role] || 'Finances',
          icon: Wallet,
        })
        .concat({ href: '/feedback', label: 'Bugs et avis', icon: MessageSquarePlus })
        .filter((x) => x.href.startsWith('/campus/') || ['/teacher/meetings', '/student/meetings', '/teacher/messages', '/student/messages', '/teacher/documents', '/student/documents', '/modules', '/homework', '/student/reviews', '/feedback', '/finance', '/overview', '/placement', '/certificates', '/families'].includes(x.href));

  const PageIcon = parent
    ? nav[Number(router.query.tab) || 0]?.icon || Leaf
    : nav.find((item) => item.href.split('?')[0] === router.asPath.split('?')[0])?.icon || Leaf;
  const loadUnread = useCallback(async () => {
    try {
      const data = await api('/api/messages/unread', { redirectOnAuth: false });
      setUnread(data.unread);
      setPendingRequests(data.pendingRequests || 0);
    } catch (error) {
      return;
    }
  }, []);

  useEffect(() => {
    if (parent) {
      const update = (e) => setUnread(e.detail);
      window.addEventListener('family:badge', update);
      return () => window.removeEventListener('family:badge', update);
    }
    loadUnread();
    const socket = getSocket();
    const onMessage = (message) => {
      loadUnread();
      if (message && message.senderId !== user.id && !/\/messages$/.test(window.location.pathname)) {
        toast.info(`Nouveau message${message.senderName ? ` de ${message.senderName}` : ''}.`, () =>
          router.push((isTeacher ? '/teacher' : '/student') + '/messages?userId=' + message.senderId),
        );
      }
    };
    socket.on('message:new', onMessage);
    socket.on('message:read', loadUnread);
    socket.on('subscription:changed', loadUnread);
    socket.on('notification:new', loadUnread);
    socket.io.on('reconnect', loadUnread);
    window.addEventListener('classio:unread', loadUnread);
    const poll = setInterval(loadUnread, 30000);
    return () => {
      socket.off('message:new', onMessage);
      socket.off('message:read', loadUnread);
      socket.off('subscription:changed', loadUnread);
      socket.off('notification:new', loadUnread);
      socket.io.off('reconnect', loadUnread);
      window.removeEventListener('classio:unread', loadUnread);
      clearInterval(poll);
    };
  }, [loadUnread, toast, user.id]);

  useEffect(() => {
    setDrawer(false);
  }, [router.asPath]);

  useEffect(() => {
    if (!drawer) return undefined;
    const onKey = (event) => event.key === 'Escape' && setDrawer(false);
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [drawer]);

  async function logout() {
    try {
      await api('/api/auth/logout', { method: 'POST', redirectOnAuth: false });
    } catch (error) {
      toast.error('La déconnexion a échoué. Réessayez.');
      return;
    }
    closeSocket();
    window.location.href = '/login';
  }

  const sidebarTone = 'bg-forest-900 text-forest-100';

  const sidebar = (
    <div className={cx('campus-rail flex h-full flex-col', sidebarTone)}>
      <div className="flex items-center gap-2.5 px-5 py-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-pistachio-400 text-forest-900">
          <Leaf className="h-5 w-5" />
        </span>
        <div className="leading-tight">
          <p className={cx('text-lg font-bold tracking-tight', 'text-white')}>Classio</p>
          <p className={cx('text-[11px]', 'text-pistachio-300')}>{roleName}</p>
        </div>
      </div>
      <nav
        aria-label="Navigation principale"
        className="side-scroll min-h-0 flex-1 space-y-1 overflow-y-auto px-3 py-2"
      >
        {nav.map((item, index) => {
          const Icon = item.icon;
          const active = parent
            ? index === (Number(router.query.tab) || 0)
            : router.asPath.split('?')[0] === item.href.split('?')[0] ||
              (item.alt && router.pathname.startsWith(item.alt));
          return (
            <Link
              style={{ '--order': Math.min(index, 12) }}
              aria-current={active ? 'page' : undefined}
              key={item.href}
              href={item.href}
              className={cx(
                'flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition',
                active ? 'bg-pistachio-400 text-forest-900' : 'text-forest-100 hover:bg-forest-800',
              )}
            >
              <Icon className="h-5 w-5 shrink-0" />
              <span className="flex-1">{item.label}</span>
              {item.requests && pendingRequests > 0 && (
                <span className="rounded-full bg-pistachio-400 px-2 py-0.5 text-[11px] font-bold text-forest-900">
                  {pendingRequests}
                </span>
              )}
              {item.badge && unread > 0 && (
                <span className="rounded-full bg-pistachio-500 px-2 py-0.5 text-[11px] font-bold text-white">
                  {unread > 99 ? '99+' : unread}
                </span>
              )}
            </Link>
          );
        })}
      </nav>
      <div className={cx('m-3 rounded-2xl p-3', 'bg-forest-800')}>
        <div className="flex items-center gap-3">
          <Identity
            {...(profileLink
              ? { href: profileLink, title: 'Mon profil', 'aria-label': 'Mon profil · ' + user.fullName }
              : {})}
            className={
              'flex min-w-0 flex-1 items-center gap-2 rounded-xl p-1 ' +
              (profileLink ? 'transition hover:bg-forest-700' : '')
            }
          >
            <Avatar src={user.avatarUrl} name={user.fullName} size="sm" />
            <div className="min-w-0 flex-1">
              <p className={cx('truncate text-sm font-semibold', 'text-white')}>{user.fullName}</p>
              <p className={cx('truncate text-xs', 'text-forest-200')}>
                {profileLink ? 'Mon profil' : roleName}
              </p>
            </div>
            {profileLink && <UserCircle size={16} className="text-pistachio-300" />}
          </Identity>
          <button
            type="button"
            onClick={logout}
            className={cx(
              'rounded-lg p-2 transition',
              'text-forest-200 hover:bg-forest-700 hover:text-white',
            )}
            aria-label="Se déconnecter"
            title="Se déconnecter"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-paper text-ink-800">
      <Head>
        <title>{title ? `${title} - Classio` : 'Classio'}</title>
      </Head>
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 lg:block">{sidebar}</aside>
      <div
        className={cx(
          'fixed inset-0 z-40 overflow-hidden lg:hidden',
          drawer ? 'pointer-events-auto' : 'pointer-events-none',
        )}
        aria-hidden={!drawer}
        inert={drawer ? undefined : ''}
      >
        <div
          onClick={() => setDrawer(false)}
          className={cx(
            'absolute inset-0 bg-forest-950/50 transition-opacity duration-300',
            drawer ? 'opacity-100' : 'opacity-0',
          )}
        />
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navigation"
          className={cx(
            'absolute inset-x-0 bottom-0 h-[88vh] side-scroll overflow-y-auto rounded-t-3xl pb-[env(safe-area-inset-bottom)] shadow-pop transition-transform duration-300 ease-out',
            'bg-forest-900',
            drawer ? 'translate-y-0' : 'invisible translate-y-full',
          )}
        >
          <button
            type="button"
            onClick={() => setDrawer(false)}
            className="flex w-full justify-center pb-1 pt-3"
            aria-label="Fermer le menu"
          >
            <span className={cx('h-1.5 w-12 rounded-full', 'bg-forest-200/40')} />
          </button>
          {sidebar}
        </div>
      </div>
      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-forest-100 bg-white/90 px-4 backdrop-blur sm:px-6">
          <button
            type="button"
            onClick={() => setDrawer(true)}
            className="rounded-xl p-2 text-ink-600 hover:bg-forest-50 lg:hidden"
            aria-label="Ouvrir le menu"
          >
            <Menu className="h-5 w-5" />
          </button>
          <span className="hidden rounded-xl bg-pistachio-100 p-2 text-forest-700 sm:inline-flex">
            <PageIcon size={21} />
          </span>
          <h2 key={title} className="min-w-0 flex-1 truncate text-lg font-bold text-forest-900">
            {title}
          </h2>
          {parent ? (
            <Link href="/family?tab=4" aria-label="Messages du centre" className="soft">
              <Bell size={19} />
              {unread || ''}
            </Link>
          ) : (
            <NotificationBell />
          )}
          <div className="hidden items-center gap-3 border-l border-forest-100 pl-4 sm:flex">
            <Avatar src={user.avatarUrl} name={user.fullName} size="sm" />
            <div className="leading-tight">
              <p className="text-sm font-semibold text-forest-900">{user.fullName}</p>
              <p className="text-xs text-ink-500">{roleName}</p>
            </div>
          </div>
        </header>
        <main className={cx('mx-auto px-4 py-6 sm:px-6 sm:py-8', wide ? 'max-w-[1400px]' : 'max-w-6xl')}>
          {children}
        </main>
      </div>
    </div>
  );
}

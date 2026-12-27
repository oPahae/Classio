import dynamic from 'next/dynamic';
import { Person } from './controls';
const MeetingRoll = dynamic(() => import('./meetingRoll'), { ssr: false });
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import { useRouter } from 'next/router';
import {
  Copy,
  Download,
  Hand,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  MonitorOff,
  MonitorUp,
  Paperclip,
  PhoneOff,
  Radio,
  Send,
  Users,
  UserX,
  Video,
  VideoOff,
  WifiOff,
  X,
} from 'lucide-react';
import { api } from '../lib/apiClient';
import { formatSize, formatTime } from '../lib/format';
import { getSocket } from '../lib/socketClient';
import { useToast } from './toast';
import {
  Avatar,
  Badge,
  Button,
  ConfirmModal,
  FileTypeIcon,
  acceptAttribute,
  allowedExtensions,
  cx,
  extensionOfName,
  inputClass,
} from './ui';

const maxMeetingFile = 8 * 1024 * 1024;

function describeMediaError(error) {
  if (!error) return "Impossible d'accéder à la caméra ou au microphone.";
  if (error.name === 'NotAllowedError' || error.name === 'SecurityError') {
    return 'Accès à la caméra ou au microphone refusé. Autorisez-le dans les paramètres de votre navigateur puis réessayez.';
  }
  if (error.name === 'NotFoundError' || error.name === 'OverconstrainedError')
    return 'Aucune caméra ou aucun microphone détecté sur cet appareil.';
  if (error.name === 'NotReadableError' || error.name === 'AbortError')
    return 'La caméra ou le microphone est utilisé par une autre application.';
  if (error.message === 'insecure')
    return 'La caméra et le microphone exigent une connexion sécurisée (HTTPS ou localhost).';
  return "Impossible d'accéder à la caméra ou au microphone.";
}

async function acquireMedia(audio, video) {
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return { stream: new MediaStream(), error: new Error('insecure') };
  }
  const attempts = [];
  if (audio && video) attempts.push({ audio: true, video: { width: { ideal: 1280 }, height: { ideal: 720 } } });
  if (audio) attempts.push({ audio: true, video: false });
  if (video) attempts.push({ audio: false, video: { width: { ideal: 1280 }, height: { ideal: 720 } } });
  let firstError = null;
  for (const constraints of attempts) {
    try {
      return { stream: await navigator.mediaDevices.getUserMedia(constraints), error: firstError };
    } catch (error) {
      firstError = firstError || error;
    }
  }
  return { stream: new MediaStream(), error: firstError };
}

function VideoTile({
  stream,
  name,
  muted,
  camOn,
  micOn,
  handRaised,
  isHost,
  state,
  contain,
  avatarUrl,
  profileHref,
}) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream || null;
  }, [stream]);
  const showVideo = Boolean(stream) && camOn;
  return (
    <div className="relative aspect-video min-h-0 overflow-hidden rounded-2xl bg-forest-900">
      <video
        ref={ref}
        autoPlay
        playsInline
        muted={muted}
        className={cx(
          'h-full w-full',
          contain ? 'object-contain' : 'object-cover',
          !showVideo && 'opacity-0',
          muted && !contain && 'scale-x-[-1]',
        )}
      />
      {!showVideo && (
        <div className="absolute inset-0 flex items-center justify-center">
          <Avatar src={avatarUrl} name={name} size="xl" />
        </div>
      )}
      <div className="absolute inset-x-0 bottom-0 flex items-center gap-2 bg-gradient-to-t from-black/60 to-transparent p-2.5">
        {showVideo && <Avatar size="xs" src={avatarUrl} name={name} />}
        {profileHref ? (
          <a
            href={profileHref}
            target="_blank"
            rel="noreferrer"
            className="truncate text-xs font-semibold text-white hover:underline"
          >
            {name}
          </a>
        ) : (
          <span className="truncate text-xs font-semibold text-white">{name}</span>
        )}
        {isHost && <Badge tone="green">Animateur</Badge>}
        {!micOn && <MicOff className="h-3.5 w-3.5 shrink-0 text-red-300" />}
      </div>
      {handRaised && (
        <span className="absolute right-2.5 top-2.5 flex h-8 w-8 items-center justify-center rounded-full bg-amber-400 text-forest-900">
          <Hand className="h-4 w-4" />
        </span>
      )}
      {state && state !== 'connected' && state !== 'new' && (
        <span className="absolute left-2.5 top-2.5 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-[11px] text-white">
          <Loader2 className="h-3 w-3 animate-spin" />
          {state === 'failed' ? 'Connexion perdue' : 'Connexion instable'}
        </span>
      )}
    </div>
  );
}

function ControlButton({ onClick, active = true, danger, label, icon: Icon, badge }) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-label={label}
      className={cx(
        'relative flex h-12 w-12 items-center justify-center rounded-full transition focus:outline-none focus-visible:ring-2 focus-visible:ring-pistachio-300',
        danger
          ? 'bg-red-600 text-white hover:bg-red-500'
          : active
            ? 'bg-forest-700 text-white hover:bg-forest-600'
            : 'bg-white text-forest-900 hover:bg-pistachio-100',
      )}
    >
      <Icon className="h-5 w-5" />
      {badge ? (
        <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-pistachio-400 px-1 text-[10px] font-bold text-forest-900">
          {badge}
        </span>
      ) : null}
    </button>
  );
}

export default function MeetingRoom({ user, meetingId, backHref }) {
  const router = useRouter();
  const toast = useToast();
  const [phase, setPhase] = useState('loading');
  const [meeting, setMeeting] = useState(null);
  const [error, setError] = useState('');
  const [prejoin, setPrejoin] = useState({ mic: true, cam: true });
  const [localStream, setLocalStream] = useState(null);
  const [screenStream, setScreenStream] = useState(null);
  const [micOn, setMicOn] = useState(true);
  const [camOn, setCamOn] = useState(true);
  const [handRaised, setHandRaised] = useState(false);
  const [rolling, toggleRoll] = useState(false);
  const [isHost, setIsHost] = useState(false);
  const [participants, setParticipants] = useState({});
  const [remoteStreams, setRemoteStreams] = useState({});
  const [peerStates, setPeerStates] = useState({});
  const [panel, setPanel] = useState(null);
  const [chat, setChat] = useState([]);
  const [chatText, setChatText] = useState('');
  const [chatFile, setChatFile] = useState(null);
  const [unreadChat, setUnreadChat] = useState(0);
  const [connectionLost, setConnectionLost] = useState(false);
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [busy, setBusy] = useState(false);

  const socketRef = useRef(null);
  const peersRef = useRef(new Map());
  const localRef = useRef(null);
  const screenRef = useRef(null);
  const selfIdRef = useRef(null);
  const iceRef = useRef([]);
  const joinedRef = useRef(false);
  const listenersRef = useRef([]);
  const mediaRef = useRef({ micOn: true, camOn: true });
  const panelRef = useRef(null);
  const urlsRef = useRef([]);
  const chatEnd = useRef(null);
  const fileInput = useRef(null);

  useEffect(() => {
    panelRef.current = panel;
    if (panel === 'chat') setUnreadChat(0);
  }, [panel]);

  const loadMeeting = useCallback(async () => {
    try {
      const data = await api(`/api/meetings/${meetingId}`);
      setMeeting(data.meeting);
      setIsHost(data.meeting.isHost);
      setPhase(data.meeting.status === 'ended' ? 'ended' : 'prejoin');
    } catch (err) {
      setError(err.message);
      setPhase('error');
    }
  }, [meetingId]);

  useEffect(() => {
    if (meetingId) loadMeeting();
  }, [meetingId, loadMeeting]);

  const sendSignal = useCallback((to, data) => {
    if (socketRef.current) socketRef.current.emit('webrtc:signal', { to, data });
  }, []);

  const addRemoteStream = useCallback((socketId, stream) => {
    setRemoteStreams((current) => {
      const list = current[socketId] || [];
      if (list.some((item) => item.id === stream.id)) return current;
      return { ...current, [socketId]: [...list, stream] };
    });
  }, []);

  const dropRemoteStream = useCallback((socketId, streamId) => {
    setRemoteStreams((current) => {
      const list = current[socketId] || [];
      if (!list.some((item) => item.id === streamId)) return current;
      return { ...current, [socketId]: list.filter((item) => item.id !== streamId) };
    });
  }, []);

  const closePeer = useCallback((socketId) => {
    const peer = peersRef.current.get(socketId);
    if (peer) {
      clearTimeout(peer.restartTimer);
      peer.pc.onicecandidate = null;
      peer.pc.ontrack = null;
      peer.pc.onnegotiationneeded = null;
      peer.pc.onconnectionstatechange = null;
      peer.pc.close();
      peersRef.current.delete(socketId);
    }
    setRemoteStreams((current) => {
      if (!current[socketId]) return current;
      const copy = { ...current };
      delete copy[socketId];
      return copy;
    });
    setPeerStates((current) => {
      const copy = { ...current };
      delete copy[socketId];
      return copy;
    });
  }, []);

  const closeAllPeers = useCallback(() => {
    [...peersRef.current.keys()].forEach(closePeer);
  }, [closePeer]);

  const createPeer = useCallback(
    (remoteId) => {
      const existing = peersRef.current.get(remoteId);
      if (existing) return existing;
      const pc = new RTCPeerConnection({ iceServers: iceRef.current });
      const peer = {
        pc,
        polite: selfIdRef.current < remoteId,
        makingOffer: false,
        ignoreOffer: false,
        restartTimer: null,
      };
      peersRef.current.set(remoteId, peer);
      pc.onicecandidate = ({ candidate }) => {
        if (candidate) sendSignal(remoteId, { candidate });
      };
      pc.onnegotiationneeded = async () => {
        try {
          peer.makingOffer = true;
          await pc.setLocalDescription();
          sendSignal(remoteId, { description: pc.localDescription });
        } catch (err) {
          console.error(err);
        } finally {
          peer.makingOffer = false;
        }
      };
      pc.ontrack = ({ streams }) => {
        const stream = streams[0];
        if (!stream) return;
        addRemoteStream(remoteId, stream);
        stream.onremovetrack = () => {
          if (!stream.getTracks().length) dropRemoteStream(remoteId, stream.id);
        };
      };
      pc.onconnectionstatechange = () => {
        setPeerStates((current) => ({ ...current, [remoteId]: pc.connectionState }));
        clearTimeout(peer.restartTimer);
        if (pc.connectionState === 'failed') pc.restartIce();
        if (pc.connectionState === 'disconnected') {
          peer.restartTimer = setTimeout(() => {
            if (pc.connectionState === 'disconnected') pc.restartIce();
          }, 4000);
        }
      };
      if (localRef.current) localRef.current.getTracks().forEach((track) => pc.addTrack(track, localRef.current));
      if (screenRef.current)
        screenRef.current.getTracks().forEach((track) => pc.addTrack(track, screenRef.current));
      return peer;
    },
    [addRemoteStream, dropRemoteStream, sendSignal],
  );

  const handleSignal = useCallback(
    async ({ from, data }) => {
      const peer = createPeer(from);
      const pc = peer.pc;
      try {
        if (data.description) {
          const collision =
            data.description.type === 'offer' && (peer.makingOffer || pc.signalingState !== 'stable');
          peer.ignoreOffer = !peer.polite && collision;
          if (peer.ignoreOffer) return;
          await pc.setRemoteDescription(data.description);
          if (data.description.type === 'offer') {
            await pc.setLocalDescription();
            sendSignal(from, { description: pc.localDescription });
          }
        } else if (data.candidate) {
          try {
            await pc.addIceCandidate(data.candidate);
          } catch (err) {
            if (!peer.ignoreOffer) throw err;
          }
        }
      } catch (err) {
        console.error(err);
      }
    },
    [createPeer, sendSignal],
  );

  const announceMedia = useCallback(() => {
    if (socketRef.current) socketRef.current.emit('meeting:media', { ...mediaRef.current });
  }, []);

  const teardown = useCallback(() => {
    const socket = socketRef.current;
    if (socket) {
      listenersRef.current.forEach(([event, handler]) => socket.off(event, handler));
      listenersRef.current = [];
      if (joinedRef.current) socket.emit('meeting:leave');
    }
    joinedRef.current = false;
    closeAllPeers();
    [localRef.current, screenRef.current].forEach(
      (stream) => stream && stream.getTracks().forEach((track) => track.stop()),
    );
    localRef.current = null;
    screenRef.current = null;
    urlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    urlsRef.current = [];
    setLocalStream(null);
    setScreenStream(null);
  }, [closeAllPeers]);

  useEffect(() => () => teardown(), [teardown]);

  const joinRoom = useCallback(
    () =>
      new Promise((resolve, reject) => {
        const socket = socketRef.current;
        socket.emit('meeting:join', { meetingId: Number(meetingId) }, (result) => {
          if (!result || !result.ok) {
            reject(new Error((result && result.error) || 'Impossible de rejoindre la réunion.'));
            return;
          }
          selfIdRef.current = result.selfId;
          setIsHost(result.isHost);
          const map = {};
          result.participants.forEach((item) => {
            map[item.socketId] = item;
          });
          setParticipants(map);
          result.participants.forEach((item) => createPeer(item.socketId));
          joinedRef.current = true;
          announceMedia();
          if (screenRef.current) socket.emit('meeting:screen', { sharing: true, streamId: screenRef.current.id });
          resolve();
        });
      }),
    [meetingId, createPeer, announceMedia],
  );

  const finish = useCallback(
    (next) => {
      teardown();
      setPhase(next);
    },
    [teardown],
  );

  const registerListeners = useCallback(
    (socket) => {
      const on = (event, handler) => {
        socket.on(event, handler);
        listenersRef.current.push([event, handler]);
      };
      on('webrtc:signal', handleSignal);
      on('meeting:peerJoined', ({ participant }) => {
        setParticipants((current) => ({ ...current, [participant.socketId]: participant }));
        createPeer(participant.socketId);
        toast.info(`${participant.name} a rejoint la réunion.`);
        setChat((current) => [
          ...current,
          {
            id: `join-${participant.socketId}-${Date.now()}`,
            system: true,
            text: `${participant.name} a rejoint la réunion.`,
          },
        ]);
      });
      on('meeting:peerLeft', ({ socketId, name }) => {
        closePeer(socketId);
        setParticipants((current) => {
          const copy = { ...current };
          delete copy[socketId];
          return copy;
        });
        toast.info(`${name} a quitté la réunion.`);
        setChat((current) => [
          ...current,
          { id: `left-${socketId}-${Date.now()}`, system: true, text: `${name} a quitté la réunion.` },
        ]);
      });
      on('meeting:media', ({ socketId, micOn: mic, camOn: cam }) => {
        setParticipants((current) =>
          current[socketId]
            ? { ...current, [socketId]: { ...current[socketId], micOn: mic, camOn: cam } }
            : current,
        );
      });
      on('meeting:screen', ({ socketId, streamId, name }) => {
        setParticipants((current) =>
          current[socketId]
            ? { ...current, [socketId]: { ...current[socketId], screenStreamId: streamId } }
            : current,
        );
        if (streamId) toast.info(`${name} partage son écran.`);
      });
      on('meeting:hand', ({ socketId, raised, at, name }) => {
        if (socketId === selfIdRef.current) {
          setHandRaised(raised);
          return;
        }
        setParticipants((current) =>
          current[socketId]
            ? { ...current, [socketId]: { ...current[socketId], handRaised: raised, handAt: at } }
            : current,
        );
        if (raised) toast.info(`${name} demande la parole.`);
      });
      on('meeting:chat', (message) => {
        let file = null;
        if (message.file) {
          const url = URL.createObjectURL(new Blob([message.file.data], { type: message.file.mime }));
          urlsRef.current.push(url);
          file = { name: message.file.name, mime: message.file.mime, size: message.file.size, url };
        }
        setChat((current) => [...current, { ...message, file }]);
        if (panelRef.current !== 'chat' && message.from.socketId !== selfIdRef.current)
          setUnreadChat((value) => value + 1);
      });
      on('meeting:forceMute', () => {
        if (localRef.current) localRef.current.getAudioTracks().forEach((track) => (track.enabled = false));
        mediaRef.current.micOn = false;
        setMicOn(false);
        announceMedia();
        toast.info("L'animateur a coupé votre micro. Vous pouvez le réactiver.");
      });
      on('meeting:kicked', () => finish('kicked'));
      on('meeting:ended', () => finish('ended'));
      on('disconnect', () => setConnectionLost(true));
      on('connect', async () => {
        if (!joinedRef.current) return;
        closeAllPeers();
        setParticipants({});
        try {
          await joinRoom();
          setConnectionLost(false);
          toast.success('Connexion rétablie.');
        } catch (err) {
          if (/termin/.test(err.message)) finish('ended');
          else {
            setError(err.message);
            finish('error');
          }
        }
      });
    },
    [announceMedia, closeAllPeers, closePeer, createPeer, finish, handleSignal, joinRoom, toast],
  );

  async function start() {
    setPhase('joining');
    try {
      if (isHost && meeting.status === 'scheduled')
        await api(`/api/meetings/${meetingId}`, { method: 'PATCH', json: { action: 'start' } });
      const ice = await api('/api/meetings/iceServers');
      iceRef.current = ice.iceServers;
      const { stream, error: mediaError } = await acquireMedia(prejoin.mic, prejoin.cam);
      const hasAudio = stream.getAudioTracks().length > 0;
      const hasVideo = stream.getVideoTracks().length > 0;
      stream.getAudioTracks().forEach((track) => (track.enabled = prejoin.mic));
      stream.getVideoTracks().forEach((track) => (track.enabled = prejoin.cam));
      localRef.current = stream;
      mediaRef.current = { micOn: hasAudio && prejoin.mic, camOn: hasVideo && prejoin.cam };
      setLocalStream(stream);
      setMicOn(mediaRef.current.micOn);
      setCamOn(mediaRef.current.camOn);
      if (mediaError && (!hasAudio || !hasVideo)) toast.error(describeMediaError(mediaError));
      const socket = getSocket();
      socketRef.current = socket;
      if (!socket.connected) {
        await new Promise((resolve, reject) => {
          const timer = setTimeout(() => reject(new Error('Connexion au serveur impossible.')), 10000);
          socket.once('connect', () => {
            clearTimeout(timer);
            resolve();
          });
          socket.once('connect_error', () => {
            clearTimeout(timer);
            reject(new Error('Connexion au serveur temps réel impossible.'));
          });
        });
      }
      registerListeners(socket);
      await joinRoom();
      setPhase('live');
    } catch (err) {
      teardown();
      setError(err.message);
      setPhase('error');
    }
  }

  async function toggleTrack(kind) {
    const stream = localRef.current;
    const tracks = kind === 'audio' ? stream.getAudioTracks() : stream.getVideoTracks();
    if (!tracks.length) {
      try {
        const extra = await navigator.mediaDevices.getUserMedia(
          kind === 'audio' ? { audio: true } : { video: true },
        );
        extra.getTracks().forEach((track) => {
          stream.addTrack(track);
          peersRef.current.forEach((peer) => peer.pc.addTrack(track, stream));
        });
        setLocalStream(new MediaStream(stream.getTracks()));
        localRef.current = stream;
      } catch (err) {
        toast.error(describeMediaError(err));
        return;
      }
    } else {
      tracks.forEach((track) => (track.enabled = !track.enabled));
    }
    const nowOn = (kind === 'audio' ? stream.getAudioTracks() : stream.getVideoTracks()).some(
      (track) => track.enabled,
    );
    if (kind === 'audio') {
      mediaRef.current.micOn = nowOn;
      setMicOn(nowOn);
    } else {
      mediaRef.current.camOn = nowOn;
      setCamOn(nowOn);
    }
    announceMedia();
  }

  const stopScreen = useCallback(() => {
    const stream = screenRef.current;
    if (!stream) return;
    peersRef.current.forEach((peer) => {
      peer.pc.getSenders().forEach((sender) => {
        if (sender.track && stream.getTracks().includes(sender.track)) peer.pc.removeTrack(sender);
      });
    });
    stream.getTracks().forEach((track) => track.stop());
    screenRef.current = null;
    setScreenStream(null);
    if (socketRef.current) socketRef.current.emit('meeting:screen', { sharing: false });
  }, []);

  async function toggleScreen() {
    if (screenRef.current) {
      stopScreen();
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getDisplayMedia({ video: true, audio: true });
      screenRef.current = stream;
      setScreenStream(stream);
      peersRef.current.forEach((peer) => stream.getTracks().forEach((track) => peer.pc.addTrack(track, stream)));
      socketRef.current.emit('meeting:screen', { sharing: true, streamId: stream.id });
      stream.getVideoTracks()[0].addEventListener('ended', stopScreen);
    } catch (err) {
      if (err.name !== 'NotAllowedError') toast.error("Impossible de démarrer le partage d'écran.");
    }
  }

  function toggleHand() {
    socketRef.current.emit('meeting:hand', { raised: !handRaised });
    setHandRaised(!handRaised);
  }

  function pickChatFile(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    if (!allowedExtensions.includes(extensionOfName(file.name))) {
      toast.error("Ce type de fichier n'est pas autorisé.");
      return;
    }
    if (file.size > maxMeetingFile) {
      toast.error('Le fichier dépasse 8 Mo.');
      return;
    }
    setChatFile(file);
  }

  async function sendChat(event) {
    event.preventDefault();
    const text = chatText.trim();
    if (!text && !chatFile) return;
    const payload = { text };
    if (chatFile) payload.file = { name: chatFile.name, data: await chatFile.arrayBuffer() };
    socketRef.current.emit('meeting:chat', payload, (result) => {
      if (!result.ok) toast.error(result.error);
    });
    setChatText('');
    setChatFile(null);
  }

  useEffect(() => {
    if (panel === 'chat' && chatEnd.current) chatEnd.current.scrollIntoView({ block: 'end' });
  }, [chat, panel]);

  function leave() {
    teardown();
    router.push(backHref);
  }

  async function endMeeting() {
    setBusy(true);
    try {
      await api(`/api/meetings/${meetingId}`, { method: 'PATCH', json: { action: 'end' } });
      setConfirmEnd(false);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(meeting.code);
      toast.success('Code copié dans le presse-papiers.');
    } catch (err) {
      toast.error(`Copie impossible. Le code est ${meeting.code}.`);
    }
  }

  const hostEmit = (event, target) => socketRef.current.emit(event, { target });

  const profileOf = (item) =>
    user.role === 'student' && item.role === 'teacher' ? `/student/teacher/${item.userId}` : null;

  const everyone = useMemo(() => Object.values(participants), [participants]);
  const handQueue = useMemo(
    () => everyone.filter((item) => item.handRaised).sort((a, b) => (a.handAt || 0) - (b.handAt || 0)),
    [everyone],
  );

  const shares = [];
  if (screenStream) shares.push({ key: 'self-screen', stream: screenStream, name: 'Votre écran', muted: true });
  everyone.forEach((item) => {
    const stream = (remoteStreams[item.socketId] || []).find((candidate) => candidate.id === item.screenStreamId);
    if (item.screenStreamId && stream)
      shares.push({ key: `screen-${item.socketId}`, stream, name: `Écran de ${item.name}`, muted: false });
  });

  const tiles = [
    {
      key: 'self',
      stream: localStream,
      name: `${user.fullName} (vous)`,
      muted: true,
      camOn,
      micOn,
      handRaised,
      isHost,
      avatarUrl: user.avatarUrl,
    },
    ...everyone.map((item) => {
      const streams = remoteStreams[item.socketId] || [];
      const camera = streams.find((candidate) => candidate.id !== item.screenStreamId) || null;
      return {
        key: item.socketId,
        stream: camera,
        name: item.name,
        muted: false,
        camOn: item.camOn && Boolean(camera && camera.getVideoTracks().length),
        micOn: item.micOn,
        handRaised: item.handRaised,
        isHost: item.isHost,
        avatarUrl: item.avatarUrl,
        profileHref: profileOf(item),
        state: peerStates[item.socketId],
      };
    }),
  ];
  const gridClass =
    tiles.length === 1
      ? 'grid-cols-1 max-w-3xl mx-auto'
      : tiles.length <= 4
        ? 'grid-cols-1 sm:grid-cols-2'
        : tiles.length <= 9
          ? 'grid-cols-2 lg:grid-cols-3'
          : 'grid-cols-2 lg:grid-cols-4';
  const screenSupported =
    typeof navigator !== 'undefined' && navigator.mediaDevices && navigator.mediaDevices.getDisplayMedia;

  if (phase !== 'live') {
    return (
      <div className="flex min-h-screen items-center justify-center bg-forest-950 p-5">
        <Head>
          <title>Réunion - Classio</title>
        </Head>
        <div className="w-full max-w-md rounded-3xl bg-white p-7 shadow-pop">
          {(phase === 'loading' || phase === 'joining') && (
            <div className="flex flex-col items-center py-8 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-pistachio-500" />
              <p className="mt-4 text-sm text-ink-600">
                {phase === 'loading'
                  ? 'Chargement de la réunion'
                  : 'Connexion à la réunion, autorisez la caméra et le micro si votre navigateur le demande.'}
              </p>
            </div>
          )}
          {phase === 'prejoin' && meeting && (
            <>
              <Badge tone={meeting.status === 'live' ? 'green' : 'gray'}>
                {meeting.status === 'live' ? 'En direct' : 'Pas encore démarrée'}
              </Badge>
              <h1 className="mt-3 text-xl font-bold tracking-tight text-forest-900">{meeting.title}</h1>
              <p className="mt-1 text-sm text-ink-500">
                Animée par{' '}
                {user.role === 'student' ? (
                  <a
                    href={`/student/teacher/${meeting.teacherId}`}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-forest-900 hover:underline"
                  >
                    <Person src={meeting.teacherAvatar} name={meeting.teacherName} />
                  </a>
                ) : (
                  <Person src={meeting.teacherAvatar} name={meeting.teacherName} />
                )}
              </p>
              {meeting.description && <p className="mt-3 text-sm text-ink-700">{meeting.description}</p>}
              {(isHost || meeting.status === 'live') && (
                <div className="mt-6 grid grid-cols-2 gap-3">
                  {[
                    { key: 'mic', on: Mic, off: MicOff, label: 'Microphone' },
                    { key: 'cam', on: Video, off: VideoOff, label: 'Caméra' },
                  ].map((item) => {
                    const Icon = prejoin[item.key] ? item.on : item.off;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => setPrejoin((current) => ({ ...current, [item.key]: !current[item.key] }))}
                        className={cx(
                          'flex flex-col items-center gap-2 rounded-2xl border p-4 text-sm font-semibold transition',
                          prejoin[item.key]
                            ? 'border-pistachio-300 bg-pistachio-50 text-forest-900'
                            : 'border-forest-100 bg-paper text-ink-500',
                        )}
                      >
                        <Icon className="h-6 w-6" />
                        {item.label} {prejoin[item.key] ? 'activé' : 'désactivé'}
                      </button>
                    );
                  })}
                </div>
              )}
              <div className="mt-6 flex flex-col gap-2">
                {isHost && meeting.status === 'scheduled' && (
                  <Button size="lg" icon={Radio} onClick={start}>
                    Démarrer la réunion
                  </Button>
                )}
                {meeting.status === 'live' && (
                  <Button size="lg" icon={Video} onClick={start}>
                    Rejoindre la réunion
                  </Button>
                )}
                {!isHost && meeting.status === 'scheduled' && (
                  <>
                    <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
                      Le professeur n'a pas encore démarré la réunion. Revenez dans quelques instants.
                    </p>
                    <Button variant="secondary" onClick={loadMeeting}>
                      Vérifier à nouveau
                    </Button>
                  </>
                )}
                <Button variant="ghost" onClick={() => router.push(backHref)}>
                  Retour
                </Button>
              </div>
            </>
          )}
          {(phase === 'ended' || phase === 'kicked' || phase === 'error') && (
            <div className="text-center">
              <h1 className="text-xl font-bold text-forest-900">
                {phase === 'ended'
                  ? 'La réunion est terminée'
                  : phase === 'kicked'
                    ? 'Vous avez été exclu de la réunion'
                    : 'Impossible de rejoindre'}
              </h1>
              {phase === 'error' && <p className="mt-2 text-sm text-ink-600">{error}</p>}
              {phase === 'ended' && (
                <p className="mt-2 text-sm text-ink-600">Le chat de la réunion n'est pas conservé.</p>
              )}
              <Button className="mt-6" onClick={() => router.push(backHref)}>
                Retour aux réunions
              </Button>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 flex flex-col bg-forest-950 text-white">
      <Head>
        <title>{meeting.title} - Classio</title>
      </Head>
      <header className="flex items-center gap-3 border-b border-forest-800 px-4 py-3">
        <span className="flex h-2.5 w-2.5 rounded-full bg-red-500" />
        <h1 className="min-w-0 flex-1 truncate text-sm font-semibold">{meeting.title}</h1>
        {isHost && (
          <button
            type="button"
            onClick={copyCode}
            className="flex items-center gap-2 rounded-lg bg-forest-800 px-3 py-1.5 text-xs font-semibold hover:bg-forest-700"
          >
            <Copy className="h-3.5 w-3.5" />
            Code {meeting.code}
          </button>
        )}
        <span className="hidden text-xs text-forest-200 sm:inline">
          {tiles.length} participant{tiles.length > 1 ? 's' : ''}
        </span>
        {isHost && meeting.lessonId && (
          <button
            className="rounded-xl bg-pistachio-300 px-3 py-2 text-sm font-bold text-forest-950"
            type="button"
            onClick={() => toggleRoll(true)}
          >
            Présences<span className="hidden md:inline"> et compte rendu</span>
          </button>
        )}
      </header>
      {isHost && rolling && meeting.lessonId && (
        <MeetingRoll user={user} lessonId={meeting.lessonId} close={() => toggleRoll(false)} />
      )}
      {connectionLost && (
        <div className="flex items-center justify-center gap-2 bg-amber-500 px-4 py-2 text-xs font-semibold text-forest-950">
          <WifiOff className="h-4 w-4" />
          Connexion interrompue, reconnexion en cours...
        </div>
      )}
      <div className="relative flex min-h-0 flex-1">
        <main className="min-w-0 flex-1 overflow-y-auto p-3">
          {shares.length > 0 ? (
            <div className="flex h-full flex-col gap-3">
              <div className="min-h-0 flex-1">
                <div className="relative h-full overflow-hidden rounded-2xl bg-black">
                  <ScreenVideo stream={shares[0].stream} muted={shares[0].muted} />
                  <span className="absolute bottom-3 left-3 rounded-lg bg-black/60 px-2.5 py-1 text-xs font-semibold">
                    <Person src={shares[0].avatarUrl} name={shares[0].name} />
                  </span>
                </div>
              </div>
              <div className="flex shrink-0 gap-3 overflow-x-auto pb-1">
                {tiles.map((tile) => (
                  <div key={tile.key} className="w-44 shrink-0">
                    <VideoTile {...tile} />
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className={cx('grid gap-3', gridClass)}>
              {tiles.map((tile) => (
                <VideoTile key={tile.key} {...tile} />
              ))}
            </div>
          )}
        </main>
        {panel && (
          <aside className="absolute inset-0 z-10 flex flex-col bg-white text-ink-800 sm:static sm:w-80 sm:shrink-0 sm:border-l sm:border-forest-800">
            <div className="flex items-center justify-between border-b border-forest-100 px-4 py-3">
              <h2 className="text-sm font-semibold text-forest-900">
                {panel === 'chat' ? 'Chat de la réunion' : `Participants (${tiles.length})`}
              </h2>
              <button
                type="button"
                onClick={() => setPanel(null)}
                className="rounded-lg p-1.5 text-ink-500 hover:bg-forest-50"
                aria-label="Fermer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            {panel === 'participants' && (
              <div className="min-h-0 flex-1 overflow-y-auto p-3">
                {isHost && (
                  <section className="mb-4">
                    <h3 className="mb-2 flex items-center gap-2 text-xs font-semibold text-ink-500">
                      <Hand className="h-4 w-4 text-amber-500" />
                      Demandes de prise de parole ({handQueue.length})
                    </h3>
                    {handQueue.length === 0 && (
                      <p className="rounded-xl bg-paper px-3 py-3 text-xs text-ink-500">Aucune main levée.</p>
                    )}
                    {handQueue.map((item) => (
                      <div
                        key={item.socketId}
                        className="mb-2 flex items-center gap-2 rounded-xl bg-amber-50 px-3 py-2"
                      >
                        <Hand className="h-4 w-4 shrink-0 text-amber-500" />
                        <span className="min-w-0 flex-1 truncate text-sm font-medium">
                          <Person src={item.avatarUrl} name={item.name} />
                        </span>
                        <button
                          type="button"
                          onClick={() => hostEmit('meeting:lowerHand', item.socketId)}
                          className="rounded-lg px-2 py-1 text-xs font-semibold text-ink-700 hover:bg-white"
                        >
                          Baisser
                        </button>
                      </div>
                    ))}
                  </section>
                )}
                <ul className="space-y-1">
                  <li className="flex items-center gap-3 rounded-xl px-2 py-2">
                    <Avatar src={user.avatarUrl} name={user.fullName} size="sm" />
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{user.fullName} (vous)</span>
                    {micOn ? (
                      <Mic className="h-4 w-4 text-pistachio-600" />
                    ) : (
                      <MicOff className="h-4 w-4 text-red-500" />
                    )}
                  </li>
                  {everyone.map((item) => (
                    <li
                      key={item.socketId}
                      className="flex items-center gap-2 rounded-xl px-2 py-2 hover:bg-paper"
                    >
                      <Avatar src={item.avatarUrl} name={item.name} size="sm" />
                      <div className="min-w-0 flex-1">
                        {profileOf(item) ? (
                          <a
                            href={profileOf(item)}
                            target="_blank"
                            rel="noreferrer"
                            className="block truncate text-sm font-medium hover:underline"
                          >
                            {item.name}
                          </a>
                        ) : (
                          <p className="truncate text-sm font-medium">{item.name}</p>
                        )}
                        <p className="text-[11px] text-ink-400">
                          {item.role === 'teacher' ? 'Animateur' : 'Étudiant'}
                        </p>
                      </div>
                      {item.handRaised && <Hand className="h-4 w-4 text-amber-500" />}
                      {item.micOn ? (
                        <Mic className="h-4 w-4 text-pistachio-600" />
                      ) : (
                        <MicOff className="h-4 w-4 text-red-500" />
                      )}
                      {item.camOn ? (
                        <Video className="h-4 w-4 text-pistachio-600" />
                      ) : (
                        <VideoOff className="h-4 w-4 text-ink-400" />
                      )}
                      {isHost && !item.isHost && (
                        <>
                          <button
                            type="button"
                            onClick={() => hostEmit('meeting:forceMute', item.socketId)}
                            className="rounded-lg p-1.5 text-ink-500 hover:bg-forest-50"
                            title="Couper le micro"
                            aria-label="Couper le micro"
                          >
                            <MicOff className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => hostEmit('meeting:kick', item.socketId)}
                            className="rounded-lg p-1.5 text-red-500 hover:bg-red-50"
                            title="Exclure"
                            aria-label="Exclure"
                          >
                            <UserX className="h-4 w-4" />
                          </button>
                        </>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {panel === 'chat' && (
              <>
                <div className="min-h-0 flex-1 space-y-3 overflow-y-auto bg-paper p-3">
                  {chat.length === 0 && (
                    <p className="py-8 text-center text-xs text-ink-500">
                      Les messages sont visibles par tous les participants et ne sont pas conservés après la
                      réunion.
                    </p>
                  )}
                  {chat.map((message) =>
                    message.system ? (
                      <p key={message.id} className="text-center text-[11px] text-ink-400">
                        {message.text}
                      </p>
                    ) : (
                      <div
                        key={message.id}
                        className={cx(
                          'flex flex-col',
                          message.from.socketId === selfIdRef.current ? 'items-end' : 'items-start',
                        )}
                      >
                        <span className="mb-0.5 text-[11px] text-ink-400">
                          {message.from.socketId === selfIdRef.current ? (
                            'Vous'
                          ) : message.from.role === 'teacher' && user.role === 'student' ? (
                            <a
                              href={`/student/teacher/${message.from.userId}`}
                              target="_blank"
                              rel="noreferrer"
                              className="hover:underline"
                            >
                              <Person name={message.from.name} src={message.from.avatarUrl} />
                            </a>
                          ) : (
                            <Person name={message.from.name} src={message.from.avatarUrl} />
                          )}{' '}
                          - {formatTime(message.at)}
                        </span>
                        <div
                          className={cx(
                            'max-w-[90%] space-y-2 rounded-2xl px-3 py-2 text-sm',
                            message.from.socketId === selfIdRef.current
                              ? 'bg-forest-800 text-white'
                              : 'bg-white shadow-card',
                          )}
                        >
                          {message.file && message.file.mime.startsWith('image/') && (
                            <img src={message.file.url} alt={message.file.name} className="max-h-48 rounded-xl" />
                          )}
                          {message.file && !message.file.mime.startsWith('image/') && (
                            <a
                              href={message.file.url}
                              download={message.file.name}
                              className="flex items-center gap-2 text-xs"
                            >
                              <FileTypeIcon extension={extensionOfName(message.file.name)} />
                              <span className="min-w-0 flex-1 truncate font-semibold">{message.file.name}</span>
                              <Download className="h-4 w-4" />
                            </a>
                          )}
                          {message.file && message.file.mime.startsWith('image/') && (
                            <a
                              href={message.file.url}
                              download={message.file.name}
                              className="flex items-center gap-1 text-[11px] underline"
                            >
                              <Download className="h-3 w-3" />
                              {message.file.name} ({formatSize(message.file.size)})
                            </a>
                          )}
                          {message.text && <p className="whitespace-pre-wrap break-words">{message.text}</p>}
                        </div>
                      </div>
                    ),
                  )}
                  <div ref={chatEnd} />
                </div>
                <form onSubmit={sendChat} className="border-t border-forest-100 p-3">
                  {chatFile && (
                    <div className="mb-2 flex items-center gap-2 rounded-xl bg-paper px-3 py-2 text-xs">
                      <FileTypeIcon extension={extensionOfName(chatFile.name)} />
                      <span className="min-w-0 flex-1 truncate">{chatFile.name}</span>
                      <button type="button" onClick={() => setChatFile(null)} aria-label="Retirer">
                        <X className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                  <div className="flex items-center gap-2">
                    <input
                      ref={fileInput}
                      type="file"
                      accept={acceptAttribute}
                      className="hidden"
                      onChange={pickChatFile}
                    />
                    <Button
                      variant="ghost"
                      onClick={() => fileInput.current.click()}
                      className="!px-2.5"
                      aria-label="Joindre un fichier"
                    >
                      <Paperclip className="h-5 w-5" />
                    </Button>
                    <input
                      className={inputClass}
                      placeholder="Votre message"
                      maxLength={2000}
                      value={chatText}
                      onChange={(event) => setChatText(event.target.value)}
                    />
                    <Button type="submit" className="!px-3" aria-label="Envoyer">
                      <Send className="h-5 w-5" />
                    </Button>
                  </div>
                </form>
              </>
            )}
          </aside>
        )}
      </div>
      <footer className="flex flex-wrap items-center justify-center gap-3 border-t border-forest-800 px-4 py-3">
        <ControlButton
          onClick={() => toggleTrack('audio')}
          active={micOn}
          label={micOn ? 'Couper le micro' : 'Activer le micro'}
          icon={micOn ? Mic : MicOff}
        />
        <ControlButton
          onClick={() => toggleTrack('video')}
          active={camOn}
          label={camOn ? 'Désactiver la caméra' : 'Activer la caméra'}
          icon={camOn ? Video : VideoOff}
        />
        {screenSupported && (
          <ControlButton
            onClick={toggleScreen}
            active={!screenStream}
            label={screenStream ? 'Arrêter le partage' : "Partager l'écran"}
            icon={screenStream ? MonitorOff : MonitorUp}
          />
        )}
        {!isHost && (
          <ControlButton
            onClick={toggleHand}
            active={!handRaised}
            label={handRaised ? 'Baisser la main' : 'Lever la main'}
            icon={Hand}
          />
        )}
        <ControlButton
          onClick={() => setPanel(panel === 'participants' ? null : 'participants')}
          label="Participants"
          icon={Users}
          badge={isHost && handQueue.length ? handQueue.length : tiles.length}
        />
        <ControlButton
          onClick={() => setPanel(panel === 'chat' ? null : 'chat')}
          label="Chat"
          icon={MessageSquare}
          badge={unreadChat || null}
        />
        <ControlButton onClick={leave} danger label="Quitter la réunion" icon={PhoneOff} />
        {isHost && (
          <Button variant="danger" onClick={() => setConfirmEnd(true)}>
            Terminer pour tous
          </Button>
        )}
      </footer>
      <ConfirmModal
        open={confirmEnd}
        onClose={() => setConfirmEnd(false)}
        onConfirm={endMeeting}
        loading={busy}
        title="Terminer la réunion"
        message="La réunion sera fermée pour tous les participants et ne pourra plus être rejointe."
        confirmLabel="Terminer la réunion"
      />
    </div>
  );
}

function ScreenVideo({ stream, muted }) {
  const ref = useRef(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return <video ref={ref} autoPlay playsInline muted={muted} className="h-full w-full object-contain" />;
}

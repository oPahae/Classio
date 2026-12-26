import { useEffect, useRef, useState } from 'react';
import { Send, Trash2 } from 'lucide-react';

const maxSeconds = 300;

function pickMime() {
  const options = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus'];
  return options.find((type) => window.MediaRecorder && MediaRecorder.isTypeSupported(type)) || '';
}

function clock(total) {
  const minutes = Math.floor(total / 60);
  const seconds = Math.floor(total % 60);
  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

export function VoiceBar({ onSend, onCancel }) {
  const [seconds, setSeconds] = useState(0);
  const [error, setError] = useState('');
  const [ready, setReady] = useState(false);
  const recorder = useRef(null);
  const stream = useRef(null);
  const chunks = useRef([]);
  const sendOnStop = useRef(false);

  function finish() {
    sendOnStop.current = true;
    if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop();
  }

  useEffect(() => {
    let alive = true;
    let timer = null;
    async function begin() {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || !window.MediaRecorder) {
        setError("L'enregistrement vocal n'est pas disponible sur ce navigateur ou cette connexion (HTTPS requis).");
        return;
      }
      try {
        const media = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!alive) {
          media.getTracks().forEach((track) => track.stop());
          return;
        }
        stream.current = media;
        const mime = pickMime();
        const instance = new MediaRecorder(media, mime ? { mimeType: mime } : undefined);
        recorder.current = instance;
        instance.ondataavailable = (event) => {
          if (event.data && event.data.size) chunks.current.push(event.data);
        };
        instance.onstop = () => {
          media.getTracks().forEach((track) => track.stop());
          if (!sendOnStop.current || !chunks.current.length) return;
          const type = instance.mimeType || mime || 'audio/webm';
          const extension = type.includes('mp4') ? 'm4a' : type.includes('ogg') ? 'ogg' : 'webm';
          const blob = new Blob(chunks.current, { type });
          onSend(new File([blob], `message-vocal-${Date.now()}.${extension}`, { type }));
        };
        instance.start(250);
        setReady(true);
        timer = setInterval(() => setSeconds((value) => value + 1), 1000);
      } catch (err) {
        setError(
          err && (err.name === 'NotAllowedError' || err.name === 'SecurityError')
            ? "Accès au microphone refusé. Autorisez-le dans les paramètres de votre navigateur."
            : err && err.name === 'NotFoundError'
            ? 'Aucun microphone détecté sur cet appareil.'
            : "Impossible de démarrer l'enregistrement."
        );
      }
    }
    begin();
    return () => {
      alive = false;
      clearInterval(timer);
      if (recorder.current && recorder.current.state !== 'inactive') recorder.current.stop();
      if (stream.current) stream.current.getTracks().forEach((track) => track.stop());
    };
  }, []);

  useEffect(() => {
    if (seconds >= maxSeconds) finish();
  }, [seconds]);

  if (error) {
    return (
      <div className="flex items-center gap-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
        <span className="min-w-0 flex-1">{error}</span>
        <button type="button" onClick={onCancel} className="shrink-0 font-semibold hover:underline">
          Fermer
        </button>
      </div>
    );
  }

  return (
    <div className="flex items-center gap-3 rounded-xl bg-red-50 px-3 py-2" role="status" aria-label="Enregistrement en cours">
      <button type="button" onClick={onCancel} className="rounded-lg p-2 text-red-600 hover:bg-red-100" aria-label="Annuler l'enregistrement" title="Annuler">
        <Trash2 className="h-5 w-5" />
      </button>
      <span className={`h-2.5 w-2.5 shrink-0 rounded-full bg-red-600 ${ready ? 'animate-pulse' : 'opacity-40'}`} />
      <span className="min-w-0 flex-1 text-sm font-semibold tabular-nums text-red-700">
        {ready ? `Enregistrement ${clock(seconds)}` : 'Autorisez le microphone...'}
        <span className="ml-2 text-xs font-normal text-red-400">max {clock(maxSeconds)}</span>
      </span>
      <button
        type="button"
        onClick={finish}
        disabled={!ready || seconds < 1}
        className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-pistachio-400 text-forest-900 hover:bg-pistachio-300 disabled:opacity-50"
        aria-label="Envoyer le message vocal"
        title="Envoyer"
      >
        <Send className="h-5 w-5" />
      </button>
    </div>
  );
}

export function VoicePlayer({ src }) {
  const ref = useRef(null);

  function fixDuration() {
    const audio = ref.current;
    if (!audio || audio.duration !== Infinity) return;
    const restore = () => {
      audio.removeEventListener('timeupdate', restore);
      audio.currentTime = 0;
    };
    audio.addEventListener('timeupdate', restore);
    audio.currentTime = 1e101;
  }

  return <audio ref={ref} controls preload="metadata" src={src} onLoadedMetadata={fixDuration} className="h-10 w-56 max-w-full sm:w-64" />;
}

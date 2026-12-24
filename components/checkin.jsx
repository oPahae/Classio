import { useEffect, useRef, useState } from 'react';
import { QrCode, ScanLine } from 'lucide-react';
import { Modal } from './ui';
import { api } from '../lib/apiClient';
function Card() {
  const [image, set] = useState(''),
    [error, fail] = useState('');
  useEffect(() => {
    let active = true;
    function load() {
      api('/api/checkin')
        .then((r) => {
          if (active) {
            set(r.image);
            fail('');
          }
        })
        .catch((e) => {
          if (active) fail(e.message);
        });
    }
    load();
    const timer = setInterval(load, 60000);
    return () => {
      active = false;
      clearInterval(timer);
    };
  }, []);
  return (
    <div className="text-center">
      {error || (!image ? 'Préparation…' : <img className="mx-auto" alt="Mon QR de présence" src={image} />)}
      <p>Présentez ce code au professeur. Il se renouvelle chaque minute.</p>
    </div>
  );
}
function Scanner({ lessonId, refresh }) {
  const ref = useRef(),
    lock = useRef(false),
    last = useRef(null),
    [info, set] = useState('Cadrez le QR de l’étudiant.'),
    [error, fail] = useState('');
  async function decode(source, w, h, once = false) {
    if (lock.current || !w || !h) return;
    lock.current = true;
    try {
      const jsQR = (await import('jsqr')).default;
      const canvas = document.createElement('canvas'),
        scale = Math.min(1, 960 / Math.max(w, h));
      canvas.width = w * scale;
      canvas.height = h * scale;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
      const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
      const code = jsQR(pixels.data, pixels.width, pixels.height);
      if (!code) {
        if (once) set('Aucun QR détecté dans cette image.');
        return;
      }
      if (!once && last.current === code.data) return;
      const r = await api('/api/checkin', { method: 'POST', json: { token: code.data, lessonId } });
      last.current = code.data;
      set(r.name + ' · ' + r.state + ' · enregistré');
      await refresh();
      await new Promise((resolve) => setTimeout(resolve, 450));
    } catch (e) {
      set(e.message);
      await new Promise((resolve) => setTimeout(resolve, 1500));
    } finally {
      lock.current = false;
    }
  }
  useEffect(() => {
    let alive = true,
      stream,
      timer;
    async function start() {
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
        });
        if (!alive) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const v = ref.current;
        v.srcObject = stream;
        await v.play();
        if (alive) timer = setInterval(() => decode(v, v.videoWidth, v.videoHeight), 360);
      } catch {
        if (alive)
          fail('Caméra indisponible. Autorisez la caméra sur HTTPS ou localhost, ou choisissez une image.');
      }
    }
    start();
    return () => {
      alive = false;
      clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [lessonId]);
  return (
    <div className="study8 space-y-3">
      {error ? <p>{error}</p> : <video ref={ref} muted playsInline />}
      <p className="note8 font-bold" role="status">
        {info}
      </p>
      <p>
        Le scan enregistre la présence immédiatement. Après l’heure de début, le statut est « En retard ».
      </p>
      <label>
        Lire une image
        <input
          type="file"
          accept="image/*"
          onChange={async (e) => {
            const file = e.target.files[0];
            e.target.value = '';
            if (file)
              try {
                const img = await createImageBitmap(file);
                await decode(img, img.width, img.height, true);
                img.close();
              } catch {
                set('Image illisible.');
              }
          }}
        />
      </label>
    </div>
  );
}
export default function Checkin({ lessonId, refresh }) {
  const [open, set] = useState(false);
  const title = lessonId ? 'Scanner un QR code' : 'Mon QR de présence';
  return (
    <>
      <button type="button" className="action" onClick={() => set(true)}>
        {lessonId ? <ScanLine size={18} /> : <QrCode size={18} />}
        {title}
      </button>
      {open && (
        <Modal open onClose={() => set(false)} title={title}>
          {lessonId ? <Scanner {...{ lessonId, refresh }} /> : <Card />}
        </Modal>
      )}
    </>
  );
}

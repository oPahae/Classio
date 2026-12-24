const path = require('path');
const multer = require('multer');
const { limits } = require('./config');
const { ApiError } = require('./validate');

const DOCUMENT_TYPES = {
  mp4: 'video/mp4',
  mp3: 'audio/mpeg',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
  webm: 'video/webm',
  pdf: 'application/pdf',
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  txt: 'text/plain; charset=utf-8',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  gif: 'image/gif',
  webp: 'image/webp',
};

const AUDIO_TYPES = {
  webm: 'audio/webm',
  ogg: 'audio/ogg',
  m4a: 'audio/mp4',
};

const TYPES = { ...DOCUMENT_TYPES, ...AUDIO_TYPES };
const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'gif', 'webp'];
const AUDIO_EXTENSIONS = Object.keys(AUDIO_TYPES);
const AVATAR_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp'];
const INLINE_EXTENSIONS = ['mp3', 'mp4', 'webm', 'pdf', 'txt', ...IMAGE_EXTENSIONS, ...AUDIO_EXTENSIONS];

function extensionOf(name) {
  return path
    .extname(String(name || ''))
    .replace('.', '')
    .toLowerCase();
}

function fixName(name) {
  const decoded = Buffer.from(String(name || ''), 'latin1').toString('utf8');
  const clean = decoded.includes('\ufffd') ? String(name) : decoded;
  return clean.replace(/[\\/\u0000-\u001f]/g, '_').slice(-200);
}

function sniffBuffer(buffer, extension) {
  const head = buffer.subarray(0, 16);
  switch (extension) {
    case 'pdf':
      return head.subarray(0, 4).toString('latin1') === '%PDF';
    case 'png':
      return head[0] === 0x89 && head.subarray(1, 4).toString('latin1') === 'PNG';
    case 'jpg':
    case 'jpeg':
      return head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
    case 'gif':
      return head.subarray(0, 4).toString('latin1') === 'GIF8';
    case 'webp':
      return (
        head.subarray(0, 4).toString('latin1') === 'RIFF' &&
        head.subarray(8, 12).toString('latin1') === 'WEBP'
      );
    case 'docx':
    case 'pptx':
    case 'xlsx':
      return head[0] === 0x50 && head[1] === 0x4b;
    case 'txt':
      return !buffer.subarray(0, 8192).includes(0);
    case 'webm':
      return head[0] === 0x1a && head[1] === 0x45 && head[2] === 0xdf && head[3] === 0xa3;
    case 'ogg':
      return head.subarray(0, 4).toString('latin1') === 'OggS';
    case 'mp3':
      return head.subarray(0, 3).toString() === 'ID3' || (head[0] === 255 && (head[1] & 224) === 224);
    case 'mp4':
    case 'm4a':
      return head.subarray(4, 8).toString('latin1') === 'ftyp';
    default:
      return false;
  }
}

function buildUploader(allowed, maxSize, maxFiles, fieldSize = 20000) {
  return multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: maxSize, files: maxFiles, fields: 20, fieldSize },
    fileFilter: (req, file, cb) => {
      const extension = extensionOf(fixName(file.originalname));
      if (!allowed.includes(extension)) {
        cb(new ApiError(400, `Le type de fichier .${extension || 'inconnu'} n'est pas autorisé.`));
        return;
      }
      cb(null, true);
    },
  });
}

const uploaders = {
  study: {
    build: () => buildUploader(Object.keys(DOCUMENT_TYPES), limits.document, 1, 180000).array('files', 1),
    size: () => limits.document,
    count: 1,
  },
  avatar: {
    build: () => buildUploader(AVATAR_EXTENSIONS, limits.avatar, 1).single('avatar'),
    size: () => limits.avatar,
    count: 1,
  },
  documents: {
    build: () => buildUploader(Object.keys(DOCUMENT_TYPES), limits.document, 10).array('files', 10),
    size: () => limits.document,
    count: 10,
  },
  attachments: {
    build: () => buildUploader(Object.keys(TYPES), limits.attachment, 5).array('files', 5),
    size: () => limits.attachment,
    count: 5,
  },
};

function runMiddleware(req, res, middleware) {
  return new Promise((resolve, reject) => {
    middleware(req, res, (error) => (error ? reject(error) : resolve()));
  });
}

async function receive(req, res, type) {
  const config = uploaders[type];
  const declared = Number(req.headers['content-length']) || 0;
  if (declared > config.size() * config.count + 1024 * 1024) {
    throw new ApiError(413, 'Les fichiers envoyés dépassent la taille maximale autorisée.');
  }
  await runMiddleware(req, res, config.build());
  const files = type === 'avatar' ? (req.file ? [req.file] : []) : req.files || [];
  for (const file of files) {
    file.originalName = fixName(file.originalname);
    file.extension = extensionOf(file.originalName);
    if (!sniffBuffer(file.buffer, file.extension)) {
      throw new ApiError(400, `Le contenu du fichier « ${file.originalName} » ne correspond pas à son type.`);
    }
  }
  return files;
}

function contentDisposition(disposition, name) {
  const ascii = name.replace(/[^\x20-\x7e]/g, '_').replace(/["\\]/g, '_');
  return `${disposition}; filename="${ascii}"; filename*=UTF-8''${encodeURIComponent(name)}`;
}

function sendBuffer(req, res, { buffer, name, inline, video = false }) {
  if (!buffer) throw new ApiError(404, 'Fichier introuvable.');
  const extension = extensionOf(name);
  const mime = video && extension === 'webm' ? 'video/webm' : TYPES[extension] || 'application/octet-stream';
  const allowInline = inline && INLINE_EXTENSIONS.includes(extension);
  const total = buffer.length;
  res.setHeader('Content-Type', mime);
  res.setHeader('Accept-Ranges', 'bytes');
  res.setHeader('Content-Disposition', contentDisposition(allowInline ? 'inline' : 'attachment', name));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  if (!res.getHeader('Cache-Control')) res.setHeader('Cache-Control', 'private, max-age=0, must-revalidate');
  const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '');
  if (range && (range[1] || range[2])) {
    let start = range[1] ? parseInt(range[1], 10) : total - parseInt(range[2], 10);
    let end = range[1] && range[2] ? parseInt(range[2], 10) : total - 1;
    start = Math.max(0, start);
    end = Math.min(end, total - 1);
    if (start > end || start >= total) {
      res.status(416).setHeader('Content-Range', `bytes */${total}`);
      res.end();
      return;
    }
    res.status(206);
    res.setHeader('Content-Range', `bytes ${start}-${end}/${total}`);
    res.setHeader('Content-Length', end - start + 1);
    res.end(buffer.subarray(start, end + 1));
    return;
  }
  res.setHeader('Content-Length', total);
  res.end(buffer);
}

module.exports = {
  TYPES,
  IMAGE_EXTENSIONS,
  AUDIO_EXTENSIONS,
  extensionOf,
  fixName,
  sniffBuffer,
  receive,
  sendBuffer,
};

const { createServer } = require('http');
const next = require('next');
const { Server } = require('socket.io');
const { loadEnvConfig } = require('@next/env');

const dev = process.env.NODE_ENV !== 'production';
loadEnvConfig(process.cwd(), dev);

const hostname = process.env.HOST || 'localhost';
const port = parseInt(process.env.PORT, 10) || 3000;

if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 16) {
  console.error('JWT_SECRET est manquant ou trop court. Copiez .env.example vers .env.local et renseignez-le.');
  process.exit(1);
}

const { attachSocketServer } = require('./lib/socketServer');

const httpServer = createServer();
const app = next({ dev, hostname, port, httpServer });
const handle = app.getRequestHandler();

app.prepare().then(() => {
  httpServer.on('request', (req, res) => {
    handle(req, res);
  });
  const io = new Server(httpServer, {
    path: '/socket.io',
    maxHttpBufferSize: 12 * 1024 * 1024,
    destroyUpgrade: false,
    cors: process.env.NEXT_PUBLIC_APP_URL ? { origin: process.env.NEXT_PUBLIC_APP_URL, credentials: true } : undefined
  });
  global.io = io;
  const outreach=()=>require("./lib/outreach").tick().catch(()=>console.warn("CRM indisponible, vérifiez la migration V10")); outreach(); setInterval(outreach,60000).unref();
  attachSocketServer(io);
  const remind=()=>require("./lib/mail").reminders().catch(()=>console.warn("Rappels indisponibles")); remind(); setInterval(remind,300000).unref();
  const due=()=>require('./lib/finance').remind().catch(()=>console.warn('Relances financières indisponibles'));
  due();setInterval(due,3600000).unref();
  httpServer.listen(port, hostname, () => {
    console.log(`Classio est disponible sur http://${hostname}:${port} (${dev ? 'développement' : 'production'})`);
  });
});

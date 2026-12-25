import { route } from '../../../lib/api';

export default route({
  GET: async (req, res) => {
    const stun = (process.env.STUN_SERVER || 'stun:stun.l.google.com:19302')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    const iceServers = [{ urls: stun }];
    const turn = (process.env.TURN_SERVER || '')
      .split(',')
      .map((item) => item.trim())
      .filter(Boolean);
    if (turn.length) {
      iceServers.push({
        urls: turn,
        username: process.env.TURN_USERNAME || undefined,
        credential: process.env.TURN_PASSWORD || undefined,
      });
    }
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ iceServers, hasTurn: turn.length > 0 });
  },
});

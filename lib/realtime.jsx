import { useEffect, useRef } from 'react';
import { getSocket } from './socketClient';

const defaultEvents = [
  'notification:new',
  'message:new',
  'chat:change',
  'message:read',
  'subscription:changed',
  'meeting:changed',
];

export function useLive(callback, events = defaultEvents) {
  const latest = useRef(callback);
  latest.current = callback;

  useEffect(() => {
    const socket = getSocket();
    let timer = null;
    const fire = () => {
      clearTimeout(timer);
      timer = setTimeout(() => latest.current(), 250);
    };
    const onVisible = () => {
      if (document.visibilityState === 'visible') fire();
    };
    events.forEach((event) => socket.on(event, fire));
    socket.io.on('reconnect', fire);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      events.forEach((event) => socket.off(event, fire));
      socket.io.off('reconnect', fire);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, []);
}

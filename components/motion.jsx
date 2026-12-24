import { useEffect } from 'react';
import Router from 'next/router';

export default function Motion() {
  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const root = document.documentElement;
    function start() {
      root.classList.add('opening-page');
    }
    function finish() {
      root.classList.remove('opening-page');
    }
    function press(e) {
      if (reduced.matches || e.button !== 0) return;
      const target = e.target.closest('button:not(:disabled),.campus-rail a,.action,.soft');
      if (!target || target.closest('[data-classio-modal][data-closing]')) return;
      const b = target.getBoundingClientRect();
      const wave = document.createElement('span');
      wave.className = 'press-wave';
      wave.setAttribute('aria-hidden', 'true');
      Object.assign(wave.style, {
        left: b.left + 'px',
        top: b.top + 'px',
        width: b.width + 'px',
        height: b.height + 'px',
        borderRadius: getComputedStyle(target).borderRadius,
      });
      const dot = document.createElement('span');
      dot.style.left = e.clientX - b.left + 'px';
      dot.style.top = e.clientY - b.top + 'px';
      wave.append(dot);
      document.body.append(wave);
      const anim = dot.animate(
        [
          { transform: 'scale(0)', opacity: 0.55 },
          { transform: 'scale(' + Math.hypot(b.width, b.height) / 12 + ')', opacity: 0 },
        ],
        { duration: 420, easing: 'ease-out' },
      );
      anim.onfinish = anim.oncancel = () => wave.remove();
    }
    document.addEventListener('pointerdown', press);
    Router.events.on('routeChangeStart', start);
    Router.events.on('routeChangeComplete', finish);
    Router.events.on('routeChangeError', finish);
    return () => {
      finish();
      document.removeEventListener('pointerdown', press);
      Router.events.off('routeChangeStart', start);
      Router.events.off('routeChangeComplete', finish);
      Router.events.off('routeChangeError', finish);
    };
  }, []);
  return null;
}

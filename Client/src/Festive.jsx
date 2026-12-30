import { useEffect, useRef } from 'react';

export function Snow({ on }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!on) return;
    const canvas = ref.current;
    const ctx = canvas.getContext('2d');
    let flakes = [], frame, last = 0;

    const resize = () => {
      const ratio = window.devicePixelRatio || 1;
      canvas.width = window.innerWidth * ratio;
      canvas.height = window.innerHeight * ratio;
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      flakes = Array.from({ length: Math.min(220, Math.round(window.innerWidth / 6)) }, () => ({
        x: Math.random() * window.innerWidth, y: Math.random() * window.innerHeight,
        r: 1 + Math.random() * 2.8, phase: Math.random() * 6.3,
      }));
    };
    const draw = (time) => {
      const dt = Math.min((time - last) / 1000, 0.05) || 0;
      last = time;
      ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
      ctx.fillStyle = 'rgba(255,255,255,.85)';
      for (const f of flakes) {
        f.y += (18 + f.r * 18) * dt;
        f.x += Math.sin(time / 1400 + f.phase) * f.r * 8 * dt;
        if (f.y > window.innerHeight + 4) { f.y = -4; f.x = Math.random() * window.innerWidth; }
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      frame = requestAnimationFrame(draw);
    };

    resize();
    window.addEventListener('resize', resize);
    frame = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    };
  }, [on]);

  return <canvas id="snow" ref={ref} aria-hidden="true" />;
}

const colors = ['#ff4d5e', '#ffcf5c', '#4ddc8a', '#5cb8ff'];
export const Lights = () => (
  <div className="lights" aria-hidden="true">
    {Array.from({ length: 28 }, (_, i) => <i key={i} style={{ '--c': colors[i % 4], animationDelay: `${(i % 4) * 0.5}s` }} />)}
  </div>
);

import React, { useEffect, useRef } from 'react';

interface Point {
  x: number;
  y: number;
  ox: number;
  oy: number;
  vx: number;
  vy: number;
}

export const MeshBackground: React.FC = () => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const mouseRef = useRef<{ x: number; y: number; active: boolean }>({
    x: -9999,
    y: -9999,
    active: false,
  });
  const rafRef = useRef<number | null>(null);
  const pointsRef = useRef<Point[]>([]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const spacing = 90;
    const influence = 140;
    const maxDisplace = 28;

    const buildPoints = (w: number, h: number) => {
      const pts: Point[] = [];
      const cols = Math.ceil(w / spacing) + 2;
      const rows = Math.ceil(h / spacing) + 2;
      for (let r = -1; r < rows; r++) {
        for (let c = -1; c < cols; c++) {
          const offsetX = (r % 2) * (spacing * 0.5);
          const x = c * spacing + offsetX;
          const y = r * spacing;
          pts.push({ x, y, ox: x, oy: y, vx: 0, vy: 0 });
        }
      }
      pointsRef.current = pts;
    };

    const resize = () => {
      const dpr = window.devicePixelRatio || 1;
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      buildPoints(w, h);
    };

    const draw = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      // soft ambient glow
      const g1 = ctx.createRadialGradient(w * 0.15, h * 0.2, 0, w * 0.15, h * 0.2, w * 0.55);
      g1.addColorStop(0, 'rgba(255, 90, 40, 0.18)');
      g1.addColorStop(1, 'rgba(255, 90, 40, 0)');
      ctx.fillStyle = g1;
      ctx.fillRect(0, 0, w, h);

      const g2 = ctx.createRadialGradient(w * 0.85, h * 0.7, 0, w * 0.85, h * 0.7, w * 0.5);
      g2.addColorStop(0, 'rgba(255, 150, 50, 0.14)');
      g2.addColorStop(1, 'rgba(255, 150, 50, 0)');
      ctx.fillStyle = g2;
      ctx.fillRect(0, 0, w, h);

      const pts = pointsRef.current;
      const mouse = mouseRef.current;

      for (const p of pts) {
        let tx = p.ox;
        let ty = p.oy;
        if (mouse.active && !reduceMotion) {
          const dx = p.ox - mouse.x;
          const dy = p.oy - mouse.y;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < influence && dist > 0.001) {
            const force = (1 - dist / influence) * maxDisplace;
            tx = p.ox + (dx / dist) * force;
            ty = p.oy + (dy / dist) * force;
          }
        }
        // ease toward target
        p.vx += (tx - p.x) * 0.12;
        p.vy += (ty - p.y) * 0.12;
        p.vx *= 0.78;
        p.vy *= 0.78;
        p.x += p.vx;
        p.y += p.vy;
      }

      // draw connections (spider web / mesh)
      const maxDist = spacing * 1.45;
      for (let i = 0; i < pts.length; i++) {
        const a = pts[i];
        for (let j = i + 1; j < pts.length; j++) {
          const b = pts[j];
          const dx = a.x - b.x;
          const dy = a.y - b.y;
          if (Math.abs(dx) > maxDist || Math.abs(dy) > maxDist) continue;
          const dist = Math.sqrt(dx * dx + dy * dy);
          if (dist < maxDist) {
            const alpha = (1 - dist / maxDist) * 0.22;
            // color mix red-orange based on position
            const mix = (a.x + b.x) / (2 * w);
            const r = Math.round(255 - mix * 30);
            const g = Math.round(90 + mix * 70);
            const bl = Math.round(50 + mix * 20);
            ctx.strokeStyle = `rgba(${r}, ${g}, ${bl}, ${alpha})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
        }
      }

      // draw nodes
      for (const p of pts) {
        const dxm = p.x - mouse.x;
        const dym = p.y - mouse.y;
        const dm = Math.sqrt(dxm * dxm + dym * dym);
        const near = mouse.active ? Math.max(0, 1 - dm / influence) : 0;
        const radius = 1.4 + near * 2.2;
        ctx.fillStyle = `rgba(255, ${120 + Math.floor((1 - near) * 40)}, ${70 + Math.floor((1 - near) * 20)}, ${0.28 + near * 0.45})`;
        ctx.beginPath();
        ctx.arc(p.x, p.y, radius, 0, Math.PI * 2);
        ctx.fill();
      }

      // cursor glow
      if (mouse.active && !reduceMotion) {
        const glow = ctx.createRadialGradient(mouse.x, mouse.y, 0, mouse.x, mouse.y, 120);
        glow.addColorStop(0, 'rgba(255, 120, 60, 0.18)');
        glow.addColorStop(1, 'rgba(255, 120, 60, 0)');
        ctx.fillStyle = glow;
        ctx.fillRect(mouse.x - 120, mouse.y - 120, 240, 240);
      }

      rafRef.current = requestAnimationFrame(draw);
    };

    const onMouseMove = (e: MouseEvent) => {
      mouseRef.current.x = e.clientX;
      mouseRef.current.y = e.clientY;
      mouseRef.current.active = true;
    };
    const onMouseLeave = () => {
      mouseRef.current.active = false;
      mouseRef.current.x = -9999;
      mouseRef.current.y = -9999;
    };

    resize();
    draw();
    window.addEventListener('resize', resize);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseleave', onMouseLeave);

    return () => {
      if (rafRef.current !== null) cancelAnimationFrame(rafRef.current);
      window.removeEventListener('resize', resize);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseleave', onMouseLeave);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
      style={{ background: 'linear-gradient(135deg, #1a0b08 0%, #2a120a 35%, #3a160c 65%, #1a0a06 100%)' }}
    />
  );
};

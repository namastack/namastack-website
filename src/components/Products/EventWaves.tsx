import React, {useEffect, useRef} from 'react';
import {useColorMode} from '@docusaurus/theme-common';
import styles from './styles.module.css';

const tau = Math.PI * 2;
const bell = (x: number) => Math.exp(-x * x);

function streak(color: string) {
  const sprite = document.createElement('canvas');
  sprite.width = sprite.height = 96;
  const ctx = sprite.getContext('2d')!;
  const glow = ctx.createRadialGradient(48, 48, 0, 48, 48, 48);
  glow.addColorStop(0, '#fff');
  glow.addColorStop(0.09, color);
  glow.addColorStop(0.25, color + '55');
  glow.addColorStop(1, color + '00');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 96, 96);
  return sprite;
}

export default function EventWaves() {
  const ref = useRef<HTMLCanvasElement>(null);
  const {colorMode} = useColorMode();

  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const hero = canvas.parentElement!;
    const dark = colorMode === 'dark';
    const colors = dark ? ['#ffb32f', '#23dace'] : ['#bd7100', '#008b82'];
    const sparks = colors.map(streak);
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let width = 0, height = 0, frame = 0, time = 0, last = 0;
    let visible = false;
    let pulseStart = -2, pulseX = 0;
    let targetX = 0.5, targetY = 0.5, x = 0.5, y = 0.5, strength = 0, hovering = false;

    function draw(c: CanvasRenderingContext2D) {
      c.clearRect(0, 0, width, height);
      c.globalCompositeOperation = dark ? 'lighter' : 'source-over';
      const compact = width <= 996;
      const rows = compact ? 46 : 76;
      const steps = Math.max(52, Math.ceil(width * 0.64 / 8));

      for (let side = 0; side < 2; side++) {
        c.save();
        if (side) {
          c.translate(width, 0);
          c.scale(-1, 1);
        }
        const color = colors[side];
        const spark = sparks[side];
        const phase = time * 0.48 + side * 2.4;
        const pointer = side ? 1 - x : x;
        const origin = side ? 1 - pulseX : pulseX;
        const age = time - pulseStart;
        const pulse = motion.matches || age > 1.5 ? 0 : Math.sin(age * Math.PI / 1.5);
        const fade = c.createLinearGradient(0, 0, width * 0.64, 0);
        fade.addColorStop(0.66, color);
        fade.addColorStop(1, color + '00');
        c.fillStyle = fade;
        c.strokeStyle = fade;

        // A folded ribbon. Each strand curves from its own crest to the shared horizon.
        for (let row = 0; row < rows; row++) {
          const depth = row / rows;
          const twist = depth * tau + phase * 0.6;
          const crest = 0.065 + 0.072 * Math.sin(twist);
          const amplitude = 0.415 + 0.175 * Math.cos(depth * 4.6 + phase * 0.45);
          const offset = Math.sin(twist + 2.5);
          const bright = row % 13 === 0;
          const position = (u: number) => {
            const swell = amplitude * bell((u - crest) / 0.155);
            const fold = 0.16 * offset * bell((u - 0.21) / 0.14);
            const tail = 0.065 * Math.cos(twist + u * 11) * Math.sin((u - 0.5) * 11);
            const base = 0.91 - (swell + fold + tail) * (compact ? 1.14 : 1);
            const pull = strength * bell((pointer - u) * 7) * bell((base - y) * 2.4);
            const ripple = pulse && pulse * bell((Math.abs(u - origin) - age * 0.65) * 15);
            return height * (base + (y - base) * pull * 0.65 - ripple * 0.09);
          };

          c.beginPath();
          const drift = (time * 1.4 + row * 0.618) % 3;
          for (let step = -3; step <= steps; step++) {
            const u = (step + drift) * 0.64 / steps;
            const px = u * width;
            const py = position(u);
            c.lineTo(px, py);
            if ((row + step) % 3 === 0) {
              const size = 0.7 + 0.65 * (1 + Math.sin(row * 19 + u * 30 - phase));
              c.globalAlpha = 0.48 * (1 - u);
              c.fillRect(px, py, size, size);
            }
          }
          if (bright && dark) {
            c.globalAlpha = 0.045;
            c.lineWidth = 6;
            c.stroke();
          }
          c.lineWidth = bright ? 1.15 : 0.65;
          c.globalAlpha = bright ? 0.56 : (row % 3 ? 0.1 : 0.22);
          c.stroke();

          // Bright events moving along the filaments, tangent to the curve.
          if (row % 4 === 0) {
            const u = (side * 0.31 + row * 0.382 + time * (0.075 + 0.025 * Math.sin(row))) % 0.64;
            const py = position(u);
            const size = (bright ? 52 : 22 + 10 * Math.cos(row * 35)) * (compact ? 0.65 : 1);
            c.save();
            c.translate(width * u, py);
            c.rotate(Math.atan2(position(u + 0.002) - py, width * 0.002));
            c.globalAlpha = Math.min(1, (0.64 - u) * 8);
            c.drawImage(spark, -size, -size / 2, size * 2, size);
            c.restore();
          }
        }

        // Sparse drifting dust above the ribbons.
        for (let i = 1; i < width / 5; i++) {
          const u = (i * 0.618034 + side * 0.19) % 0.5;
          const v = (1.5 + 0.5 * Math.sin(i * 78.9 + side) - (time * 0.009) % 1) % 1;
          const size = i % 19 === 0 ? 10 : 1 + i % 3 * 0.5;
          c.globalAlpha = 0.34 + 0.3 * Math.cos(i * 7 + time);
          if (size > 2) c.drawImage(spark, u * width, v * height, size, size);
          else c.fillRect(u * width, v * height, size, size);
        }
        c.restore();
      }
    }

    const animate = (now: number) => {
      if (!motion.matches) {
        frame = requestAnimationFrame(animate);
        // Cap the decorative animation at 30 fps, even on high refresh rate displays.
        if (now - last < 1000 / 30 - 1) return;
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        time += dt;
        const ease = 1 - Math.exp(-dt * 6);
        x += (targetX - x) * ease;
        y += (targetY - y) * ease;
        strength += (Number(hovering) - strength) * ease;
      } else {
        strength = 0;
      }
      draw(ctx);
    };

    const update = () => {
      cancelAnimationFrame(frame);
      if (!visible || document.hidden) return;
      frame = requestAnimationFrame((now) => {
        width = canvas.clientWidth;
        height = canvas.clientHeight;
        const scale = Math.min(window.devicePixelRatio, 1.5);
        canvas.width = width * scale;
        canvas.height = height * scale;
        ctx.setTransform(scale, 0, 0, scale, 0, 0);
        last = 0;
        animate(now);
      });
    };

    const resize = new ResizeObserver(update);
    const visibility = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    const move = (event: PointerEvent) => {
      if (motion.matches || !width || !height) return;
      const bounds = canvas.getBoundingClientRect();
      targetX = (event.clientX - bounds.left) / width;
      targetY = (event.clientY - bounds.top) / height;
      hovering = targetY >= 0 && targetY <= 1;
    };
    const pulse = (event: PointerEvent) => {
      if (motion.matches || event.button !== 0 || !width) return;
      pulseX = (event.clientX - canvas.getBoundingClientRect().left) / width;
      pulseStart = time;
    };
    const leave = () => {
      hovering = false;
    };
    resize.observe(canvas);
    visibility.observe(canvas);
    hero.addEventListener('pointerdown', pulse);
    hero.addEventListener('pointermove', move);
    hero.addEventListener('pointerleave', leave);
    document.addEventListener('visibilitychange', update);
    motion.addEventListener('change', update);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      visibility.disconnect();
      hero.removeEventListener('pointerdown', pulse);
      hero.removeEventListener('pointermove', move);
      hero.removeEventListener('pointerleave', leave);
      document.removeEventListener('visibilitychange', update);
      motion.removeEventListener('change', update);
    };
  }, [colorMode]);

  return <canvas className={styles.waves} ref={ref} aria-hidden="true" />;
}

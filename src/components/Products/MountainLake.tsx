import React, {useEffect, useRef} from 'react';
import {useColorMode} from '@docusaurus/theme-common';
import styles from './styles.module.css';

type Context = CanvasRenderingContext2D;
type Point = [number, number];
const tau = Math.PI * 2;
const sunriseSeconds = 4.5;

function gradient(c: Context, top: number, bottom: number, colors: string[]) {
  const fill = c.createLinearGradient(0, top, 0, bottom);
  colors.forEach((color, i) => fill.addColorStop(i / (colors.length - 1), color));
  return fill;
}

function glow(c: Context, x: number, y: number, radius: number, color: string) {
  const light = c.createRadialGradient(x, y, 0, x, y, radius);
  light.addColorStop(0, color);
  light.addColorStop(1, color.slice(0, 7) + '00');
  c.fillStyle = light;
  c.fillRect(x - radius, y - radius, radius * 2, radius * 2);
}

// Subdivide each ridgeline down to individual pixels, with smaller offsets at each level.
function ridge(points: Point[], roughness: number, random: () => number) {
  const heights: number[] = [];
  function segment(x: number, y: number, end: number, high: number) {
    if (end - x <= 1) {
      heights[x] = y;
      return;
    }
    const mid = Math.floor((x + end) / 2);
    const h = (y + high) / 2 + (random() - 0.5) * roughness * (end - x) ** 0.78;
    segment(x, y, mid, h);
    segment(mid, h, end, high);
  }
  for (let i = 1; i < points.length; i++) segment(...points[i - 1], ...points[i]);
  return heights;
}

function pine(c: Context, x: number, y: number, height: number, random: () => number) {
  c.beginPath();
  c.moveTo(x, y - height);
  for (const sign of [-1, 1]) {
    for (let i = 1; i <= 16; i++) {
      const t = (sign < 0 ? i : 17 - i) / 16;
      const span = sign * height * t * (0.1 + random() * 0.13);
      c.lineTo(x + span, y - height * (1 - t));
      c.lineTo(x + span * 0.4, y - height * (1.04 - t));
    }
    c.lineTo(x, y);
  }
  c.fill();
}

function buffer(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext('2d')!;
}

// Cache the disc and its light together so they can rise behind the ridges.
function sunlight(radius: number, dark: boolean) {
  const center = Math.ceil(radius * 3.9);
  const c = buffer(center * 2, center * 2);
  glow(c, center, center, center, dark ? '#ff922bac' : '#ffaf2dbc');
  glow(c, center, center, radius * 1.65, '#ffbe53aa');
  c.fillStyle = gradient(
    c,
    center - radius,
    center + radius,
    dark ? ['#fffbd9', '#ffda7e', '#ff9847'] : ['#fffefa', '#ffdf85', '#ff9e44'],
  );
  c.beginPath();
  c.arc(center, center, radius, 0, tau);
  c.fill();
  return c.canvas;
}

function landscape(width: number, height: number, dark: boolean, compact: boolean) {
  const shore = Math.floor(height * (compact ? 0.76 : 0.82));
  const c = buffer(width, shore);
  // A fixed seed keeps the peaks and trees still across repaints.
  let seed = 727;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;

  const sunX = width * (compact ? 0.38 : 0.115);
  const sunY = height * (compact ? 0.455 : 0.365);
  const radius = Math.min(width * (compact ? 0.09 : 0.056), height * (compact ? 0.165 : 0.123));
  const sky = dark
    ? ['#060b18', '#12263f', '#33637a', '#efac76']
    : ['#d6ecf5', '#f8f6ec', '#ffe9c2', '#f8b071'];
  c.fillStyle = gradient(c, 0, shore, sky);
  c.fillRect(0, 0, width, shore);
  const sun = sunlight(radius, dark);
  if (dark) {
    for (let i = 0; i < width * 0.7; i++) {
      const x = random() * width,
        y = random() * shore;
      const size = random() ** 4 * 1.6 + 0.5;
      c.globalAlpha = random() * 0.8;
      c.fillStyle = '#fff6db';
      c.fillRect(x, y, size, size);
      if (size > 2) glow(c, x, y, 7, '#ffecbc88');
    }
    c.globalAlpha = 1;
  }
  const colors = dark
    ? ['#5b5e69', '#34465e', '#243951', '#132941', '#0d2335', '#06121f']
    : ['#d3a68a', '#9b9091', '#668297', '#406277', '#24475a', '#112e40'];
  const mist = dark ? '#78abbe' : '#f5eee1';

  // Artwork coordinates are normalized so the valley stays open around the copy.
  const ranges: Point[][] = [
    [
      [0, 0.38],
      [0.11, 0.48],
      [0.2, 0.39],
      [0.28, 0.53],
      [0.34, 0.49],
      [0.5, 0.67],
      [0.65, 0.53],
      [0.79, 0.4],
      [0.88, 0.5],
      [1, 0.31],
    ],
    [
      [0, 0.48],
      [0.08, 0.41],
      [0.19, 0.54],
      [0.26, 0.46],
      [0.36, 0.63],
      [0.5, 0.69],
      [0.63, 0.65],
      [0.74, 0.51],
      [0.82, 0.57],
      [0.93, 0.36],
      [1, 0.45],
    ],
    [
      [0, 0.41],
      [0.041, 0.36],
      [0.09, 0.46],
      [0.135, 0.495],
      [0.17, 0.57],
      [0.205, 0.54],
      [0.28, 0.65],
      [0.49, 0.74],
      [0.7, 0.65],
      [0.765, 0.56],
      [0.81, 0.5],
      [0.836, 0.43],
      [0.863, 0.395],
      [0.894, 0.29],
      [0.924, 0.365],
      [0.95, 0.34],
      [1, 0.46],
    ],
    [
      [0, 0.49],
      [0.045, 0.52],
      [0.07, 0.59],
      [0.14, 0.63],
      [0.18, 0.61],
      [0.3, 0.73],
      [0.47, 0.76],
      [0.69, 0.75],
      [0.79, 0.64],
      [0.83, 0.65],
      [0.93, 0.51],
      [1, 0.48],
    ],
    [
      [0, 0.59],
      [0.08, 0.65],
      [0.145, 0.69],
      [0.21, 0.745],
      [0.34, 0.78],
      [0.55, 0.804],
      [0.76, 0.758],
      [0.88, 0.677],
      [1, 0.605],
    ],
    [
      [0, 0.66],
      [0.07, 0.704],
      [0.114, 0.753],
      [0.18, 0.781],
      [0.245, 0.798],
      [0.34, 0.819],
      [0.52, 0.829],
      [0.72, 0.819],
      [0.8, 0.78],
      [0.87, 0.765],
      [0.95, 0.706],
      [1, 0.674],
    ],
  ];

  // Crop each cached layer to its visible height, keeping the lake as a common baseline.
  const layers = [];
  const mapY = (y: number) => (compact ? shore - (0.82 - y) * height * 0.93 : y * height);
  for (const [layer, points] of ranges.entries()) {
    const heights = ridge(
      points.map(([x, y]) => [Math.round(x * width), mapY(y)]),
      layer < 3 ? 0.97 : 0.36,
      random,
    );
    const top = Math.min(...heights);
    const treeHeight = height * (compact ? 1.5 : 1) * [0, 0, 0, 0.018, 0.044, 0.115][layer];
    const start = Math.max(0, Math.floor(top - treeHeight * 1.2 - 2));
    const c = buffer(width, shore - start);
    c.translate(0, -start);
    layers.push(c);
    const color = colors[layer];
    c.beginPath();
    c.moveTo(0, shore);
    heights.forEach((y, x) => c.lineTo(x, y));
    c.lineTo(width, heights[width - 1]);
    c.lineTo(width, shore);
    c.closePath();
    c.fillStyle = gradient(c, top, shore, [color, color, mist]);
    if (layer === 5) c.fillStyle = color;
    c.fill();
    c.save();
    c.clip();
    if (layer === 2) {
      // Split each peak along a jagged spine. Snow catches the sunrise on the
      // west faces and breaks into narrower streaks towards the tree line.
      for (const [px, py] of [points[1], points[5], points[11], points[13], points[15]]) {
        const peakX = Math.round(px * width);
        const peakY = mapY(py);
        const extent = Math.round(height * (compact ? 0.14 : 0.18));
        const direction = peakX < sunX ? -1 : 1;
        const shade = gradient(c, peakY, peakY + extent * 1.6, [
          dark ? '#96b5d7' : '#d7e7ec',
          color + '00',
        ]);
        const spine = ridge(
          [
            [0, 0],
            [Math.round(extent * 0.36), extent * 0.05],
            [Math.round(extent * 0.52), -extent * 0.02],
            [extent, extent * 0.23],
          ],
          0.68,
          random,
        );
        const snow = gradient(c, peakY, peakY + extent, [
          dark ? '#ffe6b4' : '#fff9e8',
          dark ? '#e7b888' : '#ffe6c0',
          color + '00',
        ]);
        c.fillStyle = snow;
        for (let i = 0; i < extent; i++) {
          const start = peakX + spine[i] * direction;
          const length = i * 1.27 + 5;
          c.fillStyle = snow;
          c.globalAlpha = 0.55;
          c.fillRect(start, peakY + i, -direction * length, 1);
          c.fillStyle = shade;
          c.globalAlpha = 0.36;
          c.fillRect(start, peakY + i, direction * length * 0.42, 1);
        }
        for (let i = 0; i < 70; i++) {
          const d = Math.floor(random() * extent * 0.8);
          const length = (extent - d) * random();
          const x = peakX + (spine[d] - random() * d) * direction;
          c.fillStyle = i % 3 ? color : snow;
          c.globalAlpha = 0.2 + random() * 0.55;
          c.beginPath();
          c.moveTo(x, peakY + d);
          c.lineTo(x + direction * length * 0.1, peakY + d + length * 0.4);
          c.lineTo(x - direction * length * (0.15 + random() * 0.55), peakY + d + length);
          c.fill();
        }
      }
    }
    c.restore();
    if (layer >= 3 && layer < 5) {
      c.save();
      c.clip();
      c.fillStyle = color;
      c.globalAlpha = layer === 4 ? 0.5 : 0.23;
      c.fillRect(0, 0, width, shore);
      c.restore();
    }
    if (layer >= 3) {
      c.fillStyle = color;
      for (let x = 0; x < width; x += Math.max(1, treeHeight * random() * 0.08)) {
        const y = heights[Math.floor(x)];
        if (y > shore - 2) continue;
        const h = treeHeight * (0.14 + random() ** 3) * Math.min(1, (shore - y) / (treeHeight * 2));
        pine(c, x, y + 1, h, random);
      }
    }
  }

  // A small figure seated on the rocky bank gives the landscape its scale.
  if (!compact) {
    const c = layers[layers.length - 1];
    c.save();
    c.translate(width * 0.827, shore - height * 0.051);
    const unit = height / 700;
    c.scale(unit, unit);
    glow(c, 0, -17, 80, dark ? '#9ae6ff3d' : '#fff5cd68');
    c.fillStyle = colors[5];
    c.beginPath();
    c.moveTo(-44, 36);
    c.lineTo(-27, 10);
    c.lineTo(-14, -1);
    c.lineTo(16, -2);
    c.lineTo(51, 1);
    c.lineTo(51, 36);
    c.fill();
    c.beginPath();
    c.arc(0, -29, 5, 0, tau);
    c.fill();
    c.beginPath();
    c.moveTo(-2, -25);
    c.bezierCurveTo(-10, -24, -6, -13, -15, -7);
    c.quadraticCurveTo(-24, 0, -8, 0);
    c.lineTo(9, 0);
    c.quadraticCurveTo(25, 0, 15, -7);
    c.bezierCurveTo(6, -13, 10, -24, 2, -25);
    c.fill();
    c.restore();
  }

  const composite = buffer(width, shore);
  const shade = compact ? null : textShade(buffer(width, shore), width, height, dark);
  return {backdrop: c.canvas, layers, composite, shade, shore, sun, sunX, sunY, radius};
}

// The text stays fixed, so its contrast gradient must not follow the mountains.
function textShade(c: Context, width: number, height: number, dark: boolean) {
  c.save();
  c.translate(width / 2, height * 0.355);
  c.scale(width * 0.372, height * 0.48);
  const shade = c.createRadialGradient(0, 0, 0.24, 0, 0, 1);
  const base = dark ? '#090f1d' : '#f8fafc';
  shade.addColorStop(0, base);
  shade.addColorStop(0.59, base + 'e6');
  shade.addColorStop(1, base + '00');
  c.fillStyle = shade;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
  return c.canvas;
}

export default function MountainLake() {
  const ref = useRef<HTMLCanvasElement>(null);
  // Keep the sunrise at its current position when switching themes.
  const elapsed = useRef(0);
  const {colorMode} = useColorMode();
  useEffect(() => {
    const canvas = ref.current!;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dark = colorMode === 'dark';
    const hero = canvas.parentElement!;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    let image: ReturnType<typeof landscape>;
    let visible = false,
      frame = 0,
      last = 0;
    let ripple = -5,
      origin = 0;
    let targetX = 0,
      targetY = 0,
      panX = 0,
      panY = 0;
    const resetPan = () => {
      targetX = targetY = 0;
    };
    const move = (e: PointerEvent) => {
      if (motion.matches || e.pointerType === 'touch') return;
      const bounds = hero.getBoundingClientRect();
      targetX = Math.max(-1, Math.min(1, 1 - (2 * (e.clientX - bounds.left)) / bounds.width));
      targetY = Math.max(-1, Math.min(1, 1 - (2 * (e.clientY - bounds.top)) / bounds.height));
    };
    const draw = (now: number) => {
      if (!motion.matches) {
        frame = requestAnimationFrame(draw);
        const moving = Math.abs(targetX - panX) + Math.abs(targetY - panY) > 0.002;
        const interval = moving || elapsed.current < sunriseSeconds ? 16 : 40;
        if (last && now - last < interval) return;
        const dt = last ? Math.min(0.08, (now - last) / 1000) : 0;
        const ease = 1 - Math.exp(-dt * 5);
        panX += (targetX - panX) * ease;
        panY += (targetY - panY) * ease;
        elapsed.current += dt;
        last = now;
      } else {
        resetPan();
        panX = panY = 0;
        elapsed.current = Math.max(elapsed.current, sunriseSeconds);
      }
      const {backdrop, layers, composite, shade, shore, sun, sunX, sunY, radius} = image;
      const {width, height} = canvas;
      const time = elapsed.current;
      const rise = Math.sin((Math.min(1, time / sunriseSeconds) * Math.PI) / 2);
      const centerY = sunY + (1 - rise) * (radius + height * 0.12);
      const light = rise * rise;
      composite.drawImage(backdrop, 0, 0);
      const breath = (1 - Math.cos((time * tau) / 9)) / 2;
      composite.save();
      composite.drawImage(sun, sunX - sun.width / 2, centerY - sun.height / 2);
      glow(composite, sunX, centerY, radius * (1.3 + breath * 0.8), '#ffdf7138');
      composite.lineWidth = 1.25;
      for (let i = 0; i < 3; i++) {
        composite.beginPath();
        composite.arc(sunX, centerY, radius * (1.12 + i * 0.19 + breath * 0.14), 0, tau);
        composite.strokeStyle = dark ? '#ffde84' : '#d68315';
        composite.globalAlpha = light * (0.56 - i * 0.14) * (0.65 + 0.35 * breath);
        composite.stroke();
      }
      // A few birds drift in and out of the light, far above the ridge.
      composite.strokeStyle = '#172435';
      composite.lineCap = 'round';
      for (let i = 0; i < 5; i++) {
        const phase = (time / 42 + 0.42) % 1;
        const x = sunX + radius * ((phase - 0.5) * 5 + i * 0.14);
        const y = sunY + radius * (-0.4 + Math.sin(i * 9) * 0.18 + Math.cos(phase * tau) * 0.18);
        const wing = radius * (0.036 + i * 0.007);
        const tip = wing * (0.18 + 0.48 * Math.sin(time * 2.7 + i));
        composite.globalAlpha = 0.76 * Math.sin(phase * Math.PI) ** 2;
        composite.lineWidth = Math.max(0.85, wing * 0.25);
        composite.beginPath();
        composite.moveTo(x - wing, y - tip);
        composite.quadraticCurveTo(x - wing * 0.45, y - tip - 1, x, y);
        composite.quadraticCurveTo(x + wing * 0.45, y - tip - 1, x + wing, y - tip);
        composite.stroke();
      }
      composite.restore();

      // Overscan horizontally and pivot the vertical motion at the shoreline.
      // The sky stays at infinity and each nearer ridge moves a little farther.
      layers.forEach(({canvas: layer}, index) => {
        const depth = ((index + 1) / layers.length) ** 1.7;
        const margin = width * 0.024 * depth;
        const h = layer.height * (1 - panY * 0.105 * depth);
        composite.drawImage(layer, (panX - 1) * margin, shore - h, width + 2 * margin, h);
      });
      if (rise < 1) {
        composite.globalAlpha = (1 - rise) * (dark ? 0.4 : 0.24);
        composite.fillStyle = dark ? '#02091a' : '#58688e';
        composite.fillRect(0, 0, width, shore);
        composite.globalAlpha = 1;
      }
      if (shade) composite.drawImage(shade, 0, 0);
      const scene = composite.canvas;
      ctx.drawImage(scene, 0, 0);
      const lake = height - shore;
      ctx.fillStyle = dark ? '#102339' : '#7ba1ad';
      ctx.fillRect(0, shore, width, lake);
      for (let row = 0; row < lake; row += 2) {
        const v = row / lake;
        const offset =
          (1 + v * 9) * Math.sin(row * 0.61 + time * 1.4) * Math.sin(row * 0.28 - time);
        const source = Math.max(0, shore - 3 - row * 2.65 + offset);
        ctx.drawImage(scene, 0, source, width, 2, offset - 2, shore + row, width + 4, 2);
      }
      ctx.fillStyle = gradient(
        ctx,
        shore,
        height,
        dark ? ['#1b436066', '#071525aa', '#090a0f'] : ['#bde6ed66', '#c9dee0aa', '#f8fafc'],
      );
      ctx.fillRect(0, shore, width, lake);
      for (let i = 0; i < lake * 3; i++) {
        const v = (i * 0.618) % 1;
        ctx.globalAlpha = (1 - v) * (0.075 + 0.065 * Math.sin(i + time * 0.9));
        ctx.fillStyle = dark ? '#a1cfdf' : '#fff';
        ctx.fillRect(
          ((i * 0.35729) % 1) * width + Math.cos(i + time) * 10,
          shore + v * lake,
          4 + v * 50,
          1,
        );
      }
      for (let i = 0; i < 120; i++) {
        const v = (i * 0.618) % 1;
        const x = sunX + Math.sin(i * 31 + time * 0.5) * radius * (0.12 + v * 0.54);
        ctx.globalAlpha = light * (1 - v) * (0.43 + 0.4 * Math.sin(i + time * 1.4));
        ctx.fillStyle = dark ? '#ffd593' : '#fffbe0';
        ctx.fillRect(x, shore + v * lake, radius * (0.05 + 0.28 * Math.sin(i * 6.4) ** 2), 1.25);
      }
      const age = time - ripple;
      if (age < 4 && !motion.matches) {
        for (let i = 0; i < 4; i++) {
          const progress = (age - i * 0.28) / 4;
          if (progress < 0) continue;
          ctx.beginPath();
          const r = progress * Math.min(width * 0.24, lake * 2.7);
          ctx.ellipse(origin, shore + lake * 0.4, r, r * 0.13, 0, 0, tau);
          ctx.globalAlpha = (1 - progress) ** 2;
          ctx.strokeStyle = dark ? '#ffefbb' : '#386780';
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    };
    const update = () => {
      cancelAnimationFrame(frame);
      if (!visible || document.hidden) {
        resetPan();
        return;
      }
      frame = requestAnimationFrame((now) => {
        const ratio = Math.min(1.5, window.devicePixelRatio);
        const width = Math.round(canvas.clientWidth * ratio),
          height = Math.round(canvas.clientHeight * ratio);
        if (!image || width !== canvas.width || height !== canvas.height) {
          canvas.width = width;
          canvas.height = height;
          image = landscape(width, height, dark, canvas.clientWidth <= 996);
        }
        last = 0;
        draw(now);
      });
    };
    const tap = (e: PointerEvent) => {
      if (motion.matches || e.button !== 0) return;
      const bounds = canvas.getBoundingClientRect();
      origin = ((e.clientX - bounds.left) / bounds.width) * canvas.width;
      ripple = elapsed.current;
    };
    const view = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    const resize = new ResizeObserver(update);
    view.observe(canvas);
    resize.observe(canvas);
    hero.addEventListener('pointerdown', tap);
    hero.addEventListener('pointermove', move);
    hero.addEventListener('pointerleave', resetPan);
    hero.addEventListener('pointercancel', resetPan);
    motion.addEventListener('change', update);
    document.addEventListener('visibilitychange', update);
    return () => {
      cancelAnimationFrame(frame);
      resize.disconnect();
      view.disconnect();
      hero.removeEventListener('pointerdown', tap);
      hero.removeEventListener('pointermove', move);
      hero.removeEventListener('pointerleave', resetPan);
      hero.removeEventListener('pointercancel', resetPan);
      motion.removeEventListener('change', update);
      document.removeEventListener('visibilitychange', update);
    };
  }, [colorMode]);
  return <canvas className={styles.lake} ref={ref} aria-hidden="true" />;
}

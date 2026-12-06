import React, { useEffect, useState } from 'react';
import { motion, AnimatePresence, type TargetAndTransition, type Transition } from 'framer-motion';
import { Position } from '@/game/types';
import { BOMB_TIMINGS as T } from '@/game/bombTimings';
import { isReducedMotion, subscribeReducedMotion } from '@/game/motionPreferences';

interface ReactionParticlesProps {
  trigger: {
    type: 'burn' | 'extinguish' | 'dissolve' | 'bomb';
    positions: Position[];
    centers?: Position[];
    timestamp: number;
  } | null;
  cellSize?: number;
  gridOffset?: { x: number; y: number };
}

type Item =
  | { kind: 'blob'; id: string; layer: BlobLayer; x: number; y: number }
  | { kind: 'beam'; id: string; cx: number; cy: number; orient: 'h' | 'v'; length: number }
  | { kind: 'cell'; id: string; x: number; y: number; delay: number }
  | { kind: 'ripple'; id: string; x: number; y: number; delay: number; ring: number }
  | { kind: 'debris'; id: string; x: number; y: number; delay: number; angle: number; distance: number; size: number; color: string };

type BlobLayer = 'charge' | 'flash' | 'fireball' | 'shock' | 'plume' | 'smokeRing';

/** Radial epicenter layers: charge ring → flash → shockwave → fireball → smoke. */
const BLOBS: Record<BlobLayer, {
  size: number; // in cells
  tag: 'div' | 'span';
  initial: TargetAndTransition; animate: TargetAndTransition; transition: Transition; style: React.CSSProperties;
  reducedSkip?: boolean; keepMs: number;
}> = {
  charge: {
    size: 1.4, tag: 'div', keepMs: T.chargeMs + 40,
    initial: { opacity: 0.9, scale: 0.4 }, animate: { opacity: 0, scale: 1.6 },
    transition: { duration: T.chargeMs / 1000, ease: 'easeOut' },
    style: { background: 'radial-gradient(circle, rgba(255,247,194,1) 0%, rgba(255,209,102,0.85) 45%, rgba(255,107,53,0) 80%)', mixBlendMode: 'screen', filter: 'blur(0.5px)' },
  },
  flash: {
    size: 2.2, tag: 'div', keepMs: T.flashMs + 100,
    initial: { opacity: 0.95, scale: 0.3 }, animate: { opacity: 0, scale: 2.4 },
    transition: { duration: T.flashMs / 1000, ease: 'easeOut' },
    style: { background: 'radial-gradient(circle, rgba(255,255,255,1) 0%, rgba(255,224,130,0.85) 25%, rgba(255,107,53,0.55) 55%, rgba(214,40,40,0) 80%)', mixBlendMode: 'screen', filter: 'blur(1px)' },
  },
  fireball: {
    size: 2, tag: 'div', keepMs: T.fireballMs + 50,
    initial: { opacity: 0.95, scale: 0.5 }, animate: { opacity: [0.95, 0.8, 0], scale: [0.5, 1.6, 2.1] },
    transition: { duration: T.fireballMs / 1000, times: [0, 0.5, 1], ease: 'easeOut' },
    style: { background: 'radial-gradient(circle, rgba(255,209,102,0.95) 0%, rgba(255,107,53,0.85) 35%, rgba(214,40,40,0.55) 65%, rgba(60,10,10,0) 90%)', filter: 'blur(2px)', mixBlendMode: 'screen' },
  },
  shock: {
    size: 2.4, tag: 'span', keepMs: T.shockwaveMs + 250,
    initial: { opacity: 0.9, scale: 0.2 }, animate: { opacity: 0, scale: 3.2 },
    transition: { duration: T.shockwaveMs / 1000, ease: [0.16, 1, 0.3, 1] },
    style: { border: '3px solid rgba(255,180,80,0.85)', boxShadow: '0 0 32px rgba(255,107,53,0.7), inset 0 0 24px rgba(214,40,40,0.55)' },
  },
  plume: {
    size: 1.8, tag: 'div', reducedSkip: true, keepMs: T.smokePlumeDelayMs + T.smokePlumeMs,
    initial: { opacity: 0.55, scale: 0.7, x: 0, y: 0 }, animate: { opacity: 0, scale: 1.9 }, // y set per cellSize
    transition: { duration: T.smokePlumeMs / 1000, delay: T.smokePlumeDelayMs / 1000, ease: 'easeOut' },
    style: { background: 'radial-gradient(circle, rgba(70,55,55,0.7) 0%, rgba(40,30,30,0.45) 45%, rgba(20,15,15,0) 85%)', filter: 'blur(4px)' },
  },
  smokeRing: {
    size: 2.2, tag: 'span', reducedSkip: true, keepMs: T.shockwaveMs + 250,
    initial: { opacity: 0.6, scale: 0.4 }, animate: { opacity: 0, scale: 2.6 },
    transition: { duration: T.smokeRingMs / 1000, delay: T.smokeRingDelayMs / 1000, ease: 'easeOut' },
    style: { background: 'radial-gradient(circle, rgba(40,30,30,0) 35%, rgba(60,50,50,0.55) 55%, rgba(20,15,15,0) 85%)', filter: 'blur(2px)' },
  },
};

const KEEP_MS = { beam: T.shockwaveMs + 400, cell: T.shockwaveMs + 400, ripple: 420, debris: T.debrisMs + 300 };
const DEBRIS_COLORS = ['#fff3b0', '#ffb627', '#ff6b35', '#d62828', '#6c757d', '#2b2b2b'];
const beamGradient = (dir: string) =>
  `linear-gradient(${dir}, rgba(255,224,130,0) 0%, rgba(255,200,90,0.95) 35%, #fff 50%, rgba(255,200,90,0.95) 65%, rgba(255,224,130,0) 100%)`;

const ReactionParticles: React.FC<ReactionParticlesProps> = ({ trigger, cellSize = 44, gridOffset = { x: 0, y: 0 } }) => {
  const [items, setItems] = useState<Item[]>([]);
  const [reduced, setReduced] = useState<boolean>(() => isReducedMotion());
  useEffect(() => subscribeReducedMotion(setReduced), []);

  useEffect(() => {
    // Only bombs render effects; regular clears rely on shake/flash/score popup.
    if (!trigger || trigger.type !== 'bomb' || trigger.positions.length === 0) return;
    const ts = trigger.timestamp;
    const centers = trigger.centers ?? trigger.positions;
    const px = (v: number, o: number) => o + (v + 0.5) * cellSize;
    const cleared = new Set(trigger.positions.map((p) => `${p.x},${p.y}`));
    const xs = trigger.positions.map((p) => p.x), ys = trigger.positions.map((p) => p.y);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const stepS = (reduced ? 18 : 32) / 1000;

    const added: Item[] = [];
    centers.forEach((pos) => {
      const k = `${ts}-${pos.x}-${pos.y}`;
      const cx = px(pos.x, gridOffset.x), cy = px(pos.y, gridOffset.y);
      (Object.keys(BLOBS) as BlobLayer[]).forEach((layer) => {
        if (!(reduced && BLOBS[layer].reducedSkip)) added.push({ kind: 'blob', id: `${layer}-${k}`, layer, x: cx, y: cy });
      });
      // Row & column blast beams, then per-cell flashes sweeping outward.
      added.push({ kind: 'beam', id: `bbh-${k}`, cx, cy, orient: 'h', length: (maxX - minX + 1) * cellSize });
      added.push({ kind: 'beam', id: `bbv-${k}`, cx, cy, orient: 'v', length: (maxY - minY + 1) * cellSize });
      // Compact centered ripple: 2 rings, 1 in reduced motion.
      for (let i = 0; i < (reduced ? 1 : 2); i++)
        added.push({ kind: 'ripple', id: `brp-${k}-${i}`, x: cx, y: cy, delay: (i * 20) / 1000, ring: i });
      for (let xx = minX; xx <= maxX; xx++) if (cleared.has(`${xx},${pos.y}`))
        added.push({ kind: 'cell', id: `bcfh-${k}-${xx}`, x: gridOffset.x + xx * cellSize, y: gridOffset.y + pos.y * cellSize, delay: Math.abs(xx - pos.x) * stepS });
      for (let yy = minY; yy <= maxY; yy++) if (cleared.has(`${pos.x},${yy}`))
        added.push({ kind: 'cell', id: `bcfv-${k}-${yy}`, x: gridOffset.x + pos.x * cellSize, y: gridOffset.y + yy * cellSize, delay: Math.abs(yy - pos.y) * stepS });
      // Debris is the noisiest layer — skipped in reduced motion.
      if (!reduced) for (let i = 0; i < 22; i++)
        added.push({
          kind: 'debris', id: `bomb-${k}-${i}`, x: cx, y: cy, delay: Math.random() * 0.05,
          angle: (Math.PI * 2 * i) / 22 + Math.random() * 0.3, distance: 70 + Math.random() * 130,
          size: 3 + Math.random() * 5, color: DEBRIS_COLORS[i % DEBRIS_COLORS.length],
        });
    });
    setItems((prev) => [...prev, ...added]);

    // Remove each layer once its animation has finished.
    const groups = new Map<number, Set<string>>();
    added.forEach((it) => {
      const ms = it.kind === 'blob' ? BLOBS[it.layer].keepMs : KEEP_MS[it.kind];
      (groups.get(ms) ?? groups.set(ms, new Set()).get(ms)!).add(it.id);
    });
    const timers = [...groups].map(([ms, ids]) =>
      setTimeout(() => setItems((prev) => prev.filter((it) => !ids.has(it.id))), ms));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- depend on offset values, not the object identity
  }, [trigger, cellSize, gridOffset.x, gridOffset.y, reduced]);

  const centered = (x: number, y: number, size: number) =>
    ({ left: x, top: y, width: size, height: size, marginLeft: -size / 2, marginTop: -size / 2 });

  return (
    <div className="absolute inset-0 pointer-events-none overflow-hidden z-40">
      {items.map((it) => {
        if (it.kind === 'blob') {
          if (reduced && BLOBS[it.layer].reducedSkip) return null;
          const b = BLOBS[it.layer];
          const M = b.tag === 'span' ? motion.span : motion.div;
          const animate = it.layer === 'plume' ? { ...b.animate, y: -cellSize * 1.4 } : b.animate;
          return (
            <M key={it.id} className="absolute rounded-full pointer-events-none" initial={b.initial} animate={animate}
              transition={b.transition} style={{ ...centered(it.x, it.y, cellSize * b.size), ...b.style }} />
          );
        }
        if (it.kind === 'beam') {
          const isH = it.orient === 'h';
          const t = Math.max(6, cellSize * 0.45);
          return (
            <motion.div key={it.id} className="absolute pointer-events-none rounded-full"
              initial={{ opacity: 0, scaleX: isH ? 0 : 1, scaleY: isH ? 1 : 0 }}
              animate={{ opacity: [0, 1, 0.9, 0], scaleX: isH ? [0, 1, 1, 1] : 1, scaleY: isH ? 1 : [0, 1, 1, 1] }}
              transition={{ duration: (T.shockwaveMs + 150) / 1000, times: [0, 0.18, 0.55, 1], ease: 'easeOut' }}
              style={{
                left: it.cx, top: it.cy,
                width: isH ? it.length : t, height: isH ? t : it.length,
                marginLeft: -(isH ? it.length : t) / 2, marginTop: -(isH ? t : it.length) / 2,
                background: beamGradient(isH ? '90deg' : '180deg'),
                boxShadow: '0 0 16px rgba(255,180,80,0.85), 0 0 32px rgba(255,107,53,0.55)',
                mixBlendMode: 'screen', filter: 'blur(1px)', transformOrigin: 'center center',
              }} />
          );
        }
        if (it.kind === 'ripple') {
          const r = it.ring, alpha = 0.85 - r * 0.22, max = 2.2 + r * 0.35;
          return (
            <motion.span key={it.id} data-testid="bomb-ripple" className="absolute rounded-full pointer-events-none"
              initial={{ opacity: 0, scale: 0.15 }}
              animate={{ opacity: [0, alpha, 0], scale: [0.15, max * 0.6, max] }}
              transition={{ duration: 0.28, delay: it.delay, times: [0, 0.35, 1], ease: [0.16, 1, 0.3, 1] }}
              style={{
                ...centered(it.x, it.y, cellSize * (2.0 + r * 0.3)),
                border: `${Math.max(2, 4 - r)}px solid rgba(255, ${210 - r * 20}, ${120 - r * 30}, ${alpha})`,
                boxShadow: `0 0 ${28 - r * 6}px rgba(255,140,60,${0.6 - r * 0.15}), inset 0 0 ${18 - r * 4}px rgba(255,200,100,${0.45 - r * 0.12})`,
                mixBlendMode: 'screen',
              }} />
          );
        }
        if (it.kind === 'cell') return (
          <motion.div key={it.id} className="absolute pointer-events-none rounded-md"
            initial={{ opacity: 0, scale: 0.6 }}
            animate={{ opacity: [0, 0.95, 0], scale: [0.6, 1.05, 0.85] }}
            transition={{ duration: 0.42, delay: it.delay, ease: 'easeOut' }}
            style={{
              left: it.x, top: it.y, width: cellSize, height: cellSize,
              background: 'radial-gradient(circle, rgba(255,255,255,0.95) 0%, rgba(255,200,90,0.65) 40%, rgba(255,107,53,0.25) 75%, rgba(0,0,0,0) 100%)',
              boxShadow: '0 0 12px rgba(255,180,80,0.8)', mixBlendMode: 'screen',
            }} />
        );
        return null;
      })}
      <AnimatePresence>
        {items.map((p) => p.kind === 'debris' && (
          <motion.div key={p.id}
            initial={{ x: p.x, y: p.y, opacity: 1, scale: 1 }}
            animate={{
              x: p.x + Math.cos(p.angle) * p.distance,
              y: p.y + Math.sin(p.angle) * p.distance + 30, // gravity drop
              opacity: [1, 1, 0], scale: [1, 0.9, 0.4],
            }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.55 + Math.random() * 0.25, delay: p.delay, ease: 'easeOut' }}
            className="absolute rounded-full"
            style={{
              width: p.size, height: p.size, marginLeft: -p.size / 2, marginTop: -p.size / 2,
              background: p.color, boxShadow: `0 0 ${p.size * 1.5}px ${p.color}`,
            }} />
        ))}
      </AnimatePresence>
    </div>
  );
};

export default ReactionParticles;

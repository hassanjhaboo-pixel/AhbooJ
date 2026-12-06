#!/usr/bin/env node
// Decky's web hero: 1920x1080 loop for the site's home page. 36 beats at 112 bpm (about 19s).
// Blend: Lineup Reveal (one dish per beat group, real photos in circles) + Pop Pulse (slammed words on red).
// Motif: the red disc from the logo frames every dish, irises between scenes and becomes the clock.
import fs from 'node:fs';
const A = n => `../../brand/assets/deckys/${n}`;
const disc = (src, d, extra = {}) => ({ type: 'image', src: A(src), w: d, wUnit: 'U', h: d, mask: 'circle', fit: 'cover', ...extra });
const words = (text, x, y, color, size, at = 0, extra = {}) => ({ type: 'text', text, role: 'display', color, size, anchor: 'left', x, y, align: 'left', lineHeight: 0.92, split: 'word', stagger: 0.09, in: { fx: 'pop', at, dur: 0.35, ease: 'outBack' }, ...extra });
const cap = (text, x, y, color, at, extra = {}) => ({ type: 'text', text, role: 'title', color, anchor: 'left', x, y, align: 'left', in: { fx: 'mask-up', at, dur: 0.35 }, ...extra });

const story = {
  title: "Decky's web hero",
  format: { w: 1920, h: 1080, fps: 30 },
  bpm: 112,
  scenes: [
    { id: 'belly', dur: '6b', bg: 'primary', camera: { zoom: [1, 1.03] }, elements: [
      { type: 'circle', r: 0.47, fill: 'night', x: 0.71, y: 0.52, in: { fx: 'pop', at: -0.3, dur: 0.4 } },
      disc('beef-burger.jpg', 0.86, { id: 'burger', x: 0.71, y: 0.5, in: { fx: 'plop', at: -0.2, dur: 0.6 }, loop: { fx: 'boil', amp: 0.5 }, moves: [{ at: 1.2, dur: 2, rot: -6, ease: 'inOutCubic' }] }),
      words('Fill yuh\nbelly', 0.07, 0.43, 'onPrimary', 0.22, 0.05),
      cap('Beef burger  $85', 0.072, 0.72, 'onPrimary', '1.5b'),
    ]},
    { id: 'grill', dur: '6b', bg: 'bg', transition: { type: 'iris', dur: 0.5, x: 0.71, y: 0.5, ring: 'primary' }, elements: [
      disc('salmon.jpg', 0.8, { id: 'salmon', x: 0.36, y: 0.5, in: { fx: 'zoom-in', at: 0.1, dur: 0.5 }, loop: { fx: 'float', period: '4b', amp: 0.6 }, stroke: 'primary', strokeW: 0.02 }),
      disc('lamb-burger.jpg', 0.42, { x: 0.8, y: 0.3, in: { fx: 'pop', at: '2b', dur: 0.4 }, loop: { fx: 'float', period: '4b', amp: 0.6, phase: 0.5 } }),
      cap('Grilled salmon  $140', 0.64, 0.66, 'ink', '1b'),
      cap('Lamb burger  $95', 0.64, 0.76, 'ink', '2.5b'),
    ]},
    { id: 'peckish', dur: '6b', bg: 'dark', elements: [
      disc('grilled-shrimp.jpg', 0.9, { x: 0.7, y: 0.5, in: { fx: 'scale', at: -0.1, dur: 0.45, ease: 'outBack' }, moves: [{ at: 0.4, dur: 2.6, scale: 1.08, rot: 8, ease: 'inOutQuad' }] }),
      words('Feeling\npeckish', 0.07, 0.45, 'onDark', 0.22, 0.05),
      cap('Grilled shrimp  $80', 0.072, 0.74, 'onDark', '1.5b'),
    ]},
    { id: 'sweet', dur: '5b', bg: 'night', transition: { type: 'iris', dur: 0.5, x: 0.7, y: 0.5, ring: 'primary' }, elements: [
      { type: 'circle', r: 0.44, fill: 'primary', x: 0.3, y: 0.5, in: { fx: 'pop', at: 0, dur: 0.35 } },
      disc('toco-coco.jpg', 0.78, { x: 0.3, y: 0.5, in: { fx: 'drop-near', at: 0.15, dur: 0.6 }, loop: { fx: 'jelly', period: '2b', amp: 0.5 } }),
      words('Lil sumptin\nsweet', 0.56, 0.45, 'onNight', 0.2, 0.2),
      cap('Toco Coco  $45', 0.562, 0.72, 'onNight', '2b'),
    ]},
    { id: 'late', dur: '7b', bg: 'primary', elements: [
      { type: 'circle', r: 0.36, fill: 'bg', x: 0.28, y: 0.5, in: { fx: 'pop', at: -0.1, dur: 0.4 } },
      { type: 'repeat', mode: 'radial', count: 12, x: 0.28, y: 0.5, radius: 0.31, orient: true, fills: ['ink'], child: { type: 'rect', w: 0.012, wUnit: 'U', h: 0.045, fill: 'ink', in: { fx: 'pop', at: 0.15, dur: 0.2 } } },
      { type: 'rect', w: 0.022, wUnit: 'U', h: 0.17, fill: 'ink', radius: 0.01, anchor: 'bottom', x: 0.28, y: 0.5, rot: 120, moves: [{ at: 0.4, dur: 2.6, rot: 420, ease: 'inOutCubic' }] },
      { type: 'rect', w: 0.014, wUnit: 'U', h: 0.25, fill: 'primary', radius: 0.007, anchor: 'bottom', x: 0.28, y: 0.5, rot: 0, moves: [{ at: 0.4, dur: 2.6, rot: 3600, ease: 'inOutCubic' }] },
      { type: 'circle', r: 0.025, fill: 'ink', x: 0.28, y: 0.5 },
      { type: 'cycler', items: ['From', '', '', 'Open till'], every: 0.65, at: 0.2, fx: 'cut', holdLast: true, role: 'display', size: 0.17, color: 'onPrimary', anchor: 'left', x: 0.56, y: 0.3, align: 'left' },
      { type: 'cycler', items: ['4 pm', '8 pm', '11 pm', '2 am'], every: 0.65, at: 0.2, fx: 'cut', holdLast: true, role: 'display', size: 0.3, color: 'onPrimary', anchor: 'left', x: 0.56, y: 0.54, align: 'left' },
      cap('Friday and Saturday', 0.562, 0.78, 'onPrimary', 3.1),
    ]},
    { id: 'end', dur: '6b', bg: 'bg', transition: { type: 'iris', dur: 0.5, x: 0.28, y: 0.5, ring: 'primary' }, elements: [
      { type: 'logo', w: 0.34, x: 0.5, y: 0.42, in: { fx: 'pop', at: 0.15, dur: 0.45, ease: 'outBack' }, loop: { fx: 'float', period: '4b', amp: 0.5 } },
      { type: 'text', text: 'The lime spot', role: 'headline', color: 'ink', x: 0.5, y: 0.78, align: 'center', in: { fx: 'mask-up', at: '1.5b', dur: 0.35 } },
      { type: 'text', text: 'One Woodbrook Place, Port of Spain', role: 'body', color: 'ink', x: 0.5, y: 0.87, align: 'center', in: { fx: 'mask-up', at: '2b', dur: 0.35 } },
      { type: 'dots', count: 14, seed: 3, fill: ['primary'], r: 0.012, area: [0.06, 0.1, 0.94, 0.95], motion: 'drift', speed: 0.2, in: { at: 0.5, dur: 0.8 } },
    ]},
  ],
};
fs.writeFileSync(new URL('./storyboard.json', import.meta.url), JSON.stringify(story, null, 2));
console.log('wrote storyboard.json');

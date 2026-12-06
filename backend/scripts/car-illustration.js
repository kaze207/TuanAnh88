'use strict';
/**
 * Vẽ ảnh minh họa xe dạng SVG cho dữ liệu mẫu (không dùng ảnh có bản quyền).
 * Mỗi kiểu thân xe có một dáng riêng, tô theo màu ngoại thất.
 */

function shade(hex, amount) {
  const n = parseInt(hex.slice(1), 16);
  let r = (n >> 16) & 255;
  let g = (n >> 8) & 255;
  let b = n & 255;
  const mix = amount < 0 ? 0 : 255;
  const t = Math.abs(amount);
  r = Math.round(r + (mix - r) * t);
  g = Math.round(g + (mix - g) * t);
  b = Math.round(b + (mix - b) * t);
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`;
}

const SHAPES = {
  SEDAN: {
    body: 'M118,338 Q116,304 150,298 L246,290 Q300,240 362,232 L498,232 Q548,236 596,288 L664,298 Q688,304 684,338 L682,356 L120,356 Z',
    windows: ['M270,292 Q312,250 364,243 L436,243 L436,292 Z', 'M446,243 L496,243 Q534,247 570,292 L446,292 Z'],
    wheels: [228, 576], door: 'M440,296 L440,350', light: [650, 306], tail: [124, 312],
  },
  CROSSOVER: {
    body: 'M114,340 Q112,296 142,288 L226,280 Q262,226 304,218 L540,218 Q580,222 612,268 L660,284 Q688,292 686,340 L684,358 L116,358 Z',
    windows: ['M244,282 Q276,234 308,228 L420,228 L420,282 Z', 'M430,228 L536,228 Q570,232 596,282 L430,282 Z'],
    wheels: [226, 578], door: 'M424,288 L424,352', light: [652, 300], tail: [120, 308],
  },
  SUV: {
    body: 'M112,342 Q110,292 140,284 L214,278 Q240,212 282,204 L566,204 Q596,208 616,246 L662,280 Q690,290 688,342 L686,360 L114,360 Z',
    windows: ['M230,280 Q256,220 288,214 L416,214 L416,280 Z', 'M426,214 L560,214 Q586,218 604,280 L426,280 Z'],
    wheels: [226, 580], door: 'M420,286 L420,354', light: [654, 298], tail: [118, 304],
  },
  HATCHBACK: {
    body: 'M150,338 Q148,300 168,292 L200,286 Q216,236 262,228 L470,228 Q512,232 560,282 L638,292 Q664,300 662,338 L660,356 L152,356 Z',
    windows: ['M216,288 Q232,242 266,238 L410,238 L410,288 Z', 'M420,238 L468,238 Q504,242 538,288 L420,288 Z'],
    wheels: [244, 566], door: 'M414,292 L414,350', light: [630, 306], tail: [156, 304],
  },
  MPV: {
    body: 'M110,340 Q108,292 134,286 L168,282 Q188,214 226,206 L562,204 Q602,208 628,252 L662,284 Q690,292 688,340 L686,358 L112,358 Z',
    windows: ['M186,282 Q204,222 230,216 L330,216 L330,282 Z', 'M340,216 L450,216 L450,282 L340,282 Z', 'M460,216 L556,216 Q590,220 612,282 L460,282 Z'],
    wheels: [222, 582], door: 'M454,288 L454,352', light: [654, 300], tail: [116, 304],
  },
  PICKUP: {
    body: 'M108,342 L108,284 L338,284 L348,224 Q354,212 368,212 L502,212 Q524,214 544,252 L562,284 L662,292 Q692,298 690,340 L688,360 L110,360 Z',
    windows: ['M364,224 L498,224 Q514,228 532,276 L356,276 Z'],
    wheels: [220, 584], door: 'M448,280 L448,352', light: [656, 304], tail: [114, 300], bed: true,
  },
};
SHAPES.COUPE = SHAPES.SEDAN;
SHAPES.CONVERTIBLE = SHAPES.SEDAN;
SHAPES.VAN = SHAPES.MPV;

const BACKGROUNDS = [
  // 1: ban ngày trên phố
  (id) => `<defs><linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#cfe3f7"/><stop offset="1" stop-color="#f4f8fc"/></linearGradient></defs>
  <rect width="800" height="500" fill="url(#sky${id})"/>
  <g fill="#dbe5ef"><rect x="40" y="150" width="90" height="230"/><rect x="150" y="110" width="70" height="270"/><rect x="560" y="130" width="80" height="250"/><rect x="660" y="170" width="100" height="210"/></g>
  <rect y="380" width="800" height="120" fill="#c9d1da"/><rect y="440" width="800" height="6" fill="#ffffff" opacity=".7"/>`,
  // 2: hoàng hôn
  (id) => `<defs><linearGradient id="sky${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2b3a67"/><stop offset=".6" stop-color="#e0896a"/><stop offset="1" stop-color="#f6c38f"/></linearGradient></defs>
  <rect width="800" height="500" fill="url(#sky${id})"/><circle cx="620" cy="250" r="60" fill="#ffd7a1" opacity=".8"/>
  <rect y="380" width="800" height="120" fill="#3a3f52"/><rect y="440" width="800" height="5" fill="#f6c38f" opacity=".5"/>`,
  // 3: phòng chụp
  (id) => `<defs><radialGradient id="sky${id}" cx=".5" cy=".45" r=".7"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#d7dce3"/></radialGradient></defs>
  <rect width="800" height="500" fill="url(#sky${id})"/><ellipse cx="400" cy="372" rx="330" ry="26" fill="#b8bfc9" opacity=".6"/>`,
];

function wheel(cx) {
  return `<circle cx="${cx}" cy="356" r="44" fill="#1b1e23"/><circle cx="${cx}" cy="356" r="26" fill="#9aa3ad"/><circle cx="${cx}" cy="356" r="8" fill="#5d646d"/>
  <g stroke="#6f7781" stroke-width="5">${[0, 72, 144, 216, 288].map((a) => {
    const rad = (a * Math.PI) / 180;
    return `<line x1="${cx}" y1="356" x2="${(cx + 24 * Math.cos(rad)).toFixed(1)}" y2="${(356 + 24 * Math.sin(rad)).toFixed(1)}"/>`;
  }).join('')}</g>`;
}

function drawCar({ id, bodyCode, color, background = 0, label }) {
  const shape = SHAPES[bodyCode] || SHAPES.SEDAN;
  const base = color;
  const light = shade(base, 0.25);
  const dark = shade(base, -0.35);
  const gid = `b${id}`;
  const bg = BACKGROUNDS[background % BACKGROUNDS.length](id);
  const glass = background === 1 ? '#2d3550' : '#3c4a5c';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 500" width="800" height="500" role="img" aria-label="${label}">
  ${bg}
  <defs><linearGradient id="${gid}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${light}"/><stop offset=".55" stop-color="${base}"/><stop offset="1" stop-color="${dark}"/></linearGradient></defs>
  <ellipse cx="400" cy="398" rx="300" ry="14" fill="#000" opacity=".18"/>
  <path d="${shape.body}" fill="url(#${gid})" stroke="${dark}" stroke-width="2"/>
  ${shape.bed ? `<rect x="112" y="284" width="224" height="10" fill="${dark}" opacity=".6"/>` : ''}
  ${shape.windows.map((w) => `<path d="${w}" fill="${glass}" opacity=".9"/>`).join('')}
  <path d="${shape.door}" stroke="${dark}" stroke-width="2" opacity=".7"/>
  <rect x="${shape.light[0]}" y="${shape.light[1]}" width="26" height="12" rx="5" fill="#fff6d5"/>
  <rect x="${shape.tail[0]}" y="${shape.tail[1]}" width="14" height="16" rx="4" fill="#d43c33"/>
  ${shape.wheels.map(wheel).join('')}
  <text x="770" y="40" text-anchor="end" font-family="Inter, Arial, sans-serif" font-size="18" fill="${background === 1 ? '#ffffff' : '#5b6675'}" opacity=".85">Ảnh minh họa</text>
  <text x="30" y="474" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="600" fill="${background === 1 ? '#ffffff' : '#1e2a3b'}">${label}</text>
</svg>
`;
}

module.exports = { drawCar };

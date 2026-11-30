(function (root) {
  'use strict';

  const W = 384;
  const H = 500;
  const SIZE = 336;
  const GRID = 88;
  const CELL = SIZE / GRID;
  const LEFT = (W - SIZE) / 2;
  const TOP = 78;
  const HEART_Y = .619;
  const COLORS = ['#8a87ff', '#beb8ff', '#d2deff', '#ffa8d3', '#f55b94', '#fff3f4'];
  const smooth = (t) => {
    const p = Math.max(0, Math.min(1, t));
    return p * p * (3 - 2 * p);
  };
  const mix = (a, b, t) => a + (b - a) * t;

  function seedRandom(seed) {
    let state = seed;
    return () => {
      state = (Math.imul(1664525, state) + 1013904223) >>> 0;
      return state / 4294967296;
    };
  }

  const FONT = {
    A: ['01110','10001','10001','11111','10001','10001','10001'],
    B: ['11110','10001','10001','11110','10001','10001','11110'],
    D: ['11110','10001','10001','10001','10001','10001','11110'],
    H: ['10001','10001','10001','11111','10001','10001','10001'],
    I: ['11111','00100','00100','00100','00100','00100','11111'],
    P: ['11110','10001','10001','11110','10000','10000','10000'],
    R: ['11110','10001','10001','11110','10100','10010','10001'],
    T: ['11111','00100','00100','00100','00100','00100','00100'],
    Y: ['10001','10001','01010','00100','00100','00100','00100'],
    '!': ['00100','00100','00100','00100','00100','00000','00100']
  };

  function bitmap(ctx, text, center, y, unit) {
    const width = text.length * 6 - (text.endsWith('!') ? 3 : 1);
    const start = center - width * unit / 2;
    for (let i = 0; i < text.length; i++) {
      FONT[text[i]].forEach((line, row) => {
        for (let col = 0; col < 5; col++) {
          if (line[col] === '1') ctx.fillRect(start + (i * 6 + col) * unit, y + row * unit, unit * .89, unit * .88);
        }
      });
    }
  }

  function sparkle(ctx, x, y, r) {
    ctx.beginPath();
    ctx.moveTo(x, y - r * 1.3);
    ctx.lineTo(x + r * .23, y - r * .23);
    ctx.lineTo(x + r, y);
    ctx.lineTo(x + r * .23, y + r * .23);
    ctx.lineTo(x, y + r * 1.3);
    ctx.lineTo(x - r * .23, y + r * .23);
    ctx.lineTo(x - r, y);
    ctx.lineTo(x - r * .23, y - r * .23);
    ctx.closePath();
    ctx.fill();
  }

  function readImage(createCanvas, image) {
    const surface = createCanvas(GRID, GRID);
    const context = surface.getContext('2d', {willReadFrequently: true});
    context.drawImage(image, 0, 0, GRID, GRID);
    return context.getImageData(0, 0, GRID, GRID).data;
  }

  function prepare(image, isBear) {
    const dots = [];
    const swatches = [];
    const tones = new Map();
    for (let i = 0; i < GRID * GRID; i++) {
      const [r, g, b, a] = image.subarray(i * 4, i * 4 + 4);
      const x = (i % GRID + .5) / GRID;
      const y = (Math.floor(i / GRID) + .5) / GRID;
      if (a < 44) {
        dots.push(null);
        continue;
      }
      const luma = (r * .27 + g * .57 + b * .16) / 255;
      const heart = isBear && x > .227 && x < .785 && y > .384 && y < .886 && r > g * 1.65 && b > g * 1.3;
      const pad = isBear && y > .69 && (x < .315 || x > .705) && g < r * .65 && luma > .35;
      const velvet = !isBear && r > g * 1.55 && luma < .60;
      const offWhite = (isBear && y > .245 && y < .415 && x > .405 && x < .65 && luma > .52) || (!isBear && luma > .53);
      const tone = heart || velvet ? 0 : pad ? 1 : offWhite ? 2 : 3;
      const luminance = tone === 0 ? .15 + (r / 255) * .95 : Math.pow(luma, .72) * .97;
      const level = Math.max(1, Math.min(15, Math.round(luminance * 16)));
      const opacity = Math.max(1, Math.round(a / 85));
      const key = `${tone}/${level}/${opacity}`;
      if (!tones.has(key)) {
        const f = level / 15;
        const ranges = [[63, 2, 21, 255, 78, 132], [44, 18, 63, 255, 165, 224], [39, 36, 86, 252, 239, 255], [29, 21, 80, 184, 177, 255]];
        const c = ranges[tone];
        tones.set(key, `rgba(${Math.round(mix(c[0], c[3], f))},${Math.round(mix(c[1], c[4], f))},${Math.round(mix(c[2], c[5], f))},${opacity / 3})`);
      }
      const hand = isBear && !heart ? handAt(x, y) : 0;
      dots.push(heart ? null : {color: tones.get(key), level, hand, x, y});
      if (a > 153 && level > 4) swatches.push({x: LEFT + x * SIZE, y: TOP + y * SIZE, color: tones.get(key)});
    }
    return {dots, swatches};
  }

  function formatDot(ctx, x, y, k, level, variant) {
    const w = CELL * k;
    if (level >= 9 && variant < .16) {
      ctx.fillRect(x - w * .40, y - w * .115, w * .80, w * .23);
      ctx.fillRect(x - w * .097, y - w * .38, w * .194, w * .76);
    } else if (level >= 6 && variant < .57) {
      ctx.fillRect(x - w * .39, y - w * .14, w * .78, w * .28);
      ctx.fillRect(x + w * .14, y + w * .16, w * .22, w * .17);
    } else {
      const size = w * (.23 + level * .025);
      ctx.fillRect(x - size * .6, y - size * .43, size * 1.2, size * .86);
    }
  }

  function eyeBlink(dot, x, y, eyelid, dots) {
    if (eyelid < .51) return dot;
    const cx = x < .51 ? .423 : .598;
    const cy = x < .51 ? .276 : .245;
    const dx = (x - cx) / .039;
    const dy = (y - cy) / .031;
    if (dx * dx + dy * dy > 1) return dot;
    if (Math.abs(dy - (.13 - dx * dx * .38)) < .23) return {color: '#1c163d', level: 12};
    const fur = dots[Math.max(0, Math.floor((y - .04) * GRID)) * GRID + Math.floor(x * GRID)];
    return fur || dot;
  }

  function handAt(x, y) {
    const left = x < .5;
    return ((x - (left ? .203 : .819)) / .088) ** 2 + ((y - .531) / .103) ** 2 < 1
      ? (left ? -1 : 1) : 0;
  }

  function traceHeart(ctx, size) {
    ctx.beginPath();
    ctx.moveTo(.5 * size, .479 * size);
    ctx.bezierCurveTo(.403 * size, .347 * size, .229 * size, .375 * size, .219 * size, .515 * size);
    ctx.bezierCurveTo(.206 * size, .647 * size, .338 * size, .761 * size, .5 * size, .865 * size);
    ctx.bezierCurveTo(.662 * size, .761 * size, .794 * size, .647 * size, .781 * size, .515 * size);
    ctx.bezierCurveTo(.771 * size, .375 * size, .597 * size, .347 * size, .5 * size, .479 * size);
    ctx.closePath();
  }

  function buildHeart(createCanvas, variants) {
    const mask = createCanvas(GRID, GRID).getContext('2d', {willReadFrequently: true});
    traceHeart(mask, GRID);
    mask.fill();
    const coverage = mask.getImageData(0, 0, GRID, GRID).data;
    const heart = createCanvas(SIZE * 2, SIZE * 2);
    const ctx = heart.getContext('2d');
    ctx.scale(2, 2);
    traceHeart(ctx, SIZE);
    ctx.fillStyle = '#260a19';
    ctx.fill();
    ctx.save();
    ctx.clip();
    const inside = (i) => coverage[i * 4 + 3] > 155;
    const colors = ['#86314d', '#a93657', '#c74065', '#d95579', '#ed7595'];
    for (let i = 0; i < GRID * GRID; i++) {
      if (!inside(i)) continue;
      const x = (i % GRID + .5) / GRID;
      const y = (Math.floor(i / GRID) + .5) / GRID;
      const rim = !inside(i - 1) || !inside(i + 1) || !inside(i - GRID) || !inside(i + GRID);
      const light = 1 - smooth(Math.hypot((x - .365) * 2, (y - .43) * 2.6));
      const tone = rim ? 4 : Math.round(light * 2.2 + variants[i] * .9);
      ctx.fillStyle = colors[tone];
      formatDot(ctx, x * SIZE, y * SIZE, 1, rim ? 13 : 8 + tone, variants[i]);
    }
    ctx.restore();
    ctx.fillStyle = '#fff3ed';
    bitmap(ctx, 'HAPPY', SIZE / 2, SIZE * .542, 2.72);
    bitmap(ctx, 'BIRTHDAY!', SIZE / 2, SIZE * .542 + 25, 2.12);
    return heart;
  }

  function toy(ctx, sprite, variants, {isBear, t, scale, alpha, reaction, heartbeat, still}) {
    if (alpha <= .002) return;
    const breathing = still ? 0 : Math.sin(t * 2.1);
    const sway = still ? 0 : Math.sin(t * 1.92) * 1.8;
    const blinkPhase = (Math.max(0, t) + .45) % 3.13;
    const blink = isBear && !still ? Math.max(0, 1 - Math.abs(blinkPhase - 1.23) / .137) : 0;
    const firstWave = isBear && !still ? smooth((t - 1.3) / .35) * (1 - smooth((t - 2.62) / .4)) : 0;
    const waving = Math.max(firstWave, reaction);
    const pitch = isBear && !still ? (Math.sin(t * 1.85) * .039 + waving * .055) : 0;
    const float = still ? 0 : (isBear ? -breathing * 2.1 : -Math.sin(t * 2.75) * 6);
    const armAngle = (-.44 + Math.sin(t * 14) * .22) * waving;
    const armCos = Math.cos(armAngle);
    const armSin = Math.sin(armAngle);
    const cx = LEFT + SIZE * .5;
    const cy = TOP + SIZE * .54;
    const hands = [];
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);
    ctx.translate(-cx, -cy);

    for (let i = 0; i < sprite.dots.length; i++) {
      let dot = sprite.dots[i];
      if (!dot) continue;
      const {x, y} = dot;
      const head = isBear ? 1 - smooth((y - .35) / .105) : 0;
      const tx = x - .51;
      const ty = y - .378;
      const headAngle = pitch * head;
      let px = LEFT + (x - ty * headAngle) * SIZE + sway;
      let py = TOP + (y + tx * headAngle) * SIZE + float;
      if (isBear) {
        px += tx * SIZE * breathing * .008;
        py += Math.max(0, 1 - y) * breathing * 1.25;
        if (dot.hand) {
          if (dot.hand === -1) {
            const ax = (x - .229) * SIZE;
            const ay = (y - .592) * SIZE;
            px += armCos * ax - armSin * ay - ax - 10 * waving;
            py += armSin * ax + armCos * ay - ay - 42 * waving;
          }
          hands.push({x: px, y: py, dot, i});
          continue;
        }
        dot = eyeBlink(dot, x, y, blink, sprite.dots);
      }
      ctx.fillStyle = dot.color;
      formatDot(ctx, px, py, 1, dot.level, variants[i]);
    }

    if (isBear) {
      const idlePulse = still ? 0 : Math.max(0, Math.sin(t * 3.9)) ** 8 * .023;
      const heartScale = 1 + idlePulse + heartbeat;
      ctx.drawImage(sprite.heart, cx + sway - SIZE * .5 * heartScale,
        TOP + SIZE * HEART_Y + float - SIZE * HEART_Y * heartScale, SIZE * heartScale, SIZE * heartScale);

      if (waving > .22) {
        ctx.globalAlpha = alpha * smooth((waving - .22) / .35);
        const armX = LEFT + SIZE * .239 - 10 * waving + sway;
        const armY = TOP + SIZE * .555 - 12 * waving + float;
        for (let y = -7; y <= 7; y++) {
          for (let x = -5; x <= 5; x++) {
            const distance = (x / 5.3) ** 2 + (y / 7.4) ** 2;
            if (distance >= 1) continue;
            const lit = Math.round(6 + (1 - distance) * 5);
            ctx.fillStyle = distance > .68 ? '#4b417b' : '#786cae';
            formatDot(ctx, armX + (x + y * .34) * CELL, armY + y * CELL, 1, lit, variants[x + 5 + (y + 7) * 11]);
          }
        }
      }
      ctx.globalAlpha = alpha;
      ctx.fillStyle = '#10101b';
      for (const {x, y} of hands) {
        ctx.fillRect(x - CELL * .53, y - CELL * .53, CELL * 1.06, CELL * 1.06);
      }
      for (const d of hands) {
        ctx.fillStyle = d.dot.color;
        formatDot(ctx, d.x, d.y, 1, d.dot.level, variants[d.i]);
      }
    }
    ctx.restore();
  }

  function heartbeatAt(age) {
    const first = Math.max(0, 1 - Math.abs(age - .13) / .13);
    const second = Math.max(0, 1 - Math.abs(age - .36) / .14);
    return .085 * smooth(first) + .052 * smooth(second);
  }

  function heartSparks(ctx, age) {
    if (age <= 0 || age >= .72) return;
    const progress = 1 - Math.exp(-5 * age);
    ctx.globalAlpha = Math.min(1, age * 11) * (1 - age / .72);
    for (let i = 0; i < 13; i++) {
      const angle = i * Math.PI * 2 / 13;
      const x = W / 2 + Math.cos(angle) * (66 + progress * (32 + i % 3 * 9));
      const y = TOP + SIZE * HEART_Y + Math.sin(angle) * (53 + progress * (28 + i % 3 * 7));
      ctx.fillStyle = i % 3 ? '#ee7c9d' : '#fff1e6';
      sparkle(ctx, x, y, i % 2 ? 1.65 : 2.45);
    }
    ctx.globalAlpha = 1;
  }

  function create(createCanvas, giftImage, bearImage) {
    const gift = prepare(readImage(createCanvas, giftImage), false);
    const bear = prepare(readImage(createCanvas, bearImage), true);
    const random = seedRandom(294529);
    const range = (a, b) => mix(a, b, random());
    const choose = (array) => array[Math.floor(random() * array.length)];
    const variants = Array.from({length: GRID * GRID}, random);
    bear.heart = buildHeart(createCanvas, variants);
    const stars = Array.from({length: 61}, () => ({x: range(12, W - 12), y: range(22, H - 19),
      radius: range(.32, 1.37), phase: range(0, 6.28), speed: range(.65, 2.4), color: choose(COLORS)}));
    const morph = Array.from({length: 470}, () => {
      const angle = range(0, Math.PI * 2);
      const speed = range(38, 147);
      return {start: choose(gift.swatches), end: choose(bear.swatches), ax: Math.cos(angle) * speed,
        ay: Math.sin(angle) * speed - 55, delay: range(0, .22), life: range(.72, 1.4),
        radius: range(.45, 1.75), color: choose(COLORS)};
    });
    const fireworks = Array.from({length: 230}, (_, i) => {
      const part = i % 5;
      const angle = range(0, Math.PI * 2);
      const speed = range(21, 88);
      return {x: [94, 294, 54, 326, 192][part], y: [130, 135, 256, 228, 113][part],
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, delay: part * .12,
        life: range(.78, 1.46), color: choose(COLORS), radius: range(.5, 1.58)};
    });

    return function draw(ctx, t, openedAt = Infinity, tappedAt = Infinity, still = false, heartAt = Infinity) {
      const tt = t - openedAt;
      const rt = t - tappedAt;
      const ht = t - heartAt;
      const opening = tt >= 0;
      const arrival = still ? Number(opening) : smooth((tt - .88) / .64);
      const leaving = still ? Number(opening) : smooth((tt - .02) / .55);
      const reaction = !still && rt > 0 ? smooth(rt / .21) * (1 - smooth((rt - 1) / .44)) : 0;
      ctx.clearRect(0, 0, W, H);
      for (const s of stars) {
        const pulse = still ? .3 : Math.sin(t * s.speed + s.phase);
        ctx.fillStyle = s.color;
        ctx.globalAlpha = .25 + .16 * pulse;
        const y = s.y + pulse * 2;
        if (s.radius > 1.25) sparkle(ctx, s.x, y, s.radius * 1.4);
        else ctx.fillRect(s.x, y, s.radius, s.radius);
      }
      ctx.globalAlpha = 1;
      toy(ctx, gift, variants, {isBear: false, t, scale: .9 + leaving * .12, alpha: 1 - leaving, reaction: 0, heartbeat: 0, still});
      toy(ctx, bear, variants, {isBear: true, t: still ? 2 : Math.max(0, tt - .66), scale: .91 + arrival * .09,
        alpha: arrival, reaction, heartbeat: still ? 0 : heartbeatAt(ht), still});
      if (!still) heartSparks(ctx, ht);
      if (!still && tt > 0 && tt < 1.68) {
        morph.forEach((p, i) => {
          const s = (tt - p.delay) / p.life;
          if (s <= 0 || s >= 1) return;
          const curve = Math.sin(Math.PI * s);
          const x = mix(p.start.x, p.end.x, smooth(s)) + p.ax * curve;
          const y = mix(p.start.y, p.end.y, smooth(s)) + p.ay * curve;
          ctx.fillStyle = p.color;
          ctx.globalAlpha = .95 * Math.min(1, 12 * s, 4 * (1 - s));
          if (i % 15 === 0) sparkle(ctx, x, y, p.radius * 1.6);
          else ctx.fillRect(x, y, p.radius * 1.32, p.radius);
        });
      }
      if (!still && rt > 0 && rt < 2) {
        fireworks.forEach((p, i) => {
          const age = rt - p.delay;
          if (age <= 0 || age >= p.life) return;
          const k = 1 - Math.exp(-2.9 * age);
          const x = p.x + p.vx * k;
          const y = p.y + p.vy * k + 16 * age * age;
          ctx.globalAlpha = Math.min(1, (1 - age / p.life) * 2.8);
          ctx.fillStyle = p.color;
          if (i % 11 === 0) sparkle(ctx, x, y, p.radius * 1.9);
          else ctx.fillRect(x, y, p.radius * 1.3, p.radius);
        });
      }
      ctx.globalAlpha = 1;
    };
  }

  const api = {W, H, create, smooth};
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.CardScene = api;
})(globalThis);

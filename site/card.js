'use strict';

const card = document.querySelector('.card');
const stage = document.querySelector('.stage');
const canvas = stage.querySelector('canvas');
const context = canvas.getContext('2d');
const action = document.querySelector('.action');
const label = action.querySelector('.label');
const replay = document.querySelector('.replay');
const audioButton = document.querySelector('.audio');
const fallback = document.querySelector('.fallback');
const heart = stage.querySelector('.heart');
const statusText = stage.querySelector('.greeting');
const heartbeatText = stage.querySelector('.heartbeat');
const wish = document.querySelector('.wish');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const AudioEngine = window.AudioContext || window.webkitAudioContext;
const {W, H, create} = CardScene;

let draw;
let openedAt = Infinity;
let tappedAt = Infinity;
let heartAt = Infinity;
let timeOrigin = performance.now();
let lastPaint = 0;
let frameId = 0;
let revealTimer = 0;
let audio;
let audioBus;
let soundEnabled = false;

function time() {
  return (performance.now() - timeOrigin) / 1000;
}

function paint() {
  if (draw) draw(context, time(), openedAt, tappedAt, reducedMotion.matches, heartAt);
}

function fit() {
  const bounds = canvas.getBoundingClientRect();
  const density = Math.min(devicePixelRatio || 1, 2.25);
  canvas.width = Math.max(W, Math.round(bounds.width * density));
  canvas.height = Math.max(H, Math.round(bounds.height * density));
  context.setTransform(canvas.width / W, 0, 0, canvas.height / H, 0, 0);
  paint();
}

function frame(now) {
  if (now - lastPaint >= 31) {
    paint();
    lastPaint = now;
  }
  frameId = requestAnimationFrame(frame);
}

function refreshLoop() {
  cancelAnimationFrame(frameId);
  if (!document.hidden) {
    paint();
    if (!reducedMotion.matches) frameId = requestAnimationFrame(frame);
  }
}

function setStep(step) {
  card.dataset.step = step;
}

function chime(notes, spacing = .115) {
  if (!soundEnabled || !audio) return;
  const start = audio.currentTime + .02;
  notes.forEach((note, index) => {
    const oscillator = audio.createOscillator();
    const volume = audio.createGain();
    const startAt = start + index * spacing;
    oscillator.frequency.value = 440 * 2 ** ((note - 69) / 12);
    volume.gain.setValueAtTime(.0001, startAt);
    volume.gain.exponentialRampToValueAtTime(.12, startAt + .025);
    volume.gain.exponentialRampToValueAtTime(.0001, startAt + .78);
    oscillator.connect(volume).connect(audioBus);
    oscillator.start(startAt);
    oscillator.stop(startAt + .82);
  });
}

function openGift() {
  openedAt = time();
  setStep('opening');
  action.disabled = true;
  chime([72, 76, 79, 84, 88, 91]);
  paint();
  revealTimer = setTimeout(() => {
    setStep('bear');
    statusText.innerHTML = '<span lang="en">Happy Birthday!</span>';
    label.textContent = 'Загадай желание';
    action.disabled = false;
    replay.hidden = false;
    heart.hidden = false;
  }, reducedMotion.matches ? 0 : 1280);
}

function makeWish() {
  tappedAt = time();
  setStep('wished');
  wish.textContent = 'Пусть сбудется ✨';
  label.textContent = 'Ещё звёзд';
  chime([79, 84, 86, 88, 91, 96], .12);
  paint();
}

function interact() {
  const step = card.dataset.step;
  if (step === 'ready') openGift();
  else if (step === 'bear' || step === 'wished') makeWish();
}

action.addEventListener('click', interact);
stage.addEventListener('click', () => {
  if (card.dataset.step === 'ready') openGift();
});
heart.addEventListener('click', () => {
  heartAt = time();
  heartbeatText.textContent = 'Тук-тук!';
  chime([67, 72], .23);
  paint();
});
replay.addEventListener('click', () => {
  clearTimeout(revealTimer);
  openedAt = tappedAt = heartAt = Infinity;
  timeOrigin = performance.now();
  statusText.textContent = '';
  heartbeatText.textContent = '';
  heart.hidden = true;
  wish.textContent = '';
  label.textContent = 'Открыть подарок';
  replay.hidden = true;
  setStep('ready');
  paint();
  action.focus();
});

if (AudioEngine) {
  audioButton.hidden = false;
  audioButton.addEventListener('click', async () => {
    audio ??= new AudioEngine();
    if (!audioBus) {
      audioBus = audio.createGain();
      audioBus.connect(audio.destination);
    }
    soundEnabled = !soundEnabled;
    audioBus.gain.value = Number(soundEnabled);
    audioButton.setAttribute('aria-pressed', String(soundEnabled));
    if (soundEnabled) {
      try { await audio.resume(); } catch { return; }
      chime([84, 88, 91]);
    }
  });
}

function loadImage(path) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = reject;
    image.src = path;
  });
}

Promise.all([loadImage('gift.webp'), loadImage('bear.webp')]).then(([gift, bear]) => {
  const createCanvas = (w, h) => Object.assign(document.createElement('canvas'), {width: w, height: h});
  draw = create(createCanvas, gift, bear);
  if (window.ResizeObserver) new ResizeObserver(fit).observe(stage);
  else window.addEventListener('resize', fit);
  reducedMotion.addEventListener('change', refreshLoop);
  document.addEventListener('visibilitychange', refreshLoop);
  fit();
  refreshLoop();
  setStep('ready');
  action.disabled = false;
}).catch(() => {
  action.hidden = true;
  fallback.hidden = false;
});

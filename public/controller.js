const socket = io();

const PLAYER_COLORS = [
  '#f0508a', '#6d4ae6', '#66e1a7', '#f4a867', '#7ec7cf',
  '#c228e6', '#cde888', '#85b1d8', '#f46e78', '#e6cd76',
];

const POWER_MAX_USES = {
  rayo_docil: 3,
  salto_hueco: 1,
  mina: 1,
  espinas: 1,
  eye_bomb: 5,
  cubo_slime: 5,
  planta_carnivora: 5,
};

const DASH_ICON = `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="10 12 24 24 10 36"/><polyline points="24 12 38 24 24 36"/></svg>`;

const POWER_ICONS = {
  rayo_docil: `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M27 5L11 26h12l-3 17 17-22H25l2-16z" fill="currentColor" fill-opacity="0.22"/></svg>`,
  salto_hueco: `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><ellipse cx="24" cy="36" rx="16" ry="6" fill="currentColor" fill-opacity="0.2"/><path d="M12 28C15 11 33 11 36 28"/><polyline points="30 23 36 28 40 21"/></svg>`,
  mina: `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="24" cy="24" r="10" fill="currentColor" fill-opacity="0.24"/><circle cx="24" cy="24" r="3.5" fill="currentColor"/><path d="M24 6v6M24 36v6M6 24h6M36 24h6M11 11l4.5 4.5M32.5 32.5L37 37M37 11l-4.5 4.5M15.5 32.5L11 37"/></svg>`,
  espinas: `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M7 38L14 14l7 15 6-19 6 19 8-12 0 21z" fill="currentColor" fill-opacity="0.22"/></svg>`,
  eye_bomb: `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><circle cx="22" cy="27" r="13" fill="currentColor" fill-opacity="0.2"/><path d="M13 27c2.5-4.5 6-6.5 9-6.5s6.5 2 9 6.5c-2.5 4.5-6 6.5-9 6.5s-6.5-2-9-6.5z"/><circle cx="22" cy="27" r="3" fill="currentColor"/><path d="M31 16l4-5M36 9c2.5 1 4 3 3.5 5.5"/></svg>`,
  cubo_slime: `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><rect x="9" y="10" width="30" height="28" rx="8" fill="currentColor" fill-opacity="0.22"/><circle cx="19" cy="23" r="2.6" fill="currentColor"/><circle cx="29" cy="23" r="2.6" fill="currentColor"/><path d="M19 31c2.5 2 7.5 2 10 0"/></svg>`,
  planta_carnivora: `<svg viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" stroke-linejoin="round"><path d="M10 21c0-9 7-14 14-14s14 5 14 14c0 6-6 10-14 10S10 27 10 21z" fill="currentColor" fill-opacity="0.2"/><path d="M12 20l6 4 6-5 6 5 6-4"/><path d="M24 31v11M18 39c3-3 9-3 12 0"/></svg>`,
};

let myId = null;
let myColor = PLAYER_COLORS[0];
let activeChallenge = null;
let challengeInterval = null;
let cageAnimInterval = null;
let challengeTimeouts = [];

const joyState = { useJoy: true, joyX: 0, joyZ: 0, jump: false, crouch: false, dash: false };

// DOM
const toastEl = document.getElementById('toast');
const screenJoin = document.getElementById('ctrl-join');
const screenLobby = document.getElementById('ctrl-lobby');
const screenGamepad = document.getElementById('ctrl-gamepad');

const inputNick = document.getElementById('ctrl-nickname');
const inputCode = document.getElementById('ctrl-code');
const roomCodeEl = document.getElementById('ctrl-room-code');
const colorPickerEl = document.getElementById('ctrl-color-picker');
const lobbyMsgEl = document.getElementById('ctrl-lobby-msg');

const gpColorDot = document.getElementById('gp-color-dot');
const gpName = document.getElementById('gp-name');
const gpHpFill = document.getElementById('gp-hp-fill');
const gpStatusPills = document.getElementById('gp-status-pills');
const gpDeadOverlay = document.getElementById('gp-dead-overlay');
const gpInteractBtn = document.getElementById('gp-interact');

const gpSlotDash = document.getElementById('gp-slot-dash');
const gpDashFill = document.getElementById('gp-dash-fill');
const gpDashIcon = document.getElementById('gp-dash-icon');
if (gpDashIcon) gpDashIcon.innerHTML = DASH_ICON;
const gpSlotBasic = document.getElementById('gp-slot-basic');
const gpBasicFill = document.getElementById('gp-basic-fill');
const gpBasicIcon = document.getElementById('gp-basic-icon');
const gpSlotChallenge = document.getElementById('gp-slot-challenge');
const gpChallengeFill = document.getElementById('gp-challenge-fill');
const gpChallengeIcon = document.getElementById('gp-challenge-icon');

const challengeModal = document.getElementById('ctrl-challenge-modal');
const challengeTitle = document.getElementById('ctrl-challenge-title');
const challengeFill = document.getElementById('ctrl-challenge-fill');
const challengeBody = document.getElementById('ctrl-challenge-body');

let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 3000);
}

function setCtrlScreen(which) {
  screenJoin.classList.toggle('hidden', which !== 'join');
  screenLobby.classList.toggle('hidden', which !== 'lobby');
  screenGamepad.classList.toggle('hidden', which !== 'gamepad');
}

// ============================================================================
// Mobile Anti-Zoom Lock (blocks double-tap zoom & pinch-zoom on iOS / Android)
// ============================================================================
['gesturestart', 'gesturechange', 'gestureend'].forEach((evt) => {
  document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
});

document.addEventListener('dblclick', (e) => {
  const tag = e.target?.tagName;
  if (tag !== 'INPUT' && tag !== 'TEXTAREA') e.preventDefault();
}, { passive: false });

document.addEventListener('touchmove', (e) => {
  if (e.touches && e.touches.length > 1) e.preventDefault();
}, { passive: false });

let lastTouchEndMs = 0;
document.addEventListener('touchend', (e) => {
  const tag = e.target?.tagName;
  if (tag === 'INPUT' || tag === 'TEXTAREA') return;
  if (e.target?.closest?.('#ctrl-challenge-modal')) return;
  const now = Date.now();
  const inGamepad = Boolean(e.target?.closest?.('#ctrl-gamepad'));
  if (inGamepad && now - lastTouchEndMs <= 350) {
    e.preventDefault();
  }
  lastTouchEndMs = now;
}, { passive: false });

// Pre-fill room code if opened via ?code=XXXXX
const urlCode = new URLSearchParams(window.location.search).get('code');
if (urlCode) inputCode.value = urlCode.toUpperCase();

// 10 color swatches
PLAYER_COLORS.forEach((hex) => {
  const b = document.createElement('button');
  b.className = 'color-swatch';
  b.style.background = hex;
  b.addEventListener('click', () => socket.emit('select_color', { color: hex }));
  colorPickerEl.appendChild(b);
});

function joinLocalRoom() {
  const nickname = inputNick.value.trim() || 'Dummy';
  const code = inputCode.value.trim().toUpperCase();
  if (!code) return showToast('Escribe el código de la pantalla.');
  socket.emit('join_local_controller', { nickname, code });
}

document.getElementById('btn-ctrl-join').addEventListener('click', joinLocalRoom);
[inputNick, inputCode].forEach((inp) => {
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      joinLocalRoom();
    }
  });
});

socket.on('connect_error', () => showToast('Conectando con la sala...'));

document.getElementById('btn-ctrl-leave').addEventListener('click', () => {
  socket.emit('leave_room');
});

// ============================================================================
// Touch / Pointer Virtual Joystick (360° aim + move)
// ============================================================================
const joyZone = document.getElementById('joy-zone');
const joyKnob = document.getElementById('joy-knob');
let joyPointerId = null;

function sendJoy() {
  if (activeChallenge) return;
  socket.emit('player_input', joyState);
}

function updateJoyFromPoint(clientX, clientY) {
  const rect = joyZone.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const maxR = rect.width * 0.42;
  let dx = clientX - cx;
  let dy = clientY - cy;
  const dist = Math.hypot(dx, dy);
  if (dist > maxR) {
    dx = (dx / dist) * maxR;
    dy = (dy / dist) * maxR;
  }
  joyKnob.style.transform = `translate(${dx}px, ${dy}px)`;
  joyState.joyX = dx / maxR;
  joyState.joyZ = dy / maxR; // down on phone = +Z (toward camera), up = -Z (away)
  sendJoy();
}

function resetJoy() {
  joyPointerId = null;
  joyKnob.style.transform = 'translate(0, 0)';
  joyState.joyX = 0;
  joyState.joyZ = 0;
  joyState.jump = false;
  joyState.crouch = false;
  joyState.dash = false;
  document.getElementById('gp-jump')?.classList.remove('pressed');
  document.getElementById('gp-crouch')?.classList.remove('pressed');
  gpSlotDash?.classList.remove('dashing');
  socket.emit('player_input', joyState);
}

window.addEventListener('blur', resetJoy);

joyZone.addEventListener('pointerdown', (e) => {
  joyZone.setPointerCapture(e.pointerId);
  joyPointerId = e.pointerId;
  updateJoyFromPoint(e.clientX, e.clientY);
});

joyZone.addEventListener('pointermove', (e) => {
  if (e.pointerId !== joyPointerId) return;
  updateJoyFromPoint(e.clientX, e.clientY);
});

joyZone.addEventListener('pointerup', (e) => {
  if (e.pointerId === joyPointerId) resetJoy();
});
joyZone.addEventListener('pointercancel', resetJoy);

// Periodic input keepalive while holding buttons/joystick
setInterval(() => {
  if (!screenGamepad.classList.contains('hidden') && !activeChallenge) {
    sendJoy();
  }
}, 90);

// Action buttons
document.getElementById('gp-punch-l').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  socket.emit('player_melee', { side: 'left' });
});
document.getElementById('gp-punch-r').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  socket.emit('player_melee', { side: 'right' });
});

const btnJump = document.getElementById('gp-jump');
btnJump.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  joyState.jump = true;
  btnJump.classList.add('pressed');
  sendJoy();
});
const releaseJump = () => {
  joyState.jump = false;
  btnJump.classList.remove('pressed');
  sendJoy();
};
btnJump.addEventListener('pointerup', releaseJump);
btnJump.addEventListener('pointercancel', releaseJump);

const btnCrouch = document.getElementById('gp-crouch');
btnCrouch.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  joyState.crouch = true;
  btnCrouch.classList.add('pressed');
  sendJoy();
});
const releaseCrouch = () => {
  joyState.crouch = false;
  btnCrouch.classList.remove('pressed');
  sendJoy();
};
btnCrouch.addEventListener('pointerup', releaseCrouch);
btnCrouch.addEventListener('pointercancel', releaseCrouch);

if (gpSlotDash) {
  gpSlotDash.addEventListener('pointerdown', (e) => {
    e.preventDefault();
    joyState.dash = true;
    gpSlotDash.classList.add('dashing');
    sendJoy();
  });
  const releaseDash = () => {
    joyState.dash = false;
    gpSlotDash.classList.remove('dashing');
    sendJoy();
  };
  gpSlotDash.addEventListener('pointerup', releaseDash);
  gpSlotDash.addEventListener('pointercancel', releaseDash);
  gpSlotDash.addEventListener('pointerleave', releaseDash);
}

gpInteractBtn.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  socket.emit('player_interact');
});
gpSlotBasic.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  socket.emit('player_use_basic');
});
gpSlotChallenge.addEventListener('pointerdown', (e) => {
  e.preventDefault();
  socket.emit('player_use_challenge');
});

// ============================================================================
// Touch-Friendly Mini-Challenges on Phone (never interrupts main TV!)
// ============================================================================
function evaluateWordleGuess(guess, target) {
  const res = Array(5).fill('absent');
  const pool = target.split('');
  for (let i = 0; i < 5; i++) {
    if (guess[i] === pool[i]) { res[i] = 'correct'; pool[i] = null; }
  }
  for (let i = 0; i < 5; i++) {
    if (res[i] === 'correct') continue;
    const idx = pool.indexOf(guess[i]);
    if (idx !== -1) { res[i] = 'present'; pool[idx] = null; }
  }
  return res;
}

function scheduleChallengeTimeout(fn, ms) {
  const id = setTimeout(fn, ms);
  challengeTimeouts.push(id);
  return id;
}

function closeChallenge(submitSuccess = null) {
  clearInterval(challengeInterval);
  challengeInterval = null;
  clearInterval(cageAnimInterval);
  cageAnimInterval = null;
  challengeTimeouts.forEach((id) => clearTimeout(id));
  challengeTimeouts = [];
  challengeModal.classList.add('hidden');
  challengeBody.innerHTML = '';
  if (activeChallenge && submitSuccess !== null) {
    socket.emit('challenge_submit', { success: submitSuccess });
    showToast(submitSuccess ? '¡Poder de desafío obtenido!' : 'Desafío fallido.');
  }
  activeChallenge = null;
  resetJoy();
}

function openChallenge(duration, ch) {
  activeChallenge = ch;
  resetJoy();
  challengeModal.classList.remove('hidden');
  challengeBody.innerHTML = '';
  challengeFill.style.width = '100%';
  clearInterval(challengeInterval);
  clearInterval(cageAnimInterval);
  cageAnimInterval = null;
  challengeTimeouts.forEach((id) => clearTimeout(id));
  challengeTimeouts = [];

  const startCountdown = (sec) => {
    const startMs = Date.now();
    const totalMs = sec * 1000;
    challengeFill.style.width = '100%';
    clearInterval(challengeInterval);
    challengeInterval = setInterval(() => {
      if (!activeChallenge) return;
      const rem = Math.max(0, totalMs - (Date.now() - startMs));
      challengeFill.style.width = `${(rem / totalMs) * 100}%`;
      if (rem <= 0) closeChallenge(false);
    }, 60);
  };

  if (ch.type === 'jaula') {
    challengeTitle.textContent = 'DESAFIO';
    const targetGoal = ch.holes || 8;
    let hits = 0;
    const info = document.createElement('p');
    info.className = 'small-note';
    info.style.textAlign = 'center';
    const upd = () => { info.textContent = `Toca los blancos: ${hits} / ${targetGoal}`; };
    upd();
    const arena = document.createElement('div');
    arena.className = 'cage-arena';

    const activeTargets = [];
    const spawnMovingTarget = () => {
      if (!activeChallenge) return;
      const el = document.createElement('div');
      el.className = 'cage-target';
      const item = {
        el,
        x: 12 + Math.random() * 76,
        y: 16 + Math.random() * 68,
        vx: (Math.random() < 0.5 ? -1 : 1) * (16 + Math.random() * 18),
        vy: (Math.random() < 0.5 ? -1 : 1) * (14 + Math.random() * 18),
        ttl: 1.35 + Math.random() * 0.85,
      };
      el.style.left = `${item.x}%`;
      el.style.top = `${item.y}%`;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        e.stopPropagation();
        if (!activeChallenge || el.classList.contains('hit')) return;
        el.classList.add('hit');
        hits += 1;
        upd();
        const idx = activeTargets.indexOf(item);
        if (idx !== -1) activeTargets.splice(idx, 1);
        el.remove();
        if (hits >= targetGoal) {
          closeChallenge(true);
        } else if (activeTargets.length < Math.min(3, targetGoal - hits)) {
          spawnMovingTarget();
        }
      });
      arena.appendChild(el);
      activeTargets.push(item);
    };

    const desiredCount = Math.min(3, targetGoal);
    for (let i = 0; i < desiredCount; i++) spawnMovingTarget();

    let lastTick = performance.now();
    cageAnimInterval = setInterval(() => {
      if (!activeChallenge) return;
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastTick) / 1000);
      lastTick = now;
      for (let i = activeTargets.length - 1; i >= 0; i--) {
        const it = activeTargets[i];
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        if (it.x < 10) { it.x = 10; it.vx = Math.abs(it.vx); }
        if (it.x > 90) { it.x = 90; it.vx = -Math.abs(it.vx); }
        if (it.y < 14) { it.y = 14; it.vy = Math.abs(it.vy); }
        if (it.y > 86) { it.y = 86; it.vy = -Math.abs(it.vy); }
        it.el.style.left = `${it.x}%`;
        it.el.style.top = `${it.y}%`;
        it.ttl -= dt;
        it.el.style.opacity = it.ttl < 0.28 ? String(Math.max(0.2, it.ttl / 0.28)) : '1';
        if (it.ttl <= 0) {
          it.el.remove();
          activeTargets.splice(i, 1);
          if (hits < targetGoal) spawnMovingTarget();
        }
      }
      while (activeTargets.length < Math.min(3, targetGoal - hits)) {
        spawnMovingTarget();
      }
    }, 35);

    challengeBody.append(info, arena);
    scheduleChallengeTimeout(() => startCountdown(duration || 10), 400);
  } else if (ch.type === 'patron') {
    challengeTitle.textContent = 'DESAFIO PATRON';
    const gridSize = ch.gridSize || 7;
    const targetSet = new Set(ch.cells || []);
    const foundSet = new Set();
    let showing = true;

    const status = document.createElement('p');
    status.className = 'small-note';
    status.style.textAlign = 'center';
    status.textContent = 'Memoriza el patrón...';

    const grid = document.createElement('div');
    grid.className = 'pattern-grid';
    const cells = [];

    for (let i = 0; i < gridSize * gridSize; i++) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pattern-cell';
      if (targetSet.has(i)) btn.classList.add('lit');
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (showing || !activeChallenge || foundSet.has(i)) return;
        if (targetSet.has(i)) {
          foundSet.add(i);
          btn.classList.add('found');
          status.textContent = `Recrea el patrón (${foundSet.size}/${targetSet.size})`;
          if (foundSet.size >= targetSet.size) closeChallenge(true);
        } else {
          btn.classList.add('wrong');
          scheduleChallengeTimeout(() => closeChallenge(false), 200);
        }
      });
      cells.push(btn);
      grid.appendChild(btn);
    }
    challengeBody.append(status, grid);
    scheduleChallengeTimeout(() => {
      if (!activeChallenge) return;
      cells.forEach((c) => c.classList.remove('lit'));
      showing = false;
      status.textContent = `¡Recrea el patrón! (0/${targetSet.size}) · 10 s`;
      startCountdown(duration || 10);
    }, (ch.previewSec || 3.0) * 1000);
  } else if (ch.type === 'wordle') {
    challengeTitle.textContent = 'WORDLE';
    const clueIdx = Number.isInteger(ch.clueIdx) ? ch.clueIdx : 0;
    const clueLetter = ch.clueLetter || ch.word[clueIdx];
    const clue = document.createElement('p');
    clue.className = 'wordle-clue';
    clue.textContent = `Pista: "${clueLetter}" en posición ${clueIdx + 1} · 5 intentos (30 s)`;

    const rowsEl = document.createElement('div');
    rowsEl.className = 'wordle-rows';
    const rowCells = [];
    for (let r = 0; r < 5; r++) {
      const row = document.createElement('div');
      row.className = 'wordle-row';
      const cols = [];
      for (let c = 0; c < 5; c++) {
        const cell = document.createElement('span');
        cell.className = 'wordle-cell';
        row.appendChild(cell);
        cols.push(cell);
      }
      rowsEl.appendChild(row);
      rowCells.push(cols);
    }

    let curRow = 0;
    const form = document.createElement('form');
    form.className = 'inline-row wordle-form';
    const inp = document.createElement('input');
    inp.type = 'text';
    inp.maxLength = 5;
    inp.placeholder = '5 LETRAS';
    inp.autocomplete = 'off';
    const btn = document.createElement('button');
    btn.type = 'submit';
    btn.className = 'pill-btn small primary';
    btn.textContent = 'OK';
    form.append(inp, btn);

    inp.addEventListener('input', () => {
      const clean = inp.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
      inp.value = clean;
      if (curRow < 5) {
        for (let c = 0; c < 5; c++) {
          rowCells[curRow][c].textContent = clean[c] || '';
          rowCells[curRow][c].classList.toggle('filled', Boolean(clean[c]));
        }
      }
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const guess = inp.value.trim().toUpperCase().replace(/[^A-Z]/g, '');
      if (guess.length !== 5 || curRow >= 5) return;
      const evals = evaluateWordleGuess(guess, ch.word);
      for (let c = 0; c < 5; c++) {
        const cell = rowCells[curRow][c];
        cell.textContent = guess[c];
        cell.classList.remove('filled');
        cell.classList.add(evals[c]);
      }
      curRow += 1;
      inp.value = '';
      if (guess === ch.word) scheduleChallengeTimeout(() => closeChallenge(true), 200);
      else if (curRow >= 5) scheduleChallengeTimeout(() => closeChallenge(false), 360);
    });
    challengeBody.append(clue, rowsEl, form);
    startCountdown(duration || 30);
    scheduleChallengeTimeout(() => inp.focus(), 40);
  } else if (ch.type === 'ritmo') {
    challengeTitle.textContent = 'SECUENCIA';
    const seqLen = ch.sequence.length;
    const status = document.createElement('p');
    status.className = 'small-note';
    status.style.textAlign = 'center';
    const grid = document.createElement('div');
    grid.className = 'rhythm-grid';
    const buttons = [];
    let playerIdx = 0;
    let showing = true;

    const playSeq = () => {
      showing = true;
      playerIdx = 0;
      status.textContent = `Observa (0/${seqLen})...`;
      let step = 0;
      const tick = () => {
        if (!activeChallenge) return;
        buttons.forEach((b) => b.classList.remove('lit'));
        if (step >= seqLen) {
          showing = false;
          status.textContent = `¡Repite los ${seqLen}! (0/${seqLen}) · 10 s`;
          startCountdown(duration || 10);
          return;
        }
        const idx = ch.sequence[step];
        buttons[idx].classList.add('lit');
        status.textContent = `Observa (${step + 1}/${seqLen})...`;
        scheduleChallengeTimeout(() => {
          if (!activeChallenge) return;
          buttons[idx].classList.remove('lit');
          step += 1;
          scheduleChallengeTimeout(tick, 140);
        }, 360);
      };
      scheduleChallengeTimeout(tick, 320);
    };

    for (let i = 0; i < 9; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rhythm-btn';
      b.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        if (showing || !activeChallenge) return;
        if (i !== ch.sequence[playerIdx]) {
          b.classList.add('wrong');
          scheduleChallengeTimeout(() => closeChallenge(false), 180);
          return;
        }
        b.classList.add('lit');
        scheduleChallengeTimeout(() => b.classList.remove('lit'), 160);
        playerIdx += 1;
        status.textContent = `¡Repite! (${playerIdx}/${seqLen})`;
        if (playerIdx >= seqLen) closeChallenge(true);
      });
      buttons.push(b);
      grid.appendChild(b);
    }
    challengeBody.append(status, grid);
    playSeq();
  }
}

// ============================================================================
// Socket.IO Events
// ============================================================================

socket.on('error_msg', (msg) => showToast(msg));

socket.on('joined_room', ({ playerId, room }) => {
  myId = playerId;
  roomCodeEl.textContent = room.code;
  updateFromRoom(room);
  setCtrlScreen('lobby');
});

function updateFromRoom(room) {
  const me = room.players.find((p) => p.id === myId);
  const takenColors = new Set(room.players.filter((p) => p.id !== myId).map((p) => p.color));
  Array.from(colorPickerEl.children).forEach((sw, idx) => {
    const hex = PLAYER_COLORS[idx];
    const isMine = Boolean(me && me.color === hex);
    const isTaken = takenColors.has(hex);
    sw.classList.toggle('selected', isMine);
    sw.classList.toggle('taken', isTaken);
    sw.disabled = isTaken;
  });
  if (me) {
    myColor = me.color;
    gpColorDot.style.background = me.color;
    gpName.textContent = me.nickname;
  }
  lobbyMsgEl.textContent = `Conectados: ${room.players.length}/10 · Esperando inicio en la pantalla principal...`;
}

socket.on('room_update', (room) => {
  updateFromRoom(room);
  if (room.phase === 'lobby') {
    closeChallenge(null);
    setCtrlScreen('lobby');
  }
});

socket.on('left_room', () => {
  closeChallenge(null);
  setCtrlScreen('join');
});

socket.on('round_started', () => {
  closeChallenge(null);
  resetJoy();
  gpDeadOverlay.classList.add('hidden');
  setCtrlScreen('gamepad');
});

socket.on('game_state', (state) => {
  const me = state.players.find((p) => p.id === myId);
  if (!me) return;

  gpHpFill.style.width = `${Math.max(0, Math.min(100, me.hp))}%`;
  gpDeadOverlay.classList.toggle('hidden', me.alive);
  gpInteractBtn.classList.toggle('interact-ready', Boolean(me.canInteract));

  const dashPct = Math.max(0, Math.min(100, ((me.dashCharge ?? 3) / (me.dashMax || 3)) * 100));
  if (gpDashFill) gpDashFill.style.height = `${dashPct}%`;
  if (gpSlotDash) {
    gpSlotDash.classList.toggle('active', (me.dashCharge ?? 3) >= 0.85);
    gpSlotDash.classList.toggle('dashing', Boolean(me.dashing));
  }
  if (me.hitFlash && navigator.vibrate) {
    try { navigator.vibrate(35); } catch {}
  }

  if (me.basicPower) {
    gpSlotBasic.classList.add('active');
    const maxU = me.basicPower.maxUses || POWER_MAX_USES[me.basicPower.key] || 1;
    gpBasicFill.style.height = `${Math.max(0, Math.min(100, (me.basicPower.uses / maxU) * 100))}%`;
    if (gpBasicIcon.dataset.key !== me.basicPower.key) {
      gpBasicIcon.dataset.key = me.basicPower.key;
      gpBasicIcon.innerHTML = POWER_ICONS[me.basicPower.key] || '';
    }
  } else {
    gpSlotBasic.classList.remove('active');
    gpBasicFill.style.height = '0%';
    if (gpBasicIcon.dataset.key) {
      gpBasicIcon.dataset.key = '';
      gpBasicIcon.innerHTML = '';
    }
  }

  if (me.challengePower) {
    gpSlotChallenge.classList.add('active');
    const maxU = me.challengePower.maxUses || POWER_MAX_USES[me.challengePower.key] || 5;
    gpChallengeFill.style.height = `${Math.max(0, Math.min(100, (me.challengePower.uses / maxU) * 100))}%`;
    if (gpChallengeIcon.dataset.key !== me.challengePower.key) {
      gpChallengeIcon.dataset.key = me.challengePower.key;
      gpChallengeIcon.innerHTML = POWER_ICONS[me.challengePower.key] || '';
    }
  } else {
    gpSlotChallenge.classList.remove('active');
    gpChallengeFill.style.height = '0%';
    if (gpChallengeIcon.dataset.key) {
      gpChallengeIcon.dataset.key = '';
      gpChallengeIcon.innerHTML = '';
    }
  }

  gpStatusPills.innerHTML = '';
  if (me.shieldTimer > 0) {
    const b = document.createElement('span');
    b.className = 'badge';
    b.textContent = `Escudo ${Math.ceil(me.shieldTimer)}s`;
    gpStatusPills.appendChild(b);
  }
  if (me.eyeBombHolder) {
    const b = document.createElement('span');
    b.className = 'badge warn';
    b.textContent = '¡EYE BOMB! PÁSALA';
    gpStatusPills.appendChild(b);
  }
  if (me.slowTimer > 0) {
    const b = document.createElement('span');
    b.className = 'badge warn';
    b.textContent = 'Ralentizado';
    gpStatusPills.appendChild(b);
  }
});

socket.on('challenge_start', ({ duration, challenge }) => {
  openChallenge(duration, challenge);
});

socket.on('challenge_timeout', () => {
  closeChallenge(null);
  showToast('Se acabó el tiempo del desafío.');
});

socket.on('round_ended', () => {
  closeChallenge(null);
  resetJoy();
  showToast('Ronda terminada — mira el marcador en la pantalla.');
});

socket.on('match_ended', () => {
  closeChallenge(null);
  resetJoy();
  showToast('¡Partida finalizada!');
});

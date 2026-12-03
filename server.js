const os = require('os');
const path = require('path');
const http = require('http');
const express = require('express');
const { Server } = require('socket.io');

const PORT = process.env.PORT || 3000;
const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' },
  pingInterval: 10000,
  pingTimeout: 25000,
});

function getLanAddress() {
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === 'IPv4' && !net.internal) {
        return net.address;
      }
    }
  }
  return 'localhost';
}

// Health endpoint
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Controller URL info: use public domain on Render/cloud, or Wi-Fi LAN IP when running locally
app.get('/api/network-info', (req, res) => {
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
  const proto = String(req.headers['x-forwarded-proto'] || req.protocol || 'http').split(',')[0].trim();
  const hostOnly = host.replace(/:\d+$/, '').toLowerCase();
  const isLocalHost = !hostOnly || hostOnly === 'localhost' || hostOnly === '127.0.0.1' || hostOnly === '::1';

  if (!isLocalHost) {
    return res.json({ ip: hostOnly, port: Number(PORT), controllerUrl: `${proto}://${host}/play` });
  }
  const ip = getLanAddress();
  res.json({ ip, port: Number(PORT), controllerUrl: `http://${ip}:${PORT}/play` });
});

// Serve Three.js from node_modules so the app works reliably offline and online
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three')));

// Dedicated mobile controller route for Local mode
app.get(['/play', '/play/'], (_req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'controller.html'));
});

// Serve frontend + exported .glb assets
app.use(express.static(path.join(__dirname, 'public')));

// ============================================================================
// Constants & Game Configuration (Last Dummy Standing — up to 10 players)
// ============================================================================
const TICK_RATE = 20;
const DT = 1 / TICK_RATE;
const ROUND_LIMIT_SEC = 600; // 10 minutes (hidden from players)
const BASIC_UNLOCK_SEC = 60; // First 1 min: only normal rocks, then basic powers appear
const CHALLENGE_UNLOCK_SEC = 180; // After 3 min: challenge powers begin appearing
const PUBLIC_WAIT_SEC = 300; // 5 minutes max wait in public rooms
const ROUND_BREAK_SEC = 6.0; // Wait bar duration between rounds
const MIN_PLAYERS = 2;
const MAX_PLAYERS = 10;

const ARENA_SCALE_X = 1.28;
const ARENA_SCALE_Z = 1.55;
const ISLAND_RX = 42 * 0.975 * ARENA_SCALE_X;
const ISLAND_RY = 29 * 0.975 * ARENA_SCALE_Z;
const ISLAND_TOP_Y = 1.2;
const WATER_SURFACE_Y = 0.56;

// 10 distinct colors drawn directly from the game palette
const PLAYER_COLORS = [
  '#f0508a', // rosa vibrante
  '#6d4ae6', // índigo violeta
  '#66e1a7', // verde menta
  '#f4a867', // durazno cálido
  '#7ec7cf', // aqua celeste
  '#c228e6', // orquídea magenta
  '#cde888', // lima pastel
  '#85b1d8', // azul cielo
  '#f46e78', // coral salmón
  '#e6cd76', // oro pastel
];

const BASIC_POWERS = {
  rayo_docil: { name: 'Rayo dócil', uses: 3 },
  salto_hueco: { name: 'Salto y hueco', uses: 1 },
  mina: { name: 'Mina', uses: 1 },
  espinas: { name: 'Espinas', uses: 1 },
};

const CHALLENGE_POWERS = {
  eye_bomb: { name: 'Eye Bomb', uses: 5 },
  cubo_slime: { name: 'Cubo de Slime', uses: 5 },
  planta_carnivora: { name: 'Planta carnívora', uses: 5 },
};

const ALL_POWER_KEYS = [...Object.keys(BASIC_POWERS), ...Object.keys(CHALLENGE_POWERS)];

const WORDLE_WORDS = [
  'FUEGO', 'ROCAS', 'ARENA', 'SALTO', 'GOLPE',
  'RAYOS', 'MINAS', 'LUCHA', 'ISLAS', 'SLIME',
  'MUNDO', 'PLATA', 'CIELO', 'TIGRE', 'VERDE',
];

const rooms = new Map();
let entityCounter = 1;
const nextId = (prefix) => `${prefix}_${entityCounter++}`;

function islandRadiusFactor(theta) {
  return (
    1.0 +
    0.09 * Math.sin(2 * theta + 0.4) +
    0.06 * Math.cos(3 * theta - 0.5) +
    0.035 * Math.sin(5 * theta)
  );
}

function distanceFromShore(x, z, scale = 1.0) {
  const th = Math.atan2(-z, x);
  const f = islandRadiusFactor(th) * scale;
  const rx = ISLAND_RX * f;
  const ry = ISLAND_RY * f;
  if (rx <= 0.1 || ry <= 0.1) return 20.0;
  const ellipDist = Math.hypot(x / rx, z / ry);
  if (ellipDist <= 1.0) return 0;
  const localRadius = Math.hypot(rx * Math.cos(th), ry * Math.sin(th));
  return (ellipDist - 1.0) * localRadius;
}

function isOnIsland(x, z, scale = 1.0) {
  return distanceFromShore(x, z, scale) === 0;
}

function getFloorY(x, z, scale = 1.0) {
  const shoreDist = distanceFromShore(x, z, scale);
  if (shoreDist === 0) return ISLAND_TOP_Y;
  const depthT = Math.min(1, shoreDist / 18.0);
  const submergeMeters = 0.24 + depthT * 1.12;
  return WATER_SURFACE_Y - submergeMeters;
}

function getWaterSubmergeFraction(x, z, y, scale = 1.0) {
  if (isOnIsland(x, z, scale)) return 0;
  const submergedMeters = Math.max(0, WATER_SURFACE_Y - y);
  return Math.min(1, submergedMeters / 1.36);
}

function randomPointOnIsland(scale = 1.0, margin = 0.78) {
  const th = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.random()) * margin;
  const f = islandRadiusFactor(th) * scale;
  return {
    x: ISLAND_RX * f * r * Math.cos(th),
    z: -ISLAND_RY * f * r * Math.sin(th),
  };
}

function makeRoomCode() {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) code += chars[Math.floor(Math.random() * chars.length)];
  return rooms.has(code) ? makeRoomCode() : code;
}

function drawNextChallengeType(room) {
  const allTypes = ['jaula', 'wordle', 'patron', 'ritmo'];
  if (!room) return allTypes[Math.floor(Math.random() * allTypes.length)];
  if (!Array.isArray(room.challengeDeck) || room.challengeDeck.length === 0) {
    const deck = allTypes.slice();
    for (let i = deck.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [deck[i], deck[j]] = [deck[j], deck[i]];
    }
    // Avoid repeating the exact same challenge back-to-back across deck refills
    if (room.lastChallengeType && deck[deck.length - 1] === room.lastChallengeType) {
      [deck[0], deck[deck.length - 1]] = [deck[deck.length - 1], deck[0]];
    }
    room.challengeDeck = deck;
  }
  const picked = room.challengeDeck.pop();
  room.lastChallengeType = picked;
  return picked;
}

function createChallengePayload(room = null) {
  const type = drawNextChallengeType(room);
  if (type === 'jaula') {
    const holes = 7 + Math.floor(Math.random() * 4); // 7 to 10 moving targets!
    return { type, holes, duration: 10, previewSec: 0.4 };
  }
  if (type === 'wordle') {
    const word = WORDLE_WORDS[Math.floor(Math.random() * WORDLE_WORDS.length)];
    const clueIdx = Math.floor(Math.random() * 5);
    return {
      type,
      word,
      clueIdx,
      clueLetter: word[clueIdx],
      duration: 30,
      previewSec: 0,
    };
  }
  if (type === 'patron') {
    // 7x7 grid (0..48): generate a memorable 7-cell pattern
    const count = 7;
    const chosen = new Set();
    let cur = (1 + Math.floor(Math.random() * 5)) * 7 + (1 + Math.floor(Math.random() * 5));
    chosen.add(cur);
    const dirs = [-7, 7, -1, 1, -8, -6, 6, 8];
    let guard = 0;
    while (chosen.size < count && guard < 120) {
      guard++;
      if (Math.random() < 0.72) {
        const base = Array.from(chosen)[Math.floor(Math.random() * chosen.size)];
        const d = dirs[Math.floor(Math.random() * dirs.length)];
        const r = Math.floor(base / 7);
        const c = base % 7;
        const nr = r + Math.round(d / 7);
        const nc = c + (d - Math.round(d / 7) * 7);
        if (nr >= 0 && nr < 7 && nc >= 0 && nc < 7) {
          chosen.add(nr * 7 + nc);
        }
      } else {
        chosen.add(Math.floor(Math.random() * 49));
      }
    }
    return {
      type: 'patron',
      gridSize: 7,
      cells: Array.from(chosen).sort((a, b) => a - b),
      duration: 10,
      previewSec: 3.0,
    };
  }
  // Ritmo: 7-button sequence!
  const seq = Array.from({ length: 7 }, () => Math.floor(Math.random() * 9));
  return { type: 'ritmo', sequence: seq, duration: 10, previewSec: 4.2 };
}

function createRoom({
  isPublic = false,
  isLocal = false,
  desiredPlayers = MAX_PLAYERS,
  hostId = null,
  roundsToWin = 5,
}) {
  const code = makeRoomCode();
  const room = {
    code,
    isPublic,
    isLocal,
    displaySocketId: isLocal ? hostId : null,
    desiredPlayers: Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Number(desiredPlayers) || MAX_PLAYERS)),
    hostId,
    phase: 'lobby', // lobby | playing | round_end | match_end
    roundsToWin: Math.min(10, Math.max(1, Number(roundsToWin) || 5)),
    excludedPowers: [],
    publicWaitRemaining: isPublic ? PUBLIC_WAIT_SEC : null,
    roundNumber: 0,
    roundTimer: ROUND_LIMIT_SEC,
    suddenDeath: false,
    islandScale: 1.0,
    players: new Map(),
    chat: [],
    winHistory: [],
    staticRocks: [],
    pickups: [],
    landmarks: [],
    traps: [],
    walls: [],
    projectiles: [],
    crocodiles: [],
    clouds: [],
    basicUnlocked: false,
    challengeUnlocked: false,
    basicRegenTimers: [],
    challengeRegenTimers: [],
    challengeDeck: [],
    lastChallengeType: null,
    nextCrocSpawn: 0,
    phaseCountdown: 0,
    lastRoundWinner: null,
    matchWinner: null,
  };
  rooms.set(code, room);
  return room;
}

function serializeLobby(room) {
  return {
    code: room.code,
    isPublic: room.isPublic,
    isLocal: room.isLocal,
    desiredPlayers: room.desiredPlayers,
    maxPlayers: MAX_PLAYERS,
    hostId: room.hostId,
    phase: room.phase,
    roundsToWin: room.roundsToWin,
    excludedPowers: room.excludedPowers,
    publicWaitRemaining: room.publicWaitRemaining,
    winHistory: room.winHistory,
    players: Array.from(room.players.values()).map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      wins: p.wins,
      micEnabled: p.micEnabled,
      isController: Boolean(p.isController),
    })),
    chat: room.chat.slice(-40),
  };
}

function emitLobby(room) {
  io.to(room.code).emit('room_update', serializeLobby(room));
}

function generateStaticRocks() {
  const rocks = [];
  const count = 8;
  for (let i = 0; i < count; i++) {
    const th = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.25;
    const f = islandRadiusFactor(th);
    const r = 0.72 + Math.random() * 0.14;
    rocks.push({
      id: nextId('rock'),
      x: ISLAND_RX * f * r * Math.cos(th),
      z: -ISLAND_RY * f * r * Math.sin(th),
      rotY: Math.random() * Math.PI * 2,
      scale: 0.62 + Math.random() * 0.30,
    });
  }
  return rocks;
}

function availableBasicKeys(room) {
  return Object.keys(BASIC_POWERS).filter((k) => !room.excludedPowers.includes(k));
}

function availableChallengeKeys(room) {
  return Object.keys(CHALLENGE_POWERS).filter((k) => !room.excludedPowers.includes(k));
}

function spawnBasicPickup(room, chargeSec = 0) {
  const keys = availableBasicKeys(room);
  const maxBasic = Math.min(5, Math.max(3, Math.ceil(room.players.size / 2)));
  if (keys.length === 0 || room.pickups.length >= maxBasic) return;
  const pt = randomPointOnIsland(room.islandScale, 0.78);
  const powerKey = keys[Math.floor(Math.random() * keys.length)];
  const ready = room.basicUnlocked && chargeSec <= 0;
  room.pickups.push({
    id: nextId('pk'),
    powerKey,
    x: pt.x,
    z: pt.z,
    ready,
    chargeRem: Math.max(0, chargeSec),
    chargeTotal: Math.max(0.01, chargeSec),
  });
}

function spawnLandmark(room, chargeSec = 0) {
  const cKeys = availableChallengeKeys(room);
  const maxChallenge = Math.min(4, Math.max(2, Math.ceil(room.players.size / 3)));
  if (cKeys.length === 0 || room.landmarks.length >= maxChallenge) return;
  const kinds = ['roca', 'flor', 'cactus'];
  const pt = randomPointOnIsland(room.islandScale, 0.75);
  const ready = room.challengeUnlocked && chargeSec <= 0;
  room.landmarks.push({
    id: nextId('lm'),
    kind: kinds[Math.floor(Math.random() * kinds.length)],
    x: pt.x,
    z: pt.z,
    inUseBy: null,
    ready,
    chargeRem: Math.max(0, chargeSec),
    chargeTotal: Math.max(0.01, chargeSec),
  });
}

function startRound(room) {
  room.phase = 'playing';
  room.roundNumber += 1;
  room.roundTimer = ROUND_LIMIT_SEC;
  room.suddenDeath = false;
  room.islandScale = 1.0;
  room.staticRocks = generateStaticRocks();
  room.pickups = [];
  room.landmarks = [];
  room.traps = [];
  room.walls = [];
  room.projectiles = [];
  room.crocodiles = [];
  room.clouds = [];
  room.basicUnlocked = false;
  room.challengeUnlocked = false;
  room.basicRegenTimers = [];
  room.challengeRegenTimers = [];
  room.nextCrocSpawn = 1.0;
  room.lastRoundWinner = null;

  // Spawn visible (locked) powers from second 0 so players see they exist even before unlock!
  const initBasic = Math.min(4, Math.max(3, Math.ceil(room.players.size / 2)));
  for (let i = 0; i < initBasic; i++) spawnBasicPickup(room, 0);
  const initChallenge = Math.min(3, Math.max(2, Math.ceil(room.players.size / 3)));
  for (let i = 0; i < initChallenge; i++) spawnLandmark(room, 0);

  const list = Array.from(room.players.values());
  list.forEach((p, idx) => {
    const th = (Math.PI * 2 * idx) / Math.max(1, list.length);
    const f = islandRadiusFactor(th);
    p.x = ISLAND_RX * f * 0.58 * Math.cos(th);
    p.z = -ISLAND_RY * f * 0.58 * Math.sin(th);
    p.y = ISLAND_TOP_Y;
    p.vx = 0;
    p.vy = 0;
    p.vz = 0;
    p.yaw = Math.atan2(-p.x, -p.z);
    p.hp = 100;
    p.alive = true;
    p.crouching = false;
    p.basicPower = null;
    p.challengePower = null;
    p.shieldTimer = 0;
    p.shieldMaxTimer = 0;
    p.challenge = null;
    p.slowTimer = 0;
    p.punchCooldown = 0;
    p.punchAnim = 0;
    p.punchSide = 1;
    p.eyeBombFuse = 0;
    p.eyeBombHolder = false;
    p.dashCharge = 3.0;
    p.dashActive = false;
    p.dashFxTimer = 0;
    p.hitFlashTimer = 0;
    p.input = {
      w: false, a: false, s: false, d: false,
      joyX: 0, joyZ: 0, useJoy: false,
      jump: false, crouch: false, dash: false, yaw: p.yaw,
    };
  });

  emitLobby(room);
  io.to(room.code).emit('round_started', {
    roundNumber: room.roundNumber,
    staticRocks: room.staticRocks,
    isLocal: room.isLocal,
  });
}

function emitFx(room, fx) {
  io.to(room.code).emit('combat_fx', fx);
}

function applyDamage(room, target, amount, sourceId = null) {
  if (!target || !target.alive || amount <= 0) return;
  if (target.shieldTimer > 0) return; // Challenge shield immunity!
  target.hp = Math.max(0, target.hp - amount);
  if (amount >= 0.2) {
    target.hitFlashTimer = Math.max(target.hitFlashTimer || 0, 0.24);
  }
  if (target.hp <= 0) {
    target.alive = false;
    target.basicPower = null;
    target.challengePower = null;
    target.eyeBombHolder = false;
    target.eyeBombFuse = 0;
    emitFx(room, { kind: 'ko_burst', x: target.x, y: target.y + 1.2, z: target.z, color: target.color });
    io.to(room.code).emit('player_eliminated', {
      id: target.id,
      nickname: target.nickname,
      by: sourceId,
    });
  }
}

function checkRoundEnd(room) {
  if (room.phase !== 'playing') return;
  const alive = Array.from(room.players.values()).filter((p) => p.alive);
  if (alive.length <= 1) {
    const winner = alive[0] || null;
    if (winner) {
      winner.wins += 1;
      room.lastRoundWinner = { id: winner.id, nickname: winner.nickname, color: winner.color };
    } else {
      room.lastRoundWinner = null;
    }

    const scoreboard = Array.from(room.players.values()).map((p) => ({
      id: p.id,
      nickname: p.nickname,
      color: p.color,
      wins: p.wins,
    }));

    if (winner && winner.wins >= room.roundsToWin) {
      room.phase = 'match_end';
      room.matchWinner = { id: winner.id, nickname: winner.nickname, color: winner.color, wins: winner.wins };
      room.winHistory.push({
        winner: winner.nickname,
        color: winner.color,
        roundsToWin: room.roundsToWin,
        timestamp: Date.now(),
      });
      io.to(room.code).emit('match_ended', {
        winner: room.matchWinner,
        scoreboard,
        winHistory: room.winHistory,
      });
      emitLobby(room);
    } else {
      room.phase = 'round_end';
      room.phaseCountdown = ROUND_BREAK_SEC;
      io.to(room.code).emit('round_ended', {
        roundNumber: room.roundNumber,
        winner: room.lastRoundWinner,
        scoreboard,
        roundsToWin: room.roundsToWin,
        waitSeconds: ROUND_BREAK_SEC,
      });
      emitLobby(room);
    }
  }
}

function findAimedOpponent(room, player, maxRange = 48, maxPerp = 4.2) {
  const fx = Math.sin(player.yaw);
  const fz = Math.cos(player.yaw);
  let best = null;
  let bestDist = Infinity;
  for (const other of room.players.values()) {
    if (other.id === player.id || !other.alive) continue;
    const dx = other.x - player.x;
    const dz = other.z - player.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 0.2 || dist > maxRange) continue;
    const proj = dx * fx + dz * fz;
    if (proj <= 0.3) continue;
    const cosAngle = proj / dist;
    const perp = Math.abs(dx * -fz + dz * fx);
    // Must be genuinely inside the player's forward aim cone (~±28° or within narrow corridor ahead)
    if (cosAngle >= 0.88 && perp <= maxPerp + dist * 0.08) {
      if (dist < bestDist) {
        bestDist = dist;
        best = other;
      }
    }
  }
  return best;
}

function useBasicPower(room, player, socket = null) {
  if (!player.alive || player.shieldTimer > 0 || !player.basicPower) return;
  const { key } = player.basicPower;

  if (key === 'rayo_docil') {
    const aimed = findAimedOpponent(room, player);
    if (!aimed) {
      if (socket) socket.emit('error_msg', 'Apunta a otro jugador para usar el rayo.');
      return;
    }
    room.clouds.push({
      id: nextId('cloud'),
      ttl: 1.45,
      strikeAt: 0.55,
      struck: false,
      x: aimed.x,
      z: aimed.z,
      victimId: aimed.id,
      casterId: player.id,
    });
  } else if (key === 'salto_hueco') {
    room.traps.push({
      id: nextId('trap'),
      kind: 'crater',
      ownerId: player.id,
      x: player.x,
      z: player.z,
      radius: 4.8,
      ttl: 30.0,
    });
    emitFx(room, { kind: 'crater_slam', x: player.x, y: ISLAND_TOP_Y + 0.1, z: player.z, color: '#88f8a8' });
    const fx = Math.sin(player.yaw);
    const fz = Math.cos(player.yaw);
    player.vx = fx * 32;
    player.vz = fz * 32;
    player.vy = 13.0;
  } else if (key === 'mina') {
    const fx = Math.sin(player.yaw);
    const fz = Math.cos(player.yaw);
    const mx = player.x + fx * 2.5;
    const mz = player.z + fz * 2.5;
    room.traps.push({
      id: nextId('trap'),
      kind: 'mina',
      ownerId: player.id,
      x: mx,
      z: mz,
      radius: 3.2,
      armDelay: 0.45,
      ownerSafe: 1.6,
      ttl: 35.0,
    });
    emitFx(room, { kind: 'mine_plant', x: mx, y: ISLAND_TOP_Y + 0.15, z: mz, color: '#f25e8b' });
  } else if (key === 'espinas') {
    const fx = Math.sin(player.yaw);
    const fz = Math.cos(player.yaw);
    room.traps.push({
      id: nextId('trap'),
      kind: 'espinas',
      ownerId: player.id,
      x: player.x + fx * 2.6,
      z: player.z + fz * 2.6,
      radius: 1.85,
      ttl: 30.0,
    });
  }

  player.basicPower.uses -= 1;
  if (player.basicPower.uses <= 0) {
    player.basicPower = null;
  }
}

function useChallengePower(room, player) {
  if (!player.alive || player.shieldTimer > 0) return;

  if (player.eyeBombHolder && player.eyeBombFuse > 0) {
    const fx = Math.sin(player.yaw);
    const fz = Math.cos(player.yaw);
    room.projectiles.push({
      id: nextId('proj'),
      kind: 'eye_bomb',
      ownerId: player.id,
      x: player.x + fx * 1.8,
      y: player.y + 1.4,
      z: player.z + fz * 1.8,
      vx: fx * 40,
      vz: fz * 40,
      fuse: player.eyeBombFuse,
      ttl: 2.2,
    });
    player.eyeBombHolder = false;
    player.eyeBombFuse = 0;
    return;
  }

  if (!player.challengePower) return;
  const { key } = player.challengePower;
  const fx = Math.sin(player.yaw);
  const fz = Math.cos(player.yaw);

  if (key === 'eye_bomb') {
    player.eyeBombHolder = true;
    player.eyeBombFuse = 8.0;
  } else if (key === 'cubo_slime') {
    room.walls.push({
      id: nextId('wall'),
      ownerId: player.id,
      x: player.x + fx * 3.8,
      z: player.z + fz * 3.8,
      yaw: player.yaw,
      hp: 80,
      maxHp: 80,
      ttl: 25.0,
    });
  } else if (key === 'planta_carnivora') {
    room.projectiles.push({
      id: nextId('proj'),
      kind: 'planta',
      ownerId: player.id,
      x: player.x + fx * 1.8,
      y: player.y + 1.4,
      z: player.z + fz * 1.8,
      vx: fx * 46,
      vz: fz * 46,
      ttl: 1.6,
    });
  }

  player.challengePower.uses -= 1;
  if (player.challengePower.uses <= 0) {
    player.challengePower = null;
  }
}

function handleInteract(room, player, socket) {
  if (!player.alive || player.shieldTimer > 0) return;

  if (!player.basicPower && room.basicUnlocked) {
    let bestIdx = -1;
    let bestD = 3.8;
    room.pickups.forEach((pk, idx) => {
      if (!pk.ready) return;
      const d = Math.hypot(pk.x - player.x, pk.z - player.z);
      if (d < bestD) {
        bestD = d;
        bestIdx = idx;
      }
    });
    if (bestIdx !== -1) {
      const pk = room.pickups.splice(bestIdx, 1)[0];
      const maxUses = BASIC_POWERS[pk.powerKey].uses;
      player.basicPower = { key: pk.powerKey, uses: maxUses, maxUses };
      // Immediately place a new charging pickup on the island so players see it regenerating!
      spawnBasicPickup(room, 3.2 + Math.random() * 1.8);
      return;
    }
  }

  if (!player.challengePower && room.challengeUnlocked) {
    const cKeys = availableChallengeKeys(room);
    if (cKeys.length === 0) return;
    const lm = room.landmarks.find(
      (l) => l.ready && !l.inUseBy && Math.hypot(l.x - player.x, l.z - player.z) < 4.2
    );
    if (lm) {
      lm.inUseBy = player.id;
      const challenge = createChallengePayload(room);
      const totalShield = (challenge.previewSec || 0) + (challenge.duration || 10) + 2.5;
      player.shieldTimer = totalShield;
      player.shieldMaxTimer = totalShield;
      player.vx = 0;
      player.vz = 0;
      player.challenge = { landmarkId: lm.id, ...challenge };
      // Sent ONLY to this player's socket (their PC in Online mode, or their phone in Local mode!)
      socket.emit('challenge_start', {
        duration: challenge.duration,
        previewSec: challenge.previewSec || 0,
        challenge,
      });
    }
  }
}

// Left = Heavy slap (close range, sends opponent flying!); Right = Light ranged poke (hurts from afar, no launch!)
function handleMelee(room, player, side) {
  if (!player.alive || player.shieldTimer > 0 || player.punchCooldown > 0) return;
  const isHeavy = side === 'left';
  player.punchCooldown = isHeavy ? 0.44 : 0.34;
  player.punchAnim = 0.32;
  player.punchSide = isHeavy ? -1 : 1;

  const fx = Math.sin(player.yaw);
  const fz = Math.cos(player.yaw);

  if (!isHeavy) {
    // Golpe pasito a distancia: fast aimed jab wave that hurts without launching!
    room.projectiles.push({
      id: nextId('proj'),
      kind: 'jab',
      ownerId: player.id,
      color: player.color,
      x: player.x + fx * 1.6,
      y: player.y + 1.45,
      z: player.z + fz * 1.6,
      vx: fx * 44,
      vz: fz * 44,
      ttl: 0.30,
    });
    return;
  }

  // Golpe duro / cachetada: close range, strong knockback that sends rival flying!
  const hitX = player.x + fx * 2.2;
  const hitZ = player.z + fz * 2.2;

  for (const other of room.players.values()) {
    if (other.id === player.id || !other.alive || other.shieldTimer > 0) continue;
    const dx = other.x - player.x;
    const dz = other.z - player.z;
    const dBody = Math.hypot(dx, dz);
    const facingDot = dBody > 0.01 ? (dx * fx + dz * fz) / dBody : 1;
    const dHit = Math.hypot(other.x - hitX, other.z - hitZ);
    if (facingDot > 0.32 && dHit < 2.9 && Math.abs(other.y - player.y) < 2.7) {
      const dmg = dBody <= 2.7 ? 1.0 : 0.5;
      applyDamage(room, other, dmg, player.id);
      const kb = dBody <= 2.7 ? 24.5 : 17.5;
      other.vx += fx * kb;
      other.vz += fz * kb;
      other.vy = Math.max(other.vy, 7.6);
      emitFx(room, {
        kind: 'melee_heavy',
        x: other.x,
        y: other.y + 1.4,
        z: other.z,
        color: player.color,
        targetId: other.id,
      });
    }
  }

  for (let i = room.walls.length - 1; i >= 0; i--) {
    const w = room.walls[i];
    if (Math.hypot(w.x - hitX, w.z - hitZ) < 2.9) {
      w.hp -= 24;
      emitFx(room, { kind: 'melee_light', x: w.x, y: ISLAND_TOP_Y + 1.2, z: w.z, color: '#88f8a8' });
      if (w.hp <= 0) room.walls.splice(i, 1);
    }
  }
}

// ============================================================================
// Main Simulation Tick (20 Hz)
// ============================================================================
function tickRoom(room) {
  if (room.phase === 'lobby' && room.isPublic && room.players.size >= MIN_PLAYERS) {
    if (room.players.size >= room.desiredPlayers) {
      startRound(room);
      return;
    }
    if (room.publicWaitRemaining !== null) {
      room.publicWaitRemaining = Math.max(0, room.publicWaitRemaining - DT);
      if (room.publicWaitRemaining <= 0) {
        startRound(room);
        return;
      }
    }
  }

  if (room.phase === 'round_end') {
    room.phaseCountdown -= DT;
    if (room.phaseCountdown <= 0 && room.players.size >= MIN_PLAYERS) {
      startRound(room);
    }
    return;
  }

  if (room.phase !== 'playing') return;

  room.roundTimer = Math.max(0, room.roundTimer - DT);
  if (room.roundTimer <= 0) {
    room.suddenDeath = true;
    room.islandScale = Math.max(0.18, room.islandScale - 0.012 * DT);
    room.nextCrocSpawn -= DT;
    if (room.nextCrocSpawn <= 0 && room.crocodiles.length < 6) {
      room.nextCrocSpawn = 4.5;
      const th = Math.random() * Math.PI * 2;
      const f = islandRadiusFactor(th) * (room.islandScale + 0.15);
      room.crocodiles.push({
        id: nextId('croc'),
        x: ISLAND_RX * f * Math.cos(th),
        z: -ISLAND_RY * f * Math.sin(th),
        yaw: 0,
        biteCooldown: 0,
      });
    }
  }

  const playersList = Array.from(room.players.values());
  const elapsedSec = ROUND_LIMIT_SEC - room.roundTimer;

  const maxBasic = Math.min(5, Math.max(3, Math.ceil(room.players.size / 2)));
  const maxChallenge = Math.min(4, Math.max(2, Math.ceil(room.players.size / 3)));

  if (!room.basicUnlocked && elapsedSec >= BASIC_UNLOCK_SEC) {
    room.basicUnlocked = true;
    room.pickups.forEach((pk) => { pk.ready = true; pk.chargeRem = 0; });
  }
  if (!room.challengeUnlocked && elapsedSec >= CHALLENGE_UNLOCK_SEC) {
    room.challengeUnlocked = true;
    room.landmarks.forEach((lm) => { lm.ready = true; lm.chargeRem = 0; });
  }

  // Tick charging state on pickups & landmarks so players visibly see them regenerate fast
  if (room.basicUnlocked && availableBasicKeys(room).length > 0) {
    for (const pk of room.pickups) {
      if (!pk.ready) {
        pk.chargeRem = Math.max(0, (pk.chargeRem || 0) - DT);
        if (pk.chargeRem <= 0) pk.ready = true;
      }
    }
    while (room.pickups.length < maxBasic) {
      spawnBasicPickup(room, 3.0 + Math.random() * 2.0);
    }
  }

  if (room.challengeUnlocked && availableChallengeKeys(room).length > 0) {
    for (const lm of room.landmarks) {
      if (!lm.ready) {
        lm.chargeRem = Math.max(0, (lm.chargeRem || 0) - DT);
        if (lm.chargeRem <= 0) lm.ready = true;
      }
    }
    while (room.landmarks.length < maxChallenge) {
      spawnLandmark(room, 4.5 + Math.random() * 2.5);
    }
  }

  for (const p of playersList) {
    if (!p.alive) continue;

    if (p.punchCooldown > 0) p.punchCooldown = Math.max(0, p.punchCooldown - DT);
    if (p.punchAnim > 0) p.punchAnim = Math.max(0, p.punchAnim - DT);
    if (p.slowTimer > 0) p.slowTimer = Math.max(0, p.slowTimer - DT);
    if (p.hitFlashTimer > 0) p.hitFlashTimer = Math.max(0, p.hitFlashTimer - DT);
    if (p.dashFxTimer > 0) p.dashFxTimer = Math.max(0, p.dashFxTimer - DT);

    if (p.shieldTimer > 0) {
      p.vx = 0;
      p.vz = 0;
      p.dashActive = false;
      p.shieldTimer = Math.max(0, p.shieldTimer - DT);
      if (p.shieldTimer <= 0 && p.challenge) {
        const lm = room.landmarks.find((l) => l.id === p.challenge.landmarkId);
        if (lm) lm.inUseBy = null;
        p.challenge = null;
        p.shieldMaxTimer = 0;
        io.to(p.id).emit('challenge_timeout');
      }
      continue;
    }

    const inp = p.input;
    p.yaw = Number.isFinite(inp.yaw) ? inp.yaw : p.yaw;
    p.crouching = Boolean(inp.crouch);

    // Rechargeable Dash: max 3.0 (3 uses), recharges 1.0 every 10s (0.1/s) while not dashing
    const wantsDash = Boolean(inp.dash) && !p.crouching;
    if (wantsDash) {
      if (!p.dashActive && p.dashCharge >= 0.85) {
        p.dashActive = true;
        p.dashCharge = Math.max(0, p.dashCharge - 0.45);
        const dfx = Math.sin(p.yaw);
        const dfz = Math.cos(p.yaw);
        p.vx += dfx * 13.5;
        p.vz += dfz * 13.5;
        p.dashFxTimer = 0.16;
        emitFx(room, { kind: 'dash_burst', x: p.x, y: p.y + 0.9, z: p.z, color: p.color });
      }
      if (p.dashActive) {
        p.dashCharge = Math.max(0, p.dashCharge - 0.65 * DT);
        if (p.dashFxTimer <= 0) {
          p.dashFxTimer = 0.22;
          emitFx(room, { kind: 'dash_burst', x: p.x, y: p.y + 0.7, z: p.z, color: p.color });
        }
        if (p.dashCharge <= 0) p.dashActive = false;
      }
    } else {
      p.dashActive = false;
      p.dashCharge = Math.min(3.0, (p.dashCharge ?? 3.0) + 0.1 * DT);
    }

    let speed = 15.5;
    if (p.dashActive) speed *= 1.82;
    if (p.eyeBombHolder) speed *= 1.38;
    if (p.slowTimer > 0) speed *= 0.52;
    if (p.crouching) speed *= 0.55;
    const waterSub = getWaterSubmergeFraction(p.x, p.z, p.y, room.islandScale);
    if (waterSub > 0) speed *= 1.0 - 0.32 * waterSub;

    // Big slippery crater (fits 2-3+ dummies, slow & hard to escape!)
    let inCrater = null;
    for (const tr of room.traps) {
      if (tr.kind === 'crater' && Math.hypot(p.x - tr.x, p.z - tr.z) < tr.radius && p.y <= ISLAND_TOP_Y + 0.65) {
        inCrater = tr;
        break;
      }
    }
    if (inCrater) {
      const distC = Math.hypot(p.x - inCrater.x, p.z - inCrater.z);
      const directness = Math.max(0.4, 1 - distC / inCrater.radius);
      speed *= 0.24;
      applyDamage(room, p, 2.2 * directness * DT, inCrater.ownerId);
      const dx = inCrater.x - p.x;
      const dz = inCrater.z - p.z;
      const dist = Math.hypot(dx, dz) || 1;
      if (p.y <= ISLAND_TOP_Y + 0.25) {
        p.vx += (dx / dist) * 16.5 * DT;
        p.vz += (dz / dist) * 16.5 * DT;
      }
    }

    let mx = 0;
    let mz = 0;
    if (inp.useJoy) {
      // World-space analog joystick from phone controller (screen-aligned for Local mode!)
      const jx = Number(inp.joyX) || 0;
      const jz = Number(inp.joyZ) || 0;
      const mag = Math.min(1, Math.hypot(jx, jz));
      if (mag > 0.08) {
        mx = (jx / Math.hypot(jx, jz)) * speed * mag;
        mz = (jz / Math.hypot(jx, jz)) * speed * mag;
        p.yaw = Math.atan2(jx, jz);
      }
    } else {
      const fwdX = Math.sin(p.yaw);
      const fwdZ = Math.cos(p.yaw);
      const rightX = -fwdZ;
      const rightZ = fwdX;
      if (inp.w) { mx += fwdX; mz += fwdZ; }
      if (inp.s) { mx -= fwdX; mz -= fwdZ; }
      if (inp.d) { mx += rightX; mz += rightZ; }
      if (inp.a) { mx -= rightX; mz -= rightZ; }
      const mlen = Math.hypot(mx, mz);
      if (mlen > 0.001) {
        mx = (mx / mlen) * speed;
        mz = (mz / mlen) * speed;
      }
    }

    p.vx += (mx - p.vx) * Math.min(1, 10 * DT);
    p.vz += (mz - p.vz) * Math.min(1, 10 * DT);

    const floorY = getFloorY(p.x, p.z, room.islandScale);
    const inLiquidNow = !isOnIsland(p.x, p.z, room.islandScale);
    if (inp.jump && p.y <= floorY + 0.08) {
      p.vy = inCrater ? 6.2 : inLiquidNow ? 9.6 : 8.4;
      const mlenNow = Math.hypot(mx, mz);
      if (inCrater && mlenNow > 0.001) {
        p.vx += (mx / mlenNow) * 2.4;
        p.vz += (mz / mlenNow) * 2.4;
      }
    }

    p.vy -= 22 * DT;
    let nextX = p.x + p.vx * DT;
    let nextZ = p.z + p.vz * DT;
    let nextY = p.y + p.vy * DT;

    for (const w of room.walls) {
      const dx = nextX - w.x;
      const dz = nextZ - w.z;
      const cos = Math.cos(-w.yaw);
      const sin = Math.sin(-w.yaw);
      const lx = dx * cos - dz * sin;
      const lz = dx * sin + dz * cos;
      const halfW = 1.95;
      const halfD = 0.85;
      if (Math.abs(lx) < halfW && Math.abs(lz) < halfD && nextY < ISLAND_TOP_Y + 1.85) {
        if (halfD - Math.abs(lz) < halfW - Math.abs(lx)) {
          const pushZ = lz >= 0 ? halfD : -halfD;
          const invCos = Math.cos(w.yaw);
          const invSin = Math.sin(w.yaw);
          nextX = w.x + lx * invCos - pushZ * invSin;
          nextZ = w.z + lx * invSin + pushZ * invCos;
        } else {
          const pushX = lx >= 0 ? halfW : -halfW;
          const invCos = Math.cos(w.yaw);
          const invSin = Math.sin(w.yaw);
          nextX = w.x + pushX * invCos - lz * invSin;
          nextZ = w.z + pushX * invSin + lz * invCos;
        }
      }
    }

    nextX = Math.max(-135, Math.min(135, nextX));
    nextZ = Math.max(-115, Math.min(115, nextZ));

    const newFloorY = getFloorY(nextX, nextZ, room.islandScale);
    if (nextY <= newFloorY) {
      nextY = newFloorY;
      p.vy = 0;
    }

    p.x = nextX;
    p.y = nextY;
    p.z = nextZ;

    // Toxic petroleum liquid damage scales with submersion depth
    if (!isOnIsland(p.x, p.z, room.islandScale) && p.y < WATER_SURFACE_Y) {
      const sub = getWaterSubmergeFraction(p.x, p.z, p.y, room.islandScale);
      applyDamage(room, p, (2.5 + 5.5 * sub) * DT, null);
    }

    // Eye Bomb (challenge power — max -10 direct explosion on holder, splash scaled by distance!)
    if (p.eyeBombHolder && p.eyeBombFuse > 0) {
      p.eyeBombFuse -= DT;
      for (const other of playersList) {
        if (other.id === p.id || !other.alive || other.shieldTimer > 0) continue;
        if (Math.hypot(other.x - p.x, other.z - p.z) < 1.8) {
          other.eyeBombHolder = true;
          other.eyeBombFuse = Math.max(2.0, p.eyeBombFuse);
          p.eyeBombHolder = false;
          p.eyeBombFuse = 0;
          break;
        }
      }
      if (p.eyeBombHolder && p.eyeBombFuse <= 0) {
        p.eyeBombHolder = false;
        p.eyeBombFuse = 0;
        applyDamage(room, p, 10.0, p.id); // Direct challenge blast: -10 max
        const ang = Math.random() * Math.PI * 2;
        p.vx += Math.cos(ang) * 18;
        p.vz += Math.sin(ang) * 18;
        p.vy = 15.0;
        emitFx(room, { kind: 'eyebomb_boom', x: p.x, y: p.y + 1.1, z: p.z, color: '#f4a867', targetId: p.id });
        // Blast splash sends everyone nearby flying!
        for (const other of playersList) {
          if (other.id === p.id || !other.alive || other.shieldTimer > 0) continue;
          const dx = other.x - p.x;
          const dz = other.z - p.z;
          const d = Math.hypot(dx, dz);
          if (d < 6.5) {
            const directness = Math.max(0.3, 1 - d / 6.5);
            applyDamage(room, other, 10.0 * directness, p.id);
            const dist = d || 1;
            other.vx += (dx / dist) * 25 * directness;
            other.vz += (dz / dist) * 25 * directness;
            other.vy = Math.max(other.vy, 12.5 * directness);
          }
        }
      }
    }
  }

  // Update traps (basic powers: max -5 depending on how direct!)
  for (let i = room.traps.length - 1; i >= 0; i--) {
    const tr = room.traps[i];
    tr.ttl -= DT;
    if (tr.armDelay > 0) tr.armDelay -= DT;
    if (tr.ownerSafe > 0) tr.ownerSafe -= DT;
    if (tr.ttl <= 0) {
      room.traps.splice(i, 1);
      continue;
    }

    if (tr.kind === 'mina' && tr.armDelay <= 0) {
      let triggered = false;
      for (const p of playersList) {
        if (!p.alive || p.shieldTimer > 0) continue;
        if (p.id === tr.ownerId && tr.ownerSafe > 0) continue;
        const d = Math.hypot(p.x - tr.x, p.z - tr.z);
        if (d < tr.radius && p.y <= ISLAND_TOP_Y + 0.9) {
          triggered = true;
          break;
        }
      }
      if (triggered) {
        const blastR = 5.4;
        emitFx(room, { kind: 'mine_boom', x: tr.x, y: ISLAND_TOP_Y + 0.4, z: tr.z, color: '#f25e8b' });
        for (const p of playersList) {
          if (!p.alive || p.shieldTimer > 0) continue;
          const dx = p.x - tr.x;
          const dz = p.z - tr.z;
          const d = Math.hypot(dx, dz);
          if (d < blastR) {
            const directness = Math.max(0.4, 1 - d / blastR);
            applyDamage(room, p, 5.0 * directness, tr.ownerId);
            const dist = d > 0.05 ? d : 1;
            const nx = d > 0.05 ? dx / dist : Math.sin(p.yaw);
            const nz = d > 0.05 ? dz / dist : Math.cos(p.yaw);
            p.vx += nx * (26 * directness + 6);
            p.vz += nz * (26 * directness + 6);
            p.vy = Math.max(p.vy, 14.5 * directness + 3.0);
            p.slowTimer = Math.max(p.slowTimer, 18.0);
          }
        }
        room.traps.splice(i, 1);
      }
    } else if (tr.kind === 'espinas') {
      for (const p of playersList) {
        if (!p.alive || p.shieldTimer > 0) continue;
        const d = Math.hypot(p.x - tr.x, p.z - tr.z);
        if (d < tr.radius && p.y <= ISLAND_TOP_Y + 0.4) {
          const directness = Math.max(0.4, 1 - d / tr.radius);
          applyDamage(room, p, 2.5 * directness * DT, tr.ownerId);
        }
      }
    }
  }

  for (let i = room.walls.length - 1; i >= 0; i--) {
    room.walls[i].ttl -= DT;
    if (room.walls[i].ttl <= 0) room.walls.splice(i, 1);
  }

  // Projectiles (challenge powers + right-button light ranged jab!)
  for (let i = room.projectiles.length - 1; i >= 0; i--) {
    const pr = room.projectiles[i];
    pr.ttl -= DT;
    pr.x += pr.vx * DT;
    pr.z += pr.vz * DT;
    if (pr.kind === 'eye_bomb') pr.fuse -= DT;

    let hit = false;
    for (const p of playersList) {
      if (p.id === pr.ownerId || !p.alive) continue;
      const d = Math.hypot(p.x - pr.x, p.z - pr.z);
      // Challenge shield physically blocks & absorbs incoming projectiles!
      if (p.shieldTimer > 0 && d < 2.6) {
        emitFx(room, { kind: 'shield_block', x: pr.x, y: pr.y, z: pr.z, color: '#7ec7cf' });
        hit = true;
        break;
      }
      if (d < 2.2) {
        const owner = room.players.get(pr.ownerId);
        if (pr.kind === 'jab') {
          // Golpe pasito a distancia: hurts with spark feedback, minimal flinch (does NOT launch!)
          const dmg = d < 1.3 ? 1.0 : 0.5;
          applyDamage(room, p, dmg, pr.ownerId);
          const pSpeed = Math.hypot(pr.vx, pr.vz) || 1;
          p.vx += (pr.vx / pSpeed) * 2.4;
          p.vz += (pr.vz / pSpeed) * 2.4;
          emitFx(room, { kind: 'melee_light', x: p.x, y: p.y + 1.4, z: p.z, color: pr.color || '#7ec7cf', targetId: p.id });
        } else if (pr.kind === 'planta' && owner && owner.alive) {
          const directness = Math.max(0.4, 1 - d / 2.2);
          const ox = owner.x, oy = owner.y, oz = owner.z;
          const px = p.x, py = p.y, pz = p.z;
          owner.x = px; owner.y = py; owner.z = pz;
          p.x = ox; p.y = oy; p.z = oz;
          p.vy = Math.max(p.vy, 5.5);
          applyDamage(room, p, 10.0 * directness, owner.id); // max -10 direct hit!
          emitFx(room, { kind: 'planta_swap', x: px, y: py + 1.2, z: pz, color: '#7ec7cf' });
          emitFx(room, { kind: 'planta_swap', x: ox, y: oy + 1.2, z: oz, color: '#88f8a8', targetId: p.id });
        } else if (pr.kind === 'eye_bomb') {
          p.eyeBombHolder = true;
          p.eyeBombFuse = Math.max(1.5, pr.fuse);
          emitFx(room, { kind: 'melee_light', x: p.x, y: p.y + 1.6, z: p.z, color: '#f4a867', targetId: p.id });
        }
        hit = true;
        break;
      }
    }

    if (!hit) {
      for (let wIdx = room.walls.length - 1; wIdx >= 0; wIdx--) {
        const w = room.walls[wIdx];
        if (Math.hypot(w.x - pr.x, w.z - pr.z) < 2.2) {
          w.hp -= pr.kind === 'jab' ? 12 : 35;
          emitFx(room, { kind: 'melee_light', x: pr.x, y: pr.y, z: pr.z, color: '#88f8a8' });
          if (w.hp <= 0) room.walls.splice(wIdx, 1);
          hit = true;
          break;
        }
      }
    }

    if (hit || pr.ttl <= 0) room.projectiles.splice(i, 1);
  }

  // Rayo dócil (strictly aimed at opponent's spot — max -5 direct hit!)
  for (let i = room.clouds.length - 1; i >= 0; i--) {
    const cl = room.clouds[i];
    cl.ttl -= DT;
    cl.strikeAt -= DT;
    if (!cl.struck && cl.strikeAt <= 0) {
      cl.struck = true;
      emitFx(room, { kind: 'lightning_strike', x: cl.x, y: ISLAND_TOP_Y, z: cl.z, color: '#72d3c0' });
      for (const target of playersList) {
        if (target.id === cl.casterId || !target.alive || target.shieldTimer > 0) continue;
        const d = Math.hypot(target.x - cl.x, target.z - cl.z);
        if (d < 4.0) {
          const directness = Math.max(0.45, 1 - d / 4.0);
          const onFloor = target.y <= getFloorY(target.x, target.z, room.islandScale) + 0.25;
          applyDamage(room, target, (onFloor ? 5.0 : 3.2) * directness, cl.casterId);
          target.slowTimer = Math.max(target.slowTimer, 4.0);
          target.vy = 9.5;
          const dx = target.x - cl.x;
          const dz = target.z - cl.z;
          const dist = Math.hypot(dx, dz) || 1;
          target.vx += (dx / dist) * 11;
          target.vz += (dz / dist) * 11;
        }
      }
    }
    if (cl.ttl <= 0) room.clouds.splice(i, 1);
  }

  // Sudden-death crocodiles
  for (const croc of room.crocodiles) {
    if (croc.biteCooldown > 0) croc.biteCooldown -= DT;
    let nearest = null;
    let bestD = Infinity;
    for (const p of playersList) {
      if (!p.alive || p.shieldTimer > 0) continue;
      const d = Math.hypot(p.x - croc.x, p.z - croc.z);
      if (d < bestD) { bestD = d; nearest = p; }
    }
    if (nearest) {
      const dx = nearest.x - croc.x;
      const dz = nearest.z - croc.z;
      const d = Math.hypot(dx, dz) || 1;
      croc.yaw = Math.atan2(dx, dz);
      croc.x += (dx / d) * 10.5 * DT;
      croc.z += (dz / d) * 10.5 * DT;
      if (d < 2.2 && croc.biteCooldown <= 0) {
        applyDamage(room, nearest, 8.0, null);
        nearest.vx += (dx / d) * 18;
        nearest.vz += (dz / d) * 18;
        nearest.vy = Math.max(nearest.vy, 7.5);
        emitFx(room, { kind: 'melee_heavy', x: nearest.x, y: nearest.y + 1.2, z: nearest.z, color: '#f46e78', targetId: nearest.id });
        croc.biteCooldown = 1.1;
      }
    }
  }

  checkRoundEnd(room);

  // Broadcast live snapshot (roundTimer hidden)
  io.to(room.code).emit('game_state', {
    isLocal: room.isLocal,
    suddenDeath: room.suddenDeath,
    islandScale: room.islandScale,
    players: playersList.map((p) => {
      let canInteract = false;
      if (p.alive && p.shieldTimer <= 0) {
        if (!p.basicPower && room.basicUnlocked && room.pickups.some((pk) => pk.ready && Math.hypot(pk.x - p.x, pk.z - p.z) < 3.8)) {
          canInteract = true;
        } else if (!p.challengePower && room.challengeUnlocked && room.landmarks.some((lm) => lm.ready && !lm.inUseBy && Math.hypot(lm.x - p.x, lm.z - p.z) < 4.2)) {
          canInteract = true;
        }
      }
      return {
        id: p.id,
        nickname: p.nickname,
        color: p.color,
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        speed: Math.hypot(p.vx, p.vz),
        grounded: p.y <= getFloorY(p.x, p.z, room.islandScale) + 0.14,
        waterSubmerge: getWaterSubmergeFraction(p.x, p.z, p.y, room.islandScale),
        hp: p.hp,
        alive: p.alive,
        crouching: p.crouching,
        punchAnim: p.punchAnim,
        punchSide: p.punchSide,
        shieldTimer: p.shieldTimer,
        shieldMaxTimer: p.shieldMaxTimer || 0,
        basicPower: p.basicPower,
        challengePower: p.challengePower,
        eyeBombHolder: p.eyeBombHolder,
        eyeBombFuse: p.eyeBombFuse,
        slowTimer: p.slowTimer,
        dashCharge: p.dashCharge ?? 3.0,
        dashMax: 3.0,
        dashing: Boolean(p.dashActive),
        hitFlash: p.hitFlashTimer > 0,
        canInteract,
      };
    }),
    pickups: room.pickups,
    landmarks: room.landmarks,
    traps: room.traps,
    walls: room.walls,
    projectiles: room.projectiles,
    crocodiles: room.crocodiles,
    clouds: room.clouds,
  });
}

setInterval(() => {
  for (const room of rooms.values()) {
    tickRoom(room);
  }
}, 1000 / TICK_RATE);

// ============================================================================
// Socket.IO Handlers
// ============================================================================
io.on('connection', (socket) => {
  let currentRoom = null;
  let isDisplayHost = false;

  function joinRoomAsPlayer(room, nickname, isController = false) {
    if (room.players.size >= MAX_PLAYERS) {
      socket.emit('error_msg', `La sala está llena (máximo ${MAX_PLAYERS} jugadores).`);
      return;
    }
    if (room.phase !== 'lobby') {
      socket.emit('error_msg', 'La partida ya está en curso en esta sala.');
      return;
    }
    const usedColors = new Set(Array.from(room.players.values()).map((p) => p.color));
    const defaultColor = PLAYER_COLORS.find((c) => !usedColors.has(c)) || PLAYER_COLORS[0];

    const player = {
      id: socket.id,
      nickname: (nickname || 'Dummy').trim().slice(0, 18) || 'Dummy',
      color: defaultColor,
      wins: 0,
      micEnabled: false,
      isController,
      x: 0, y: ISLAND_TOP_Y, z: 0,
      vx: 0, vy: 0, vz: 0,
      yaw: 0, hp: 100, alive: true,
      crouching: false,
      basicPower: null,
      challengePower: null,
      shieldTimer: 0,
      shieldMaxTimer: 0,
      challenge: null,
      slowTimer: 0,
      punchCooldown: 0,
      punchAnim: 0,
      punchSide: 1,
      eyeBombHolder: false,
      eyeBombFuse: 0,
      dashCharge: 3.0,
      dashActive: false,
      dashFxTimer: 0,
      hitFlashTimer: 0,
      input: {
        w: false, a: false, s: false, d: false,
        joyX: 0, joyZ: 0, useJoy: false,
        jump: false, crouch: false, dash: false, yaw: 0,
      },
    };

    room.players.set(socket.id, player);
    if (!room.hostId) room.hostId = socket.id;
    currentRoom = room;
    isDisplayHost = false;
    socket.join(room.code);
    socket.emit('joined_room', { playerId: socket.id, isDisplayHost: false, room: serializeLobby(room) });
    emitLobby(room);
  }

  function leaveCurrentRoom() {
    if (!currentRoom) return;
    const room = currentRoom;
    socket.leave(room.code);
    currentRoom = null;

    if (isDisplayHost) {
      isDisplayHost = false;
      // Local TV screen closed -> notify controllers and tear down local room
      io.to(room.code).emit('error_msg', 'La pantalla principal cerró la sala local.');
      io.to(room.code).emit('left_room');
      rooms.delete(room.code);
      return;
    }

    const player = room.players.get(socket.id);
    if (player && player.challenge) {
      const lm = room.landmarks.find((l) => l.id === player.challenge.landmarkId);
      if (lm) lm.inUseBy = null;
    }
    room.players.delete(socket.id);

    if (room.players.size === 0 && !room.isLocal) {
      rooms.delete(room.code);
      return;
    }
    if (!room.isLocal && room.hostId === socket.id) {
      room.hostId = room.players.keys().next().value;
    }
    if (room.phase === 'playing') {
      checkRoundEnd(room);
    }
    emitLobby(room);
  }

  // LOCAL MODE: Main PC/TV creates a Local Display Room (phones join as controllers!)
  socket.on('create_local_room', ({ roundsToWin } = {}) => {
    leaveCurrentRoom();
    const room = createRoom({ isLocal: true, isPublic: false, hostId: socket.id, roundsToWin: roundsToWin || 3 });
    currentRoom = room;
    isDisplayHost = true;
    socket.join(room.code);
    socket.emit('joined_room', { playerId: socket.id, isDisplayHost: true, room: serializeLobby(room) });
    emitLobby(room);
  });

  // LOCAL MODE: Phone joins an existing Local Room as a wireless controller
  socket.on('join_local_controller', ({ nickname, code }) => {
    leaveCurrentRoom();
    const clean = String(code || '').trim().toUpperCase();
    const room = rooms.get(clean);
    if (!room || !room.isLocal) {
      socket.emit('error_msg', `No se encontró la sala local "${clean}".`);
      return;
    }
    joinRoomAsPlayer(room, nickname, true);
  });

  // ONLINE MODE (Among Us style)
  socket.on('create_private_room', ({ nickname, roundsToWin }) => {
    leaveCurrentRoom();
    const room = createRoom({ isPublic: false, isLocal: false, hostId: socket.id, roundsToWin });
    joinRoomAsPlayer(room, nickname, false);
  });

  socket.on('join_private_room', ({ nickname, code }) => {
    leaveCurrentRoom();
    const clean = String(code || '').trim().toUpperCase();
    const room = rooms.get(clean);
    if (!room) {
      socket.emit('error_msg', `No se encontró la sala "${clean}".`);
      return;
    }
    if (room.isLocal) {
      socket.emit('error_msg', `Esa es una sala LOCAL. Únete desde tu celular en /play con el código ${clean}.`);
      return;
    }
    joinRoomAsPlayer(room, nickname, false);
  });

  socket.on('join_public_room', ({ nickname, desiredPlayers }) => {
    leaveCurrentRoom();
    const desired = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, Number(desiredPlayers) || 4));
    let target = null;
    for (const room of rooms.values()) {
      if (room.isPublic && !room.isLocal && room.phase === 'lobby' && room.desiredPlayers === desired && room.players.size < desired) {
        target = room;
        break;
      }
    }
    if (!target) {
      target = createRoom({ isPublic: true, isLocal: false, desiredPlayers: desired, roundsToWin: 3 });
    }
    joinRoomAsPlayer(target, nickname, false);
  });

  socket.on('leave_room', () => {
    leaveCurrentRoom();
    socket.emit('left_room');
  });

  socket.on('select_color', ({ color }) => {
    if (!currentRoom || currentRoom.phase !== 'lobby') return;
    const p = currentRoom.players.get(socket.id);
    if (!p || !PLAYER_COLORS.includes(color)) return;
    if (p.color === color) return;
    for (const other of currentRoom.players.values()) {
      if (other.id !== socket.id && other.color === color) {
        socket.emit('error_msg', 'Ese color ya fue elegido por otro jugador.');
        return;
      }
    }
    p.color = color;
    emitLobby(currentRoom);
  });

  socket.on('toggle_mic', ({ enabled }) => {
    if (!currentRoom) return;
    const p = currentRoom.players.get(socket.id);
    if (!p) return;
    p.micEnabled = Boolean(enabled);
    emitLobby(currentRoom);
  });

  socket.on('update_room_rules', ({ roundsToWin, excludedPowers }) => {
    if (!currentRoom || currentRoom.hostId !== socket.id || currentRoom.phase !== 'lobby') return;
    if (roundsToWin !== undefined) {
      currentRoom.roundsToWin = Math.min(10, Math.max(1, Number(roundsToWin) || 5));
    }
    if (Array.isArray(excludedPowers)) {
      currentRoom.excludedPowers = excludedPowers.filter((k) => ALL_POWER_KEYS.includes(k));
    }
    emitLobby(currentRoom);
  });

  socket.on('lobby_chat', ({ text }) => {
    if (!currentRoom) return;
    const p = currentRoom.players.get(socket.id);
    const clean = String(text || '').trim().slice(0, 200);
    if (!p || !clean) return;
    currentRoom.chat.push({
      id: nextId('msg'),
      sender: p.nickname,
      color: p.color,
      text: clean,
    });
    if (currentRoom.chat.length > 60) currentRoom.chat.shift();
    emitLobby(currentRoom);
  });

  socket.on('start_match', () => {
    if (!currentRoom || currentRoom.phase !== 'lobby') return;
    if (!currentRoom.isPublic && currentRoom.hostId !== socket.id) return;
    if (currentRoom.players.size < MIN_PLAYERS) {
      socket.emit('error_msg', 'Se necesitan al menos 2 jugadores para iniciar.');
      return;
    }
    for (const p of currentRoom.players.values()) p.wins = 0;
    currentRoom.roundNumber = 0;
    startRound(currentRoom);
  });

  socket.on('return_to_lobby', () => {
    if (!currentRoom || currentRoom.phase !== 'match_end') return;
    currentRoom.phase = 'lobby';
    for (const p of currentRoom.players.values()) p.wins = 0;
    currentRoom.roundNumber = 0;
    if (currentRoom.isPublic) currentRoom.publicWaitRemaining = PUBLIC_WAIT_SEC;
    emitLobby(currentRoom);
  });

  // Live gameplay controls (supports keyboard+mouse Online AND analog phone joystick Local)
  socket.on('player_input', (inp) => {
    if (!currentRoom || currentRoom.phase !== 'playing') return;
    const p = currentRoom.players.get(socket.id);
    if (!p || !p.alive) return;
    p.input = {
      w: Boolean(inp.w),
      a: Boolean(inp.a),
      s: Boolean(inp.s),
      d: Boolean(inp.d),
      useJoy: Boolean(inp.useJoy),
      joyX: Number.isFinite(inp.joyX) ? inp.joyX : 0,
      joyZ: Number.isFinite(inp.joyZ) ? inp.joyZ : 0,
      jump: Boolean(inp.jump),
      crouch: Boolean(inp.crouch),
      dash: Boolean(inp.dash),
      yaw: Number.isFinite(inp.yaw) ? inp.yaw : p.yaw,
    };
  });

  socket.on('player_melee', ({ side }) => {
    if (!currentRoom || currentRoom.phase !== 'playing') return;
    const p = currentRoom.players.get(socket.id);
    if (p) handleMelee(currentRoom, p, side);
  });

  socket.on('player_interact', () => {
    if (!currentRoom || currentRoom.phase !== 'playing') return;
    const p = currentRoom.players.get(socket.id);
    if (p) handleInteract(currentRoom, p, socket);
  });

  socket.on('player_use_basic', () => {
    if (!currentRoom || currentRoom.phase !== 'playing') return;
    const p = currentRoom.players.get(socket.id);
    if (p) useBasicPower(currentRoom, p, socket);
  });

  socket.on('player_use_challenge', () => {
    if (!currentRoom || currentRoom.phase !== 'playing') return;
    const p = currentRoom.players.get(socket.id);
    if (p) useChallengePower(currentRoom, p);
  });

  socket.on('challenge_submit', ({ success }) => {
    if (!currentRoom || currentRoom.phase !== 'playing') return;
    const p = currentRoom.players.get(socket.id);
    if (!p || !p.challenge) return;

    const lmIdx = currentRoom.landmarks.findIndex((l) => l.id === p.challenge.landmarkId);
    if (lmIdx !== -1) currentRoom.landmarks.splice(lmIdx, 1);

    p.challenge = null;
    p.shieldTimer = 0;
    p.shieldMaxTimer = 0;

    if (success) {
      const cKeys = availableChallengeKeys(currentRoom);
      if (cKeys.length > 0) {
        const picked = cKeys[Math.floor(Math.random() * cKeys.length)];
        const maxUses = CHALLENGE_POWERS[picked].uses;
        p.challengePower = { key: picked, uses: maxUses, maxUses };
      }
    }
    // Spawn a charging replacement landmark right away so powers regenerate visibly!
    spawnLandmark(currentRoom, 4.5 + Math.random() * 2.0);
  });

  socket.on('rtc_signal', ({ to, data }) => {
    if (!currentRoom || !to) return;
    if (currentRoom.players.has(to)) {
      io.to(to).emit('rtc_signal', { from: socket.id, data });
    }
  });

  socket.on('disconnect', () => {
    leaveCurrentRoom();
  });
});

server.listen(PORT, '0.0.0.0', () => {
  const ip = getLanAddress();
  console.log(`Last Dummy Standing escuchando en http://localhost:${PORT} (LAN: http://${ip}:${PORT})`);
});

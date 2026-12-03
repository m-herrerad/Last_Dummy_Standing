import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const socket = io();

// ============================================================================
// Constants & Shared Metadata (Last Dummy Standing — up to 10 players)
// ============================================================================
const PLAYER_COLORS = [
  '#f0508a', '#6d4ae6', '#66e1a7', '#f4a867', '#7ec7cf',
  '#c228e6', '#cde888', '#85b1d8', '#f46e78', '#e6cd76',
];

const POWER_LABELS = {
  rayo_docil: 'Rayo dócil',
  salto_hueco: 'Salto y hueco',
  mina: 'Mina',
  espinas: 'Espinas',
  eye_bomb: 'Eye Bomb',
  cubo_slime: 'Cubo de Slime',
  planta_carnivora: 'Planta carnívora',
};

const POWER_MAX_USES = {
  rayo_docil: 3,
  salto_hueco: 1,
  mina: 1,
  espinas: 1,
  eye_bomb: 5,
  cubo_slime: 5,
  planta_carnivora: 5,
};

// Símbolos SVG propios para cada poder (HUD hexagonal + selector de exclusión)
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

function stripAuroraAccents(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[¡¿]/g, '')
    .toUpperCase();
}

const POWER_CATALOG = [
  {
    key: 'rayo_docil',
    name: 'RAYO DOCIL',
    kind: 'basic',
    asset: 'Poder_Rayo_Docil',
    desc: '3 usos · Apunta a otro jugador para lanzarle un rayo eléctrico desde una nube (máx. -5).',
  },
  {
    key: 'salto_hueco',
    name: 'SALTO Y HUECO',
    kind: 'basic',
    asset: 'Trampa_Crater_Salto_Hueco',
    desc: '1 uso · Gran salto que deja un cráter tóxico resbaloso por 30 s.',
  },
  {
    key: 'mina',
    name: 'MINA',
    kind: 'basic',
    asset: 'Poder_Mina_Item',
    desc: '1 uso · Se camufla en el suelo 30 s; empuja, daña (máx. -5) y ralentiza.',
  },
  {
    key: 'espinas',
    name: 'ESPINAS',
    kind: 'basic',
    asset: 'Trampa_Espinas',
    desc: '1 uso · Arbusto plano espinoso activo 30 s que daña por contacto.',
  },
  {
    key: 'eye_bomb',
    name: 'EYE BOMB',
    kind: 'challenge',
    asset: 'Poder_Eye_Bomb',
    desc: '5 usos · Velocidad y siluetas; pásala antes de que explote (máx. -10).',
  },
  {
    key: 'cubo_slime',
    name: 'CUBO DE SLIME',
    kind: 'challenge',
    asset: 'Poder_Cubo_Slime',
    desc: '5 usos · Se expande en un muro bloqueador destruible a golpes.',
  },
  {
    key: 'planta_carnivora',
    name: 'PLANTA CARNIVORA',
    kind: 'challenge',
    asset: 'Poder_Planta_Carnivora',
    desc: '5 usos · Látigo interdimensional que daña (máx. -10) e intercambia posiciones.',
  },
];

// Paleta de color para todos los elementos 3D (líquido tóxico negro intacto)
const PALETTE_3D_MATERIALS = {
  Mat_Isla_Arena_Calida: { color: '#dbbfa7' },
  Mat_Isla_Tierra_Terracota: { color: '#e4a7b2' },
  Mat_Roca_Normal_Calida: { color: '#869bd9' },
  Mat_Roca_Desafio_Base: { color: '#7463e2' },
  Mat_Brillo_Desafio_Dorado: { color: '#cbfba7', emissive: '#cbfba7', emissiveIntensity: 0.9 },
  Mat_Vegetacion_Verde_Calido: { color: '#66e1a7' },
  Mat_Cactus_Verde_Oliva: { color: '#88f8a8', emissive: '#66e1a7', emissiveIntensity: 0.25 },
  Mat_Flor_Petalo_Brillante: { color: '#f0508a', emissive: '#e43997', emissiveIntensity: 0.45 },
  Mat_Flor_Centro_Luminoso: { color: '#e6cd76', emissive: '#e6cd76', emissiveIntensity: 0.85 },
  Mat_Cocodrilo_Piel_Verde: { color: '#66e1a7' },
  Mat_Cocodrilo_Panza_Crema: { color: '#cbfba7' },
  Mat_Cocodrilo_Ojo_Amarillo: { color: '#f4a867', emissive: '#f4a867', emissiveIntensity: 0.65 },
  Mat_EyeBomb_Cuerpo_Gris: { color: '#6d4ae6' },
  Mat_EyeBomb_Capucha_Roja: { color: '#c61c8b' },
  Mat_EyeBomb_Ojo_Naranja: { color: '#f68c6c', emissive: '#f68c6c', emissiveIntensity: 0.85 },
  Mat_EyeBomb_Ojo_Amarillo: { color: '#e6cd76', emissive: '#e6cd76', emissiveIntensity: 1.0 },
  Mat_EyeBomb_Llama: { color: '#f4a867', emissive: '#f4a867', emissiveIntensity: 1.2 },
  Mat_Slime_Verde_Lima: { color: '#97f897', emissive: '#88f8a8', emissiveIntensity: 0.15 },
  Mat_Slime_Ojos: { color: '#6d4ae6' },
  Mat_Planta_Azul_Toxico: { color: '#7ec7cf', emissive: '#72d3c0', emissiveIntensity: 0.45 },
  Mat_Planta_Tallo_Cian: { color: '#8087db' },
  Mat_Planta_Boca_Oscura: { color: '#6d4ae6' },
  Mat_Planta_Dientes_Brillo: { color: '#cbfba7', emissive: '#cbfba7', emissiveIntensity: 0.6 },
  Mat_Rayo_Azul_Electrico: { color: '#72d3c0', emissive: '#7ec7cf', emissiveIntensity: 0.95 },
  Mat_Nube_Tormenta_Gris: { color: '#869bd9' },
  Mat_Crater_Tierra_Borde: { color: '#e4a7b2' },
  Mat_Crater_Pared_Resbalosa: { color: '#6d4ae6' },
  Mat_Crater_Fondo_Toxico: { color: '#88f8a8', emissive: '#66e1a7', emissiveIntensity: 0.45 },
  Mat_Mina_Rosado_Neon: { color: '#e43997', emissive: '#f0508a', emissiveIntensity: 0.6 },
  Mat_Mina_Centro_Brillo: { color: '#df90c3', emissive: '#d975d2', emissiveIntensity: 1.0 },
  Mat_Espinas_Ramas_Oscuras: { color: '#7463e2' },
  Mat_Espinas_Puntas: { color: '#e43997' },
  Mat_Escudo_Esferico_Energia: { color: '#7ec7cf', emissive: '#72d3c0', emissiveIntensity: 0.4 },
  Mat_Jaula_Estructura: { color: '#7976de' },
  Mat_Blanco_Rojo: { color: '#f0508a' },
  Mat_Blanco_Crema: { color: '#ffffff' },
  Mat_Blanco_Centro_Brillo: { color: '#e6cd76', emissive: '#e6cd76', emissiveIntensity: 0.85 },
};

const ASSET_FILES = [
  'Escenario_Isla',
  'Liquido_Toxico_Petroleo',
  'Personaje_Jugador',
  'Cocodrilo_Muerte_Subita',
  'Roca_Normal',
  'Roca_Desafio_Brillante',
  'Flor_Desafio_Brillante',
  'Cactus_Desafio_Brillante',
  'Poder_Eye_Bomb',
  'Poder_Cubo_Slime',
  'Muro_Cubo_Slime',
  'Poder_Planta_Carnivora',
  'Poder_Rayo_Docil',
  'Nube_Rayo_Docil',
  'Trampa_Crater_Salto_Hueco',
  'Poder_Mina_Item',
  'Trampa_Mina_Camuflada',
  'Trampa_Espinas',
  'Escudo_Esferico_Desafio',
  'Jaula_Desafio_Blancos',
];

const ISLAND_TOP_Y = 1.2;
const ARENA_SCALE_X = 1.28;
const ARENA_SCALE_Z = 1.55;
const PLAYER_MODEL_SCALE = 1.85;

// ============================================================================
// App State
// ============================================================================
let myId = null;
let isDisplayHost = false;
let roomState = null;
let gameState = null;
let mode = 'splash'; // splash | modes | howto | local_lobby | online_menu | lobby | playing | round_end | match_end
let lanControllerBaseUrl = `${window.location.origin}/play`;

const keys = { w: false, a: false, s: false, d: false, jump: false, crouch: false, dash: false };
let lastWTapMs = 0;
let camYaw = 0;
let camShake = 0;
let activeChallenge = null;
let challengeInterval = null;
let cageAnimInterval = null;
let challengeTimeouts = [];
let wordleKeyHandler = null;
let waitBarInterval = null;

// Optional WebRTC Voice Chat (Online mode)
let localStream = null;
const peerConnections = new Map();
const remoteAudios = new Map();

// On Render/public domains always keep window.location.origin/play; only use LAN IP on localhost!
const isLocalDevHost = ['localhost', '127.0.0.1', '::1', ''].includes(window.location.hostname);
if (isLocalDevHost) {
  fetch('/api/network-info')
    .then((r) => r.json())
    .then((info) => {
      if (info?.controllerUrl) lanControllerBaseUrl = info.controllerUrl;
    })
    .catch(() => {});
}

// ============================================================================
// DOM References
// ============================================================================
const canvas = document.getElementById('scene-canvas');
const toastEl = document.getElementById('toast');

const screens = {
  splash: document.getElementById('screen-splash'),
  modes: document.getElementById('screen-modes'),
  howto: document.getElementById('screen-howto'),
  local_lobby: document.getElementById('screen-local-lobby'),
  online_menu: document.getElementById('screen-online-menu'),
  lobby: document.getElementById('screen-lobby'),
  hud: document.getElementById('hud-game'),
  scoreboard: document.getElementById('screen-scoreboard'),
  victory: document.getElementById('screen-victory'),
};

const howtoSteps = [
  document.getElementById('howto-step-1'),
  document.getElementById('howto-step-2'),
  document.getElementById('howto-step-3'),
];

const inputNickname = document.getElementById('input-nickname');
const inputRounds = document.getElementById('input-rounds');
const inputRoomCode = document.getElementById('input-room-code');
const selectPublicSize = document.getElementById('select-public-size');

// Local lobby refs
const localRoomCodeEl = document.getElementById('local-room-code');
const localControllerUrlEl = document.getElementById('local-controller-url');
const localPlayerCountEl = document.getElementById('local-player-count');
const localPlayersListEl = document.getElementById('local-players-list');
const localRoundsInput = document.getElementById('local-rounds-input');
const localExcludeList = document.getElementById('local-exclude-list');
const localStatusText = document.getElementById('local-status-text');
const btnLocalStart = document.getElementById('btn-local-start');

// Online lobby refs
const lobbyTitle = document.getElementById('lobby-title');
const lobbyCode = document.getElementById('lobby-code');
const lobbyWaitTimer = document.getElementById('lobby-wait-timer');
const lobbyPlayerCount = document.getElementById('lobby-player-count');
const lobbyPlayersEl = document.getElementById('lobby-players');
const colorPickerEl = document.getElementById('color-picker');
const toggleMicEl = document.getElementById('toggle-mic');
const hostRulesBox = document.getElementById('host-rules-box');
const lobbyRoundsInput = document.getElementById('lobby-rounds');
const excludePowersList = document.getElementById('exclude-powers-list');
const chatMessagesEl = document.getElementById('chat-messages');
const chatForm = document.getElementById('chat-form');
const chatInput = document.getElementById('chat-input');
const lobbyStatusText = document.getElementById('lobby-status-text');
const btnStartMatch = document.getElementById('btn-start-match');

// HUD refs
const hudPersonalStats = document.getElementById('hud-personal-stats');
const hudHpFill = document.getElementById('hud-hp-fill');
const slotDashEl = document.getElementById('slot-dash');
const slotDashFill = document.getElementById('slot-dash-fill');
const slotDashIcon = document.getElementById('slot-dash-icon');
if (slotDashIcon) slotDashIcon.innerHTML = DASH_ICON;
const slotBasicEl = document.getElementById('slot-basic');
const slotBasicFill = document.getElementById('slot-basic-fill');
const slotBasicIcon = document.getElementById('slot-basic-icon');
const slotChallengeEl = document.getElementById('slot-challenge');
const slotChallengeFill = document.getElementById('slot-challenge-fill');
const slotChallengeIcon = document.getElementById('slot-challenge-icon');
const hudStatusPills = document.getElementById('hud-status-pills');
const hudSuddenDeath = document.getElementById('hud-sudden-death');
const hudAliveNum = document.getElementById('hud-alive-num');
const interactPrompt = document.getElementById('interact-prompt');
const spectatorBanner = document.getElementById('spectator-banner');
const challengeModal = document.getElementById('challenge-modal');
const challengeTitle = document.getElementById('challenge-title');
const challengeTimerFill = document.getElementById('challenge-timer-fill');
const challengeBody = document.getElementById('challenge-body');

// ============================================================================
// Three.js Scene Setup
// ============================================================================
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;

const scene = new THREE.Scene();
scene.background = new THREE.Color('#0a0912');
scene.fog = new THREE.Fog('#0a0912', 240, 520);

const camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.2, 650);
camera.position.set(0, 16, 26);

const orbitControls = new OrbitControls(camera, renderer.domElement);
orbitControls.enableDamping = true;
orbitControls.dampingFactor = 0.06;
orbitControls.autoRotate = true;
orbitControls.autoRotateSpeed = 0.65;
orbitControls.maxPolarAngle = Math.PI * 0.47;
orbitControls.minDistance = 6;
orbitControls.maxDistance = 160;
orbitControls.target.set(0, 2.2, 0);

// Dynamic MageQuit-style zoomed arena camera + mouse raycasting
const raycaster = new THREE.Raycaster();
const mouseNdc = new THREE.Vector2(0, 0);
const aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), -ISLAND_TOP_Y);
const aimHitPoint = new THREE.Vector3();
const arenaCamTarget = new THREE.Vector3(0, ISLAND_TOP_Y, 1.5);
const desiredCamPos = new THREE.Vector3();
const desiredLookTarget = new THREE.Vector3();
let hasMouseAim = false;

function positionArenaCamera(dt = 0.016, instant = false) {
  const aspect = Math.max(0.5, window.innerWidth / window.innerHeight);
  const tanHalf = Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5));
  const islandScale =
    (mode === 'playing' || mode === 'round_end') && gameState ? gameState.islandScale : 1.0;

  const baseHalfX = Math.max(24, 46 * islandScale);
  const baseHalfZ = Math.max(20, 38 * islandScale);
  let minX = -baseHalfX;
  let maxX = baseHalfX;
  let minZ = -baseHalfZ;
  let maxZ = baseHalfZ;

  if ((mode === 'playing' || mode === 'round_end') && gameState) {
    const pad = 10.5;
    for (const p of gameState.players) {
      if (!p.alive) continue;
      const g = entityMaps.players.get(p.id);
      const px = g ? g.position.x : p.x;
      const pz = g ? g.position.z : p.z;
      if (px - pad < minX) minX = px - pad;
      if (px + pad > maxX) maxX = px + pad;
      if (pz - pad < minZ) minZ = pz - pad;
      if (pz + pad > maxZ) maxZ = pz + pad;
    }
  }

  const centerX = (minX + maxX) * 0.5;
  const centerZ = (minZ + maxZ) * 0.5;
  const halfX = (maxX - minX) * 0.5;
  const halfZ = (maxZ - minZ) * 0.5;

  const distV = (halfZ * 0.90) / tanHalf;
  const distH = halfX / (tanHalf * aspect);
  const dist = Math.max(distV, distH);

  desiredLookTarget.set(centerX, ISLAND_TOP_Y, centerZ + 1.5);
  desiredCamPos.set(centerX, dist * 0.89, centerZ + dist * 0.45);

  if (instant) {
    arenaCamTarget.copy(desiredLookTarget);
    camera.position.copy(desiredCamPos);
  } else {
    const smooth = Math.min(1, dt * 4.5);
    arenaCamTarget.lerp(desiredLookTarget, smooth);
    camera.position.lerp(desiredCamPos, smooth);
  }
  camera.lookAt(arenaCamTarget);
}

// 3D aim arrow + ground ring in the player's own dummy color (with crisp dark halo for readability!)
function createAimRing(colorHex = '#88f8a8') {
  const grp = new THREE.Group();

  const outlineRingGeo = new THREE.RingGeometry(1.06, 1.56, 32);
  outlineRingGeo.rotateX(-Math.PI / 2);
  const outlineRing = new THREE.Mesh(
    outlineRingGeo,
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false })
  );
  outlineRing.position.y = 0.01;
  outlineRing.renderOrder = 3;
  grp.add(outlineRing);

  const ringGeo = new THREE.RingGeometry(1.16, 1.46, 32);
  ringGeo.rotateX(-Math.PI / 2);
  const ringMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const ringMesh = new THREE.Mesh(ringGeo, ringMat);
  ringMesh.position.y = 0.03;
  ringMesh.renderOrder = 4;
  grp.add(ringMesh);

  const makeArrowGeo = (scale = 1) => {
    const s = new THREE.Shape();
    s.moveTo(0, 1.75 * scale);
    s.lineTo(-1.05 * scale, 0);
    s.lineTo(0, 0.36 * scale);
    s.lineTo(1.05 * scale, 0);
    s.closePath();
    const g = new THREE.ShapeGeometry(s);
    g.rotateX(Math.PI / 2);
    return g;
  };

  const arrowOutline = new THREE.Mesh(
    makeArrowGeo(1.16),
    new THREE.MeshBasicMaterial({ color: '#000000', transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false })
  );
  arrowOutline.position.set(0, 0.03, 1.76);
  arrowOutline.renderOrder = 4;
  grp.add(arrowOutline);

  const arrowMat = new THREE.MeshBasicMaterial({
    color: colorHex,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const arrowMesh = new THREE.Mesh(makeArrowGeo(1.0), arrowMat);
  arrowMesh.position.set(0, 0.06, 1.84);
  arrowMesh.renderOrder = 5;
  grp.add(arrowMesh);

  grp.userData.colorMats = [ringMat, arrowMat];
  grp.userData.colorHex = colorHex;
  return grp;
}

function setAimRingColor(grp, colorHex) {
  if (!grp || grp.userData.colorHex === colorHex) return;
  grp.userData.colorHex = colorHex;
  (grp.userData.colorMats || []).forEach((m) => m.color.set(colorHex));
}

const localAimGroup = createAimRing('#f0508a');
localAimGroup.visible = false;
scene.add(localAimGroup);

// Lighting
scene.add(new THREE.HemisphereLight(0xf6d8ef, 0x3b2d54, 1.2));
const sunLight = new THREE.DirectionalLight(0xffdcb8, 1.95);
sunLight.position.set(45, 55, 32);
scene.add(sunLight);
const fillLight = new THREE.DirectionalLight(0x88d8f8, 0.85);
fillLight.position.set(-40, 28, -35);
scene.add(fillLight);

// Scene containers
const arenaGroup = new THREE.Group();
scene.add(arenaGroup);
const showcaseGroup = new THREE.Group();
scene.add(showcaseGroup);
const matchGroup = new THREE.Group();
scene.add(matchGroup);
const fxGroup = new THREE.Group();
scene.add(fxGroup);

// ============================================================================
// Combat Feedback & VFX Engine (MageQuit-style explosions, hits, lightning, recoil)
// ============================================================================
const activeFxItems = [];
const fxSparkGeo = new THREE.OctahedronGeometry(0.28, 0);
const fxSphereGeo = new THREE.SphereGeometry(1, 18, 14);
const fxRingGeo = new THREE.RingGeometry(0.65, 1.0, 28);
fxRingGeo.rotateX(-Math.PI / 2);
const fxBoltGeo = new THREE.CylinderGeometry(0.22, 0.42, 6.4, 8);

function clearCombatFx() {
  for (const it of activeFxItems) {
    fxGroup.remove(it.mesh);
    if (it.mesh.material) it.mesh.material.dispose();
  }
  activeFxItems.length = 0;
  camShake = 0;
}

function addFxRing(x, y, z, color, startScale, endScale, life = 0.42) {
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(fxRingGeo, mat);
  mesh.position.set(x, y, z);
  mesh.scale.setScalar(startScale);
  mesh.renderOrder = 8;
  fxGroup.add(mesh);
  activeFxItems.push({ kind: 'ring', mesh, age: 0, life, s0: startScale, s1: endScale });
}

function addFxSphere(x, y, z, color, startScale, endScale, life = 0.45) {
  const mat = new THREE.MeshBasicMaterial({
    color,
    transparent: true,
    opacity: 0.88,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const mesh = new THREE.Mesh(fxSphereGeo, mat);
  mesh.position.set(x, y, z);
  mesh.scale.setScalar(startScale);
  mesh.renderOrder = 9;
  fxGroup.add(mesh);
  activeFxItems.push({ kind: 'sphere', mesh, age: 0, life, s0: startScale, s1: endScale });
}

function addFxSparks(x, y, z, colors, count, speedMin, speedMax, upMin, upMax, life = 0.55) {
  for (let i = 0; i < count; i++) {
    const col = colors[i % colors.length];
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      transparent: true,
      opacity: 1.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const mesh = new THREE.Mesh(fxSparkGeo, mat);
    mesh.position.set(x, y, z);
    const ang = Math.random() * Math.PI * 2;
    const spd = speedMin + Math.random() * (speedMax - speedMin);
    const vy = upMin + Math.random() * (upMax - upMin);
    const sc = 0.7 + Math.random() * 0.9;
    mesh.scale.setScalar(sc);
    mesh.renderOrder = 9;
    fxGroup.add(mesh);
    activeFxItems.push({
      kind: 'spark',
      mesh,
      vx: Math.cos(ang) * spd,
      vy,
      vz: Math.sin(ang) * spd,
      age: 0,
      life: life * (0.7 + Math.random() * 0.5),
      baseScale: sc,
    });
  }
}

function spawnCombatFx(fx) {
  if (!fx) return;
  const x = fx.x || 0;
  const y = fx.y ?? ISLAND_TOP_Y + 0.5;
  const z = fx.z || 0;

  if (fx.targetId) {
    const rig = entityMaps.players.get(fx.targetId)?.getObjectByName('body')?.userData?.rig;
    if (rig) rig.hitRecoil = fx.kind === 'melee_light' ? 0.16 : 0.32;
  }

  if (fx.kind === 'mine_boom') {
    addFxSphere(x, y + 0.5, z, '#ff5c96', 0.6, 5.2, 0.48);
    addFxSphere(x, y + 0.4, z, '#ffe07a', 0.4, 3.2, 0.34);
    addFxRing(x, ISLAND_TOP_Y + 0.16, z, '#f25e8b', 0.8, 6.4, 0.52);
    addFxRing(x, ISLAND_TOP_Y + 0.18, z, '#e6cd76', 0.5, 4.5, 0.38);
    addFxSparks(x, y + 0.6, z, ['#f25e8b', '#e6cd76', '#ffffff', '#f4a867'], 24, 9, 24, 8, 19, 0.72);
    camShake = Math.max(camShake, 0.95);
  } else if (fx.kind === 'eyebomb_boom') {
    addFxSphere(x, y + 0.6, z, '#f4a867', 0.8, 6.2, 0.52);
    addFxSphere(x, y + 0.6, z, '#f0508a', 0.5, 4.0, 0.38);
    addFxRing(x, ISLAND_TOP_Y + 0.16, z, '#f4a867', 1.0, 7.4, 0.56);
    addFxRing(x, ISLAND_TOP_Y + 0.18, z, '#ffffff', 0.6, 5.2, 0.4);
    addFxSparks(x, y + 0.8, z, ['#f4a867', '#e6cd76', '#f0508a', '#ffffff'], 28, 10, 26, 9, 21, 0.78);
    camShake = Math.max(camShake, 1.15);
  } else if (fx.kind === 'lightning_strike') {
    const mat = new THREE.MeshBasicMaterial({
      color: '#a8fff4',
      transparent: true,
      opacity: 0.96,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const bolt = new THREE.Mesh(fxBoltGeo, mat);
    bolt.position.set(x, y + 3.2, z);
    bolt.renderOrder = 10;
    fxGroup.add(bolt);
    activeFxItems.push({ kind: 'sphere', mesh: bolt, age: 0, life: 0.34, s0: 1.0, s1: 0.25 });
    addFxRing(x, ISLAND_TOP_Y + 0.18, z, '#72d3c0', 0.6, 4.8, 0.45);
    addFxSparks(x, y + 0.8, z, ['#72d3c0', '#ffffff', '#88f8a8'], 18, 7, 18, 5, 14, 0.55);
    camShake = Math.max(camShake, 0.65);
  } else if (fx.kind === 'melee_heavy') {
    addFxRing(x, y, z, fx.color || '#f25e8b', 0.5, 3.2, 0.34);
    addFxSphere(x, y, z, '#ffffff', 0.3, 1.5, 0.2);
    addFxSparks(x, y, z, [fx.color || '#f25e8b', '#ffffff', '#e6cd76'], 14, 7, 17, 4, 11, 0.46);
    camShake = Math.max(camShake, 0.42);
  } else if (fx.kind === 'melee_light') {
    addFxRing(x, y, z, fx.color || '#7ec7cf', 0.3, 1.8, 0.22);
    addFxSparks(x, y, z, [fx.color || '#7ec7cf', '#ffffff'], 8, 4, 10, 2, 6, 0.32);
    camShake = Math.max(camShake, 0.14);
  } else if (fx.kind === 'planta_swap') {
    addFxRing(x, y - 0.6, z, '#7ec7cf', 0.5, 4.2, 0.44);
    addFxSphere(x, y, z, '#88f8a8', 0.4, 2.6, 0.32);
    addFxSparks(x, y, z, ['#7ec7cf', '#88f8a8', '#8087db'], 16, 6, 15, 5, 14, 0.55);
    camShake = Math.max(camShake, 0.45);
  } else if (fx.kind === 'crater_slam') {
    addFxRing(x, ISLAND_TOP_Y + 0.14, z, '#88f8a8', 1.2, 5.4, 0.48);
    addFxSparks(x, ISLAND_TOP_Y + 0.3, z, ['#88f8a8', '#6d4ae6', '#e4a7b2'], 16, 6, 16, 5, 13, 0.55);
    camShake = Math.max(camShake, 0.42);
  } else if (fx.kind === 'dash_burst') {
    addFxRing(x, Math.max(ISLAND_TOP_Y + 0.14, y - 0.5), z, '#cbfba7', 0.4, 2.0, 0.25);
    addFxSparks(x, y, z, ['#cbfba7', '#88f8a8', fx.color || '#ffffff'], 6, 3, 8, 1, 4, 0.28);
  } else if (fx.kind === 'mine_plant') {
    addFxRing(x, ISLAND_TOP_Y + 0.14, z, '#f25e8b', 0.3, 2.2, 0.32);
  } else if (fx.kind === 'shield_block') {
    addFxRing(x, y, z, '#7ec7cf', 0.4, 2.5, 0.28);
    addFxSparks(x, y, z, ['#7ec7cf', '#ffffff'], 10, 5, 12, 3, 8, 0.35);
  } else if (fx.kind === 'ko_burst') {
    addFxSphere(x, y, z, fx.color || '#f25e8b', 0.5, 4.2, 0.45);
    addFxRing(x, Math.max(ISLAND_TOP_Y + 0.16, y), z, fx.color || '#f25e8b', 0.8, 5.5, 0.5);
    addFxSparks(x, y, z, [fx.color || '#f25e8b', '#ffffff', '#e6cd76'], 24, 8, 22, 8, 18, 0.7);
    camShake = Math.max(camShake, 0.62);
  }
}

function updateCombatFx(dt) {
  if (camShake > 0) camShake = Math.max(0, camShake - dt * 2.8);
  for (let i = activeFxItems.length - 1; i >= 0; i--) {
    const it = activeFxItems[i];
    it.age += dt;
    const t = Math.min(1, it.age / it.life);
    if (it.kind === 'ring' || it.kind === 'sphere') {
      const ease = 1 - Math.pow(1 - t, 3);
      const s = it.s0 + (it.s1 - it.s0) * ease;
      it.mesh.scale.setScalar(s);
      it.mesh.material.opacity = Math.max(0, (1 - t) * 0.9);
    } else if (it.kind === 'spark') {
      it.vy -= 26 * dt;
      it.mesh.position.x += it.vx * dt;
      it.mesh.position.y += it.vy * dt;
      it.mesh.position.z += it.vz * dt;
      it.mesh.rotation.x += dt * 8;
      it.mesh.rotation.y += dt * 10;
      it.mesh.scale.setScalar(it.baseScale * (1 - t * 0.8));
      it.mesh.material.opacity = Math.max(0, 1 - t);
    }
    if (it.age >= it.life) {
      fxGroup.remove(it.mesh);
      if (it.mesh.material) it.mesh.material.dispose();
      activeFxItems.splice(i, 1);
    }
  }
}

let islandMesh = null;
let waterMesh = null;
let waterUniforms = null;
let showcasePlayerMesh = null;
const slowSpinners = [];

// Dark toxic petroleum liquid shader (untouched dark look, now supports up to 10 players!)
function createToxicLiquidMaterial() {
  waterUniforms = {
    uTime: { value: 0 },
    uIslandScale: { value: 1.0 },
    uFogColor: { value: new THREE.Color('#0a0912') },
    uFogNear: { value: 240.0 },
    uFogFar: { value: 520.0 },
    uPlayers: { value: Array.from({ length: 10 }, () => new THREE.Vector4(0, 0, 0, 0)) },
  };

  return new THREE.ShaderMaterial({
    uniforms: waterUniforms,
    vertexShader: `
      uniform float uTime;
      varying vec3 vWorldPos;
      varying float vWaveH;
      void main() {
        vec3 pos = position;
        vec4 worldPos = modelMatrix * vec4(pos, 1.0);
        float topMask = smoothstep(0.08, 0.28, pos.y);
        float w1 = sin(worldPos.x * 0.26 + uTime * 1.45) * cos(worldPos.z * 0.22 - uTime * 1.10);
        float w2 = sin((worldPos.x - worldPos.z) * 0.42 + uTime * 2.05) * 0.45;
        float wave = (w1 + w2) * 0.055 * topMask;
        worldPos.y += wave;
        vWorldPos = worldPos.xyz;
        vWaveH = wave;
        gl_Position = projectionMatrix * viewMatrix * worldPos;
      }
    `,
    fragmentShader: `
      uniform float uTime;
      uniform float uIslandScale;
      uniform vec3 uFogColor;
      uniform float uFogNear;
      uniform float uFogFar;
      uniform vec4 uPlayers[10];
      varying vec3 vWorldPos;
      varying float vWaveH;

      vec2 hash2(vec2 p) {
        p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
        return fract(sin(p) * 43758.5453);
      }

      vec2 voronoi(vec2 x, float t) {
        vec2 n = floor(x);
        vec2 f = fract(x);
        float md1 = 8.0;
        float md2 = 8.0;
        for (int j = -1; j <= 1; j++) {
          for (int i = -1; i <= 1; i++) {
            vec2 g = vec2(float(i), float(j));
            vec2 o = hash2(n + g);
            o = 0.5 + 0.42 * sin(t + 6.2831 * o);
            vec2 r = g + o - f;
            float d = dot(r, r);
            if (d < md1) { md2 = md1; md1 = d; }
            else if (d < md2) { md2 = d; }
          }
        }
        return vec2(sqrt(md1), sqrt(md2));
      }

      void main() {
        vec2 uv = vWorldPos.xz * 0.21;
        vec2 warp = vec2(
          sin(uv.y * 1.4 + uTime * 0.55) * 0.45 + cos(uv.x * 0.9 - uTime * 0.42) * 0.30,
          cos(uv.x * 1.3 - uTime * 0.48) * 0.45 + sin(uv.y * 1.1 + uTime * 0.38) * 0.30
        );
        vec2 vA = voronoi(uv + warp + vec2(uTime * 0.08, -uTime * 0.06), uTime * 0.9);
        vec2 vB = voronoi(uv * 1.85 - warp * 0.65 + vec2(-uTime * 0.11, uTime * 0.09), uTime * 1.25);

        float veinA = smoothstep(0.32, 0.02, vA.y - vA.x);
        float veinB = smoothstep(0.28, 0.02, vB.y - vB.x);
        float blob = smoothstep(0.15, 0.88, vA.x * 0.72 + vB.x * 0.28);

        vec3 colDeep = vec3(0.014, 0.017, 0.023);
        vec3 colOil = vec3(0.065, 0.082, 0.098);
        vec3 colVein = vec3(0.22, 0.28, 0.33);
        vec3 colSheen = vec3(0.45, 0.54, 0.60);

        vec3 col = mix(colDeep, colOil, blob);
        col = mix(col, colVein, clamp(veinA * 0.68 + veinB * 0.42, 0.0, 1.0));
        col += colSheen * pow(clamp(veinA * veinB * 2.2, 0.0, 1.0), 1.4) * 0.55;
        col += vec3(0.08, 0.10, 0.12) * smoothstep(-0.02, 0.06, vWaveH);

        float th = atan(-vWorldPos.z, vWorldPos.x);
        float rf = (1.0 + 0.09 * sin(2.0 * th + 0.4) + 0.06 * cos(3.0 * th - 0.5) + 0.035 * sin(5.0 * th)) * uIslandScale;
        float rx = 52.416 * rf;
        float ry = 43.826 * rf;
        float eDist = length(vec2(vWorldPos.x / max(0.2, rx), vWorldPos.z / max(0.2, ry)));
        float shoreWave = 0.012 * sin(th * 14.0 + uTime * 2.4) + 0.015 * veinB;
        float shoreFoam = smoothstep(1.065, 1.005, eDist + shoreWave) * smoothstep(0.95, 0.995, eDist);
        col = mix(col, vec3(0.58, 0.64, 0.68), shoreFoam * 0.85);

        for (int i = 0; i < 10; i++) {
          vec4 pl = uPlayers[i];
          if (pl.w > 0.5 && pl.z > 0.02) {
            float d = length(vWorldPos.xz - pl.xy);
            float bodyR = 0.55 + pl.z * 0.45;
            float collar = smoothstep(bodyR + 0.55, bodyR, d) * smoothstep(bodyR - 0.35, bodyR, d);
            float rippleWave = sin(d * 4.5 - uTime * 5.2) * 0.5 + 0.5;
            float rippleMask = smoothstep(4.5, bodyR, d) * smoothstep(bodyR * 0.7, bodyR + 0.2, d);
            float splash = clamp(collar * 0.95 + pow(rippleWave, 3.0) * rippleMask * 0.55, 0.0, 1.0);
            col = mix(col, vec3(0.68, 0.76, 0.82), splash * (0.55 + 0.45 * pl.z));
          }
        }

        float camDist = length(cameraPosition - vWorldPos);
        float fogFactor = smoothstep(uFogNear, uFogFar, camDist);
        col = mix(col, uFogColor, fogFactor);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

const entityMaps = {
  rocks: new Map(),
  players: new Map(),
  pickups: new Map(),
  landmarks: new Map(),
  traps: new Map(),
  walls: new Map(),
  projectiles: new Map(),
  crocodiles: new Map(),
  clouds: new Map(),
};

// ============================================================================
// Load All 20 .glb Assets + Apply Palette + Generate 3D Power Thumbnails
// ============================================================================
const loader = new GLTFLoader();
const templates = new Map();

function applyPaletteToModel(assetName, root) {
  if (assetName === 'Liquido_Toxico_Petroleo') return;
  root.traverse((child) => {
    if (!child.isMesh || !child.material) return;
    const mats = Array.isArray(child.material) ? child.material : [child.material];
    mats.forEach((m) => {
      const spec = PALETTE_3D_MATERIALS[m.name];
      if (!spec) return;
      if (spec.color && m.color) m.color.set(spec.color);
      if (spec.emissive && m.emissive) {
        m.emissive.set(spec.emissive);
        if (spec.emissiveIntensity !== undefined) m.emissiveIntensity = spec.emissiveIntensity;
      }
    });
  });
}

function cloneAsset(name) {
  const tpl = templates.get(name);
  if (!tpl) return null;
  const clone = tpl.clone(true);
  clone.traverse((child) => {
    if (child.isMesh && child.material) {
      child.material = Array.isArray(child.material)
        ? child.material.map((m) => m.clone())
        : child.material.clone();
    }
  });
  return clone;
}

function tintModel(root, hexColor) {
  const color = new THREE.Color(hexColor);
  root.traverse((child) => {
    if (child.isMesh && child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => { if (m.color) m.color.copy(color); });
    }
  });
}

function setPlayerEmissiveState(root, silhouette, hitFlash) {
  root.traverse((child) => {
    if (child.isMesh && child.material) {
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        if (m.emissive) {
          if (hitFlash) {
            m.emissive.set('#ffffff');
            m.emissiveIntensity = 1.65;
          } else if (silhouette) {
            m.emissive.set('#e6cd76');
            m.emissiveIntensity = 1.4;
          } else {
            m.emissive.set('#000000');
            m.emissiveIntensity = 0;
          }
        }
        m.depthTest = !silhouette;
      });
      child.renderOrder = silhouette ? 10 : 0;
    }
  });
}

// Procedural 9-Bone Gang-Beasts Skinned Rig for Personaje_Jugador.glb
function pointToSegmentDist(px, py, pz, ax, ay, az, bx, by, bz) {
  const abx = bx - ax, aby = by - ay, abz = bz - az;
  const apx = px - ax, apy = py - ay, apz = pz - az;
  const abLenSq = abx * abx + aby * aby + abz * abz || 1e-6;
  const t = Math.max(0, Math.min(1, (apx * abx + apy * aby + apz * abz) / abLenSq));
  return Math.hypot(px - (ax + abx * t), py - (ay + aby * t), pz - (az + abz * t));
}

function createRiggedPlayer(hexColor = '#f0508a') {
  const tpl = templates.get('Personaje_Jugador');
  if (!tpl) return null;

  let srcMesh = null;
  tpl.updateMatrixWorld(true);
  tpl.traverse((child) => { if (!srcMesh && child.isMesh) srcMesh = child; });
  if (!srcMesh) return cloneAsset('Personaje_Jugador');

  const geom = srcMesh.geometry.clone();
  geom.applyMatrix4(srcMesh.matrixWorld);
  geom.computeBoundingBox();
  if (Math.abs(geom.boundingBox.min.y) > 1e-4) {
    geom.translate(0, -geom.boundingBox.min.y, 0);
    geom.computeBoundingBox();
  }
  const H = geom.boundingBox.max.y || 1.59;
  const W = Math.max(Math.abs(geom.boundingBox.min.x), Math.abs(geom.boundingBox.max.x)) || 0.60;

  const pelvis = new THREE.Bone(); pelvis.position.set(0, 0.33 * H, 0);
  const torso = new THREE.Bone(); torso.position.set(0, 0.15 * H, 0); pelvis.add(torso);
  const head = new THREE.Bone(); head.position.set(0, 0.22 * H, 0); torso.add(head);
  const armL = new THREE.Bone(); armL.position.set(0.34 * W, 0.10 * H, 0); torso.add(armL);
  const forearmL = new THREE.Bone(); forearmL.position.set(0.32 * W, -0.12 * H, 0.01); armL.add(forearmL);
  const armR = new THREE.Bone(); armR.position.set(-0.34 * W, 0.10 * H, 0); torso.add(armR);
  const forearmR = new THREE.Bone(); forearmR.position.set(-0.32 * W, -0.12 * H, 0.01); armR.add(forearmR);
  const legL = new THREE.Bone(); legL.position.set(0.22 * W, -0.03 * H, 0); pelvis.add(legL);
  const legR = new THREE.Bone(); legR.position.set(-0.22 * W, -0.03 * H, 0); pelvis.add(legR);

  const bones = [pelvis, torso, head, armL, forearmL, armR, forearmR, legL, legR];
  const segs = [
    [0, 0.29 * H, 0, 0, 0.39 * H, 0],
    [0, 0.42 * H, 0, 0, 0.62 * H, 0],
    [0, 0.73 * H, 0, 0, 0.98 * H, 0],
    [0.34 * W, 0.58 * H, 0.01, 0.66 * W, 0.46 * H, 0.02],
    [0.66 * W, 0.46 * H, 0.02, 0.98 * W, 0.32 * H, 0.03],
    [-0.34 * W, 0.58 * H, 0.01, -0.66 * W, 0.46 * H, 0.02],
    [-0.66 * W, 0.46 * H, 0.02, -0.98 * W, 0.32 * H, 0.03],
    [0.22 * W, 0.28 * H, 0.0, 0.35 * W, 0.04 * H, 0.02],
    [-0.22 * W, 0.28 * H, 0.0, -0.35 * W, 0.04 * H, 0.02],
  ];

  const pos = geom.attributes.position;
  const vCount = pos.count;
  const skinIndices = new Uint16Array(vCount * 4);
  const skinWeights = new Float32Array(vCount * 4);
  const sigma2 = 2 * 0.115 * 0.115;

  for (let i = 0; i < vCount; i++) {
    const vx = pos.getX(i), vy = pos.getY(i), vz = pos.getZ(i);
    const absX = Math.abs(vx);
    const isOuterArm = absX > 0.46 * W && vy > 0.20 * H;
    const isLegZone = vy < 0.36 * H && absX <= 0.46 * W;
    const isHeadZone = vy > 0.72 * H;

    const pairs = [];
    for (let b = 0; b < bones.length; b++) {
      const s = segs[b];
      let d = pointToSegmentDist(vx, vy, vz, s[0], s[1], s[2], s[3], s[4], s[5]);
      if (vx > 0.015 && (b === 5 || b === 6 || b === 8)) d += 2.0;
      if (vx < -0.015 && (b === 3 || b === 4 || b === 7)) d += 2.0;
      if (isOuterArm && b !== 3 && b !== 4 && b !== 5 && b !== 6) d += 2.0;
      if (isLegZone && (b === 1 || b === 2 || b === 3 || b === 4 || b === 5 || b === 6)) d += 2.0;
      if (vy > 0.40 * H && (b === 7 || b === 8)) d += 2.0;
      if (isHeadZone && b !== 2 && b !== 1) d += 2.0;
      pairs.push([b, Math.exp(-(d * d) / sigma2)]);
    }

    pairs.sort((a, b) => b[1] - a[1]);
    let sum = pairs[0][1] + pairs[1][1] + pairs[2][1] + pairs[3][1];
    if (sum < 1e-6) { pairs[0][1] = 1; sum = 1; }
    for (let k = 0; k < 4; k++) {
      skinIndices[i * 4 + k] = pairs[k][0];
      skinWeights[i * 4 + k] = pairs[k][1] / sum;
    }
  }

  geom.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geom.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));

  const mat = Array.isArray(srcMesh.material)
    ? srcMesh.material.map((m) => m.clone())
    : srcMesh.material.clone();
  const skinned = new THREE.SkinnedMesh(geom, mat);
  skinned.frustumCulled = false;
  skinned.add(pelvis);
  pelvis.updateMatrixWorld(true);
  skinned.bind(new THREE.Skeleton(bones));
  tintModel(skinned, hexColor);

  skinned.userData.rig = {
    bones: { pelvis, torso, head, armL, forearmL, armR, forearmR, legL, legR },
    basePelvisY: 0.33 * H,
    walkPhase: Math.random() * Math.PI * 2,
    moveBlend: 0,
    crouchBlend: 0,
    airBlend: 0,
    punchTimer: 0,
    punchSide: 1,
    hitRecoil: 0,
  };
  return skinned;
}

function updateGangBeastsRig(skinned, anim, dt, elapsed) {
  const rig = skinned?.userData?.rig;
  if (!rig) return;
  const { pelvis, torso, head, armL, forearmL, armR, forearmR, legL, legR } = rig.bones;

  const speed = anim.speed || 0;
  const targetMove = anim.grounded ? Math.min(1, speed / 7.5) : 0;
  const targetCrouch = anim.crouching && anim.grounded ? 1 : 0;
  const targetAir = anim.grounded ? 0 : 1;

  const k = Math.min(1, dt * 11);
  rig.moveBlend += (targetMove - rig.moveBlend) * k;
  rig.crouchBlend += (targetCrouch - rig.crouchBlend) * k;
  rig.airBlend += (targetAir - rig.airBlend) * k;

  if (rig.moveBlend > 0.02) rig.walkPhase += dt * (4.2 + speed * 0.75);
  if (rig.punchTimer > 0) rig.punchTimer = Math.max(0, rig.punchTimer - dt);
  if (rig.hitRecoil > 0) rig.hitRecoil = Math.max(0, rig.hitRecoil - dt);

  const m = rig.moveBlend, c = rig.crouchBlend, a = rig.airBlend;
  const idle = Math.max(0, 1 - m - a);
  const ph = rig.walkPhase, s = Math.sin(ph), co = Math.cos(ph);

  pelvis.position.y =
    rig.basePelvisY + Math.sin(elapsed * 2.8) * 0.014 * idle + Math.abs(s) * 0.095 * m - 0.20 * c;
  pelvis.rotation.set(0.08 * c, 0, s * 0.15 * m);

  legL.rotation.set(-s * 0.90 * m - 0.45 * c + (-0.42 + Math.sin(elapsed * 12) * 0.30) * a, 0, 0.08 * m + 0.18 * c + 0.15 * a);
  legR.rotation.set(s * 0.90 * m - 0.45 * c + (0.35 - Math.sin(elapsed * 12) * 0.30) * a, 0, -0.08 * m - 0.18 * c - 0.15 * a);

  let torsoX = 0.17 * m + 0.44 * c - 0.12 * a;
  let torsoY = s * 0.24 * m;
  let torsoZ = Math.sin(elapsed * 1.9) * 0.04 * idle - s * 0.17 * m;

  let headX = Math.sin(elapsed * 2.8 - 0.5) * 0.05 * idle - 0.06 * m + Math.cos(ph * 2) * 0.07 * m - 0.28 * c;
  let headY = -s * 0.10 * m;
  let headZ = Math.cos(elapsed * 1.6) * 0.04 * idle + Math.sin(ph - 0.65) * 0.22 * m;

  const wade = anim.waterSubmerge ? Math.max(0, (anim.waterSubmerge - 0.2) / 0.8) : 0;
  let armLX = Math.sin(elapsed * 2.4) * 0.10 * idle + s * 1.25 * m - 0.22 * c - 0.25 * wade + (-0.55 + Math.sin(elapsed * 14) * 0.30) * a;
  let armLZ = 0.08 * idle + (0.32 + 0.22 * co) * m + 0.20 * c + 0.58 * wade + 1.20 * a;
  let foreLX = Math.sin(elapsed * 2.4 - 0.6) * 0.08 * idle + Math.sin(ph - 0.7) * 0.48 * m - 0.25 * c - 0.30 * a;
  let foreLZ = Math.cos(ph - 0.5) * 0.16 * m + 0.25 * a;

  let armRX = -Math.sin(elapsed * 2.4) * 0.10 * idle - s * 1.25 * m - 0.22 * c - 0.25 * wade + (-0.55 - Math.sin(elapsed * 14) * 0.30) * a;
  let armRZ = -0.08 * idle - (0.32 - 0.22 * co) * m - 0.20 * c - 0.58 * wade - 1.20 * a;
  let foreRX = -Math.sin(elapsed * 2.4 - 0.6) * 0.08 * idle - Math.sin(ph - 0.7) * 0.48 * m - 0.25 * c - 0.30 * a;
  let foreRZ = -Math.cos(ph - 0.5) * 0.16 * m - 0.25 * a;

  if (rig.punchTimer > 0) {
    const u = 1 - rig.punchTimer / 0.32;
    let swing = 0;
    if (u < 0.22) swing = -(u / 0.22) * 0.35;
    else if (u < 0.62) swing = -0.35 + Math.sin(((u - 0.22) / 0.40) * Math.PI * 0.5) * 1.35;
    else swing = Math.cos(((u - 0.62) / 0.38) * Math.PI * 0.5);

    if (rig.punchSide < 0) {
      armLX = -swing * 1.85; armLZ = 0.28 - swing * 0.48;
      foreLX = -swing * 0.55; foreLZ = -swing * 0.35;
      armRX += swing * 0.55; torsoY -= swing * 0.65; torsoX += swing * 0.26; headY += swing * 0.24;
    } else {
      armRX = -swing * 1.85; armRZ = -0.28 + swing * 0.48;
      foreRX = -swing * 0.55; foreRZ = swing * 0.35;
      armLX += swing * 0.55; torsoY += swing * 0.65; torsoX += swing * 0.26; headY -= swing * 0.24;
    }
  }

  if (rig.hitRecoil > 0) {
    const r = Math.sin((rig.hitRecoil / 0.32) * Math.PI);
    torsoX -= r * 0.55;
    headX -= r * 0.45;
    armLZ += r * 0.65;
    armRZ -= r * 0.65;
  }

  torso.rotation.set(torsoX, torsoY, torsoZ);
  head.rotation.set(headX, headY, headZ);
  armL.rotation.set(armLX, 0, armLZ);
  forearmL.rotation.set(foreLX, 0, foreLZ);
  armR.rotation.set(armRX, 0, armRZ);
  forearmR.rotation.set(foreRX, 0, foreRZ);
}

// Render crisp 3D thumbnails of our .glb powers for the PODERES screen (Mockup 5!)
function buildPowersShowcaseCards() {
  const container = document.getElementById('powers-showcase-list');
  container.innerHTML = '';

  const thumbRenderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  thumbRenderer.setSize(160, 160);
  thumbRenderer.toneMapping = THREE.ACESFilmicToneMapping;
  const thumbScene = new THREE.Scene();
  thumbScene.add(new THREE.HemisphereLight(0xffffff, 0x3b2d54, 1.4));
  const dl = new THREE.DirectionalLight(0xffdcb8, 2.0);
  dl.position.set(4, 6, 5);
  thumbScene.add(dl);
  const thumbCam = new THREE.PerspectiveCamera(36, 1, 0.1, 50);

  for (const item of POWER_CATALOG) {
    const card = document.createElement('div');
    card.className = 'power-card';

    const thumbBox = document.createElement('div');
    thumbBox.className = 'power-thumb-blob';

    const model = cloneAsset(item.asset);
    if (model) {
      const box = new THREE.Box3().setFromObject(model);
      const center = box.getCenter(new THREE.Vector3());
      const size = box.getSize(new THREE.Vector3());
      const maxDim = Math.max(size.x, size.y, size.z) || 1;
      model.position.sub(center);
      model.rotation.y = 0.5;
      thumbScene.add(model);
      thumbCam.position.set(0, maxDim * 0.55, maxDim * 2.15);
      thumbCam.lookAt(0, 0, 0);
      thumbRenderer.render(thumbScene, thumbCam);
      const img = document.createElement('img');
      img.src = thumbRenderer.domElement.toDataURL('image/png');
      img.alt = item.name;
      thumbBox.appendChild(img);
      thumbScene.remove(model);
    }

    const info = document.createElement('div');
    info.className = 'power-info';
    const h4 = document.createElement('h4');
    h4.textContent = item.name;
    const tag = document.createElement('span');
    tag.className = `power-tag ${item.kind}`;
    tag.textContent = item.kind === 'basic' ? 'Básico (Q)' : 'Desafío (E)';
    const p = document.createElement('p');
    p.textContent = item.desc;
    info.append(h4, tag, p);

    card.append(thumbBox, info);
    container.appendChild(card);
  }
  thumbRenderer.dispose();
}

async function loadAllAssets() {
  await Promise.all(
    ASSET_FILES.map(
      (name) =>
        new Promise((resolve) => {
          loader.load(
            `/assets/${name}.glb`,
            (gltf) => {
              applyPaletteToModel(name, gltf.scene);
              templates.set(name, gltf.scene);
              resolve();
            },
            undefined,
            (err) => {
              console.warn(`No se pudo cargar /assets/${name}.glb`, err);
              resolve();
            }
          );
        })
    )
  );
  buildArenaAndShowcase();
  buildPowersShowcaseCards();
}

function buildArenaAndShowcase() {
  islandMesh = cloneAsset('Escenario_Isla');
  if (islandMesh) {
    islandMesh.scale.set(ARENA_SCALE_X, 1, ARENA_SCALE_Z);
    arenaGroup.add(islandMesh);
  }

  waterMesh = cloneAsset('Liquido_Toxico_Petroleo');
  if (waterMesh) {
    waterMesh.position.y = 0.14;
    waterMesh.scale.set(1.65, 1, 1.95);
    const liquidMat = createToxicLiquidMaterial();
    waterMesh.traverse((child) => { if (child.isMesh) child.material = liquidMat; });
    arenaGroup.add(waterMesh);
  }

  showcasePlayerMesh = createRiggedPlayer(PLAYER_COLORS[0]);
  if (showcasePlayerMesh) {
    showcasePlayerMesh.position.set(0, ISLAND_TOP_Y, 0);
    showcasePlayerMesh.scale.setScalar(1.35);
    showcaseGroup.add(showcasePlayerMesh);
    slowSpinners.push({ obj: showcasePlayerMesh, speed: 0.45 });
  }

  const showcaseItems = [
    { name: 'Poder_Eye_Bomb', r: 5.5, a: 0.0, spin: 0.7, sc: 0.72 },
    { name: 'Poder_Cubo_Slime', r: 5.5, a: 0.55, spin: 0.6, sc: 0.72 },
    { name: 'Muro_Cubo_Slime', r: 8.5, a: 1.05, spin: 0.25, sc: 0.75 },
    { name: 'Poder_Planta_Carnivora', r: 5.5, a: 1.65, spin: 0.65, sc: 0.72 },
    { name: 'Poder_Rayo_Docil', r: 5.5, a: 2.2, spin: 0.85, sc: 0.72 },
    { name: 'Nube_Rayo_Docil', r: 7.5, a: 2.75, spin: 0.45, sc: 0.72 },
    { name: 'Trampa_Crater_Salto_Hueco', r: 6.8, a: 3.3, spin: 0.2, sc: 0.75 },
    { name: 'Poder_Mina_Item', r: 5.5, a: 3.85, spin: 0.75, sc: 0.72 },
    { name: 'Trampa_Mina_Camuflada', r: 7.8, a: 4.25, spin: 0.15, sc: 0.72 },
    { name: 'Trampa_Espinas', r: 6.6, a: 4.7, spin: 0.2, sc: 0.72 },
    { name: 'Cocodrilo_Muerte_Subita', r: 8.8, a: 5.15, spin: 0.35, sc: 0.85 },
    { name: 'Escudo_Esferico_Desafio', r: 9.0, a: 5.7, spin: 0.3, sc: 0.85 },
    { name: 'Jaula_Desafio_Blancos', r: 9.5, a: 0.35, spin: 0.35, sc: 0.82 },
    { name: 'Roca_Normal', r: 12.5, a: 1.35, spin: 0.0, sc: 0.75 },
    { name: 'Roca_Desafio_Brillante', r: 12.0, a: 2.45, spin: 0.25, sc: 0.75 },
    { name: 'Flor_Desafio_Brillante', r: 11.5, a: 3.65, spin: 0.35, sc: 0.75 },
    { name: 'Cactus_Desafio_Brillante', r: 12.0, a: 4.95, spin: 0.25, sc: 0.75 },
  ];

  for (const item of showcaseItems) {
    const m = cloneAsset(item.name);
    if (!m) continue;
    m.position.set(Math.cos(item.a) * item.r, ISLAND_TOP_Y, Math.sin(item.a) * item.r);
    m.scale.setScalar(item.sc);
    showcaseGroup.add(m);
    if (item.spin > 0) slowSpinners.push({ obj: m, speed: item.spin });
  }
}

loadAllAssets();

// ============================================================================
// UI Helpers & Navigation (All 9 Mockups)
// ============================================================================
let toastTimer = null;
function showToast(msg) {
  toastEl.textContent = msg;
  toastEl.classList.remove('hidden');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.add('hidden'), 3200);
}

function updateScrollHints() {
  document.querySelectorAll('.blob-scroll').forEach((el) => {
    const hint = el.nextElementSibling;
    if (!hint || !hint.classList.contains('scroll-hint')) return;
    const canScroll = el.scrollHeight > el.clientHeight + 8;
    const atBottom = el.scrollTop + el.clientHeight >= el.scrollHeight - 10;
    hint.classList.toggle('hidden', !canScroll || atBottom);
  });
}

document.querySelectorAll('.blob-scroll').forEach((el) => {
  el.addEventListener('scroll', updateScrollHints, { passive: true });
});

function setScreen(nextMode) {
  mode = nextMode;
  screens.splash.classList.toggle('hidden', nextMode !== 'splash');
  screens.modes.classList.toggle('hidden', nextMode !== 'modes');
  screens.howto.classList.toggle('hidden', nextMode !== 'howto');
  screens.local_lobby.classList.toggle('hidden', nextMode !== 'local_lobby');
  screens.online_menu.classList.toggle('hidden', nextMode !== 'online_menu');
  screens.lobby.classList.toggle('hidden', nextMode !== 'lobby');
  screens.hud.classList.toggle('hidden', nextMode !== 'playing');
  screens.scoreboard.classList.toggle('hidden', nextMode !== 'round_end');
  screens.victory.classList.toggle('hidden', nextMode !== 'match_end');

  const inMatch = nextMode === 'playing' || nextMode === 'round_end';
  showcaseGroup.visible = !inMatch;
  matchGroup.visible = inMatch;
  orbitControls.enabled = nextMode === 'lobby';

  // In Local Display mode, individual stats & challenges live on each phone!
  hudPersonalStats.classList.toggle('hidden', isDisplayHost);
  if (isDisplayHost) {
    interactPrompt.classList.add('hidden');
    spectatorBanner.classList.add('hidden');
  }

  if (inMatch) {
    positionArenaCamera(0.016, true);
  } else {
    localAimGroup.visible = false;
    if (islandMesh) islandMesh.scale.set(ARENA_SCALE_X, 1, ARENA_SCALE_Z);
    camera.position.set(0, 16, 26);
    orbitControls.target.set(0, 2.2, 0);
  }
  requestAnimationFrame(updateScrollHints);
}

function setHowToStep(idx) {
  howtoSteps.forEach((el, i) => {
    el.classList.toggle('hidden', i !== idx);
    const sc = el.querySelector('.blob-scroll');
    if (sc && i === idx) sc.scrollTop = 0;
  });
  requestAnimationFrame(updateScrollHints);
}

function formatClock(sec) {
  const s = Math.max(0, Math.ceil(sec));
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

function makeCrownSvg() {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  svg.setAttribute('viewBox', '0 0 64 50');
  svg.setAttribute('class', 'crown-svg');
  const poly = document.createElementNS(ns, 'polygon');
  poly.setAttribute('points', '8,44 2,10 22,28 32,4 42,28 62,10 56,44');
  poly.setAttribute('fill', '#f4a867');
  svg.appendChild(poly);
  return svg;
}

function renderCrownRows(container, scoreboard) {
  container.innerHTML = '';
  scoreboard
    .slice()
    .sort((a, b) => b.wins - a.wins)
    .forEach((p) => {
      const row = document.createElement('div');
      row.className = 'crown-row';

      const circle = document.createElement('div');
      circle.className = 'player-circle-badge';
      circle.style.background = p.color;
      circle.textContent = stripAuroraAccents(p.nickname);
      row.appendChild(circle);

      const crowns = document.createElement('div');
      crowns.className = 'crowns-track';
      for (let i = 0; i < p.wins; i++) {
        crowns.appendChild(makeCrownSvg());
      }
      row.appendChild(crowns);
      container.appendChild(row);
    });
}

// Build 10 color swatches & symbol-based power exclusion buttons (Online & Local)
PLAYER_COLORS.forEach((hex) => {
  const btn = document.createElement('button');
  btn.className = 'color-swatch';
  btn.style.background = hex;
  btn.title = hex;
  btn.addEventListener('click', () => socket.emit('select_color', { color: hex }));
  colorPickerEl.appendChild(btn);
});

function populateExcludeButtons(container, onChangeFn) {
  POWER_CATALOG.forEach((item) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `power-exclude-btn ${item.kind === 'challenge' ? 'challenge-kind' : 'basic-kind'}`;
    btn.dataset.powerKey = item.key;
    btn.title = `${POWER_LABELS[item.key]} (clic para excluir/incluir)`;
    btn.innerHTML = POWER_ICONS[item.key] || '';
    btn.addEventListener('click', () => {
      if (btn.disabled) return;
      btn.classList.toggle('excluded');
      onChangeFn();
    });
    container.appendChild(btn);
  });
}

function pushOnlineHostRules() {
  if (!roomState || roomState.hostId !== myId) return;
  const excluded = Array.from(excludePowersList.querySelectorAll('.power-exclude-btn.excluded')).map(
    (b) => b.dataset.powerKey
  );
  socket.emit('update_room_rules', {
    roundsToWin: Number(lobbyRoundsInput.value) || 3,
    excludedPowers: excluded,
  });
}

function pushLocalHostRules() {
  if (!roomState || !isDisplayHost) return;
  const excluded = Array.from(localExcludeList.querySelectorAll('.power-exclude-btn.excluded')).map(
    (b) => b.dataset.powerKey
  );
  socket.emit('update_room_rules', {
    roundsToWin: Number(localRoundsInput.value) || 3,
    excludedPowers: excluded,
  });
}

populateExcludeButtons(excludePowersList, pushOnlineHostRules);
populateExcludeButtons(localExcludeList, pushLocalHostRules);
lobbyRoundsInput.addEventListener('change', pushOnlineHostRules);
localRoundsInput.addEventListener('change', pushLocalHostRules);

// Splash & Mode Select navigation
document.getElementById('btn-splash-play').addEventListener('click', () => setScreen('modes'));
document.getElementById('btn-mode-local').addEventListener('click', () => {
  socket.emit('create_local_room', { roundsToWin: Number(localRoundsInput.value) || 3 });
});
document.getElementById('btn-mode-online').addEventListener('click', () => setScreen('online_menu'));
document.getElementById('btn-mode-howto').addEventListener('click', () => {
  setHowToStep(0);
  setScreen('howto');
});

// 3-step How To Play carousel
document.getElementById('btn-howto-back-modes').addEventListener('click', () => setScreen('modes'));
document.getElementById('btn-howto-next-1').addEventListener('click', () => setHowToStep(1));
document.getElementById('btn-howto-prev-2').addEventListener('click', () => setHowToStep(0));
document.getElementById('btn-howto-next-2').addEventListener('click', () => setHowToStep(2));
document.getElementById('btn-howto-prev-3').addEventListener('click', () => setHowToStep(1));
document.getElementById('btn-howto-play').addEventListener('click', () => setScreen('modes'));

// Online Menu buttons
document.getElementById('btn-online-back').addEventListener('click', () => setScreen('modes'));
document.getElementById('btn-create-private').addEventListener('click', () => {
  const nickname = inputNickname.value.trim() || 'Dummy';
  socket.emit('create_private_room', { nickname, roundsToWin: Number(inputRounds.value) || 3 });
});
document.getElementById('btn-join-private').addEventListener('click', () => {
  const nickname = inputNickname.value.trim() || 'Dummy';
  const code = inputRoomCode.value.trim().toUpperCase();
  if (!code) return showToast('Ingresa un código de sala.');
  socket.emit('join_private_room', { nickname, code });
});
document.getElementById('btn-join-public').addEventListener('click', () => {
  const nickname = inputNickname.value.trim() || 'Dummy';
  socket.emit('join_public_room', { nickname, desiredPlayers: Number(selectPublicSize.value) || 4 });
});

// Local Lobby buttons
document.getElementById('btn-copy-local-url').addEventListener('click', async () => {
  if (!roomState) return;
  const url = `${lanControllerBaseUrl}?code=${roomState.code}`;
  try {
    await navigator.clipboard.writeText(url);
    showToast(`Link copiado: ${url}`);
  } catch {
    showToast(`Abre en el celular: ${url}`);
  }
});
document.getElementById('btn-local-leave').addEventListener('click', () => socket.emit('leave_room'));
btnLocalStart.addEventListener('click', () => socket.emit('start_match'));

// Online Lobby buttons
document.getElementById('btn-copy-invite').addEventListener('click', async () => {
  if (!roomState) return;
  const url = `${window.location.origin}/?room=${roomState.code}`;
  try {
    await navigator.clipboard.writeText(url);
    showToast(`Enlace copiado (${roomState.code})`);
  } catch {
    showToast(`Código de sala: ${roomState.code}`);
  }
});
document.getElementById('btn-leave-room').addEventListener('click', () => {
  stopVoiceChat();
  socket.emit('leave_room');
});
btnStartMatch.addEventListener('click', () => socket.emit('start_match'));

chatForm.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = chatInput.value.trim();
  if (!text) return;
  socket.emit('lobby_chat', { text });
  chatInput.value = '';
});

toggleMicEl.addEventListener('change', async () => {
  const want = toggleMicEl.checked;
  if (want) {
    try {
      localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
      socket.emit('toggle_mic', { enabled: true });
    } catch {
      toggleMicEl.checked = false;
      showToast('No se pudo activar el micrófono.');
      socket.emit('toggle_mic', { enabled: false });
    }
  } else {
    stopVoiceChat();
    socket.emit('toggle_mic', { enabled: false });
  }
});

document.getElementById('btn-back-lobby').addEventListener('click', () => socket.emit('return_to_lobby'));
document.getElementById('btn-back-menu').addEventListener('click', () => {
  stopVoiceChat();
  socket.emit('leave_room');
});

// Direct invite link (?room=XXXXX) jumps to Online join
const urlCode = new URLSearchParams(window.location.search).get('room');
if (urlCode) {
  inputRoomCode.value = urlCode.toUpperCase();
  setScreen('online_menu');
}

// ============================================================================
// Optional WebRTC Voice Chat (Online mode)
// ============================================================================
function stopVoiceChat() {
  if (localStream) {
    localStream.getTracks().forEach((t) => t.stop());
    localStream = null;
  }
  peerConnections.forEach((pc) => pc.close());
  peerConnections.clear();
  remoteAudios.forEach((a) => a.remove());
  remoteAudios.clear();
}

async function getOrCreatePeer(peerId) {
  if (peerConnections.has(peerId)) return peerConnections.get(peerId);
  const pc = new RTCPeerConnection({ iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] });
  peerConnections.set(peerId, pc);
  if (localStream) localStream.getTracks().forEach((track) => pc.addTrack(track, localStream));
  pc.onicecandidate = (e) => {
    if (e.candidate) socket.emit('rtc_signal', { to: peerId, data: { candidate: e.candidate } });
  };
  pc.ontrack = (e) => {
    let audio = remoteAudios.get(peerId);
    if (!audio) {
      audio = document.createElement('audio');
      audio.autoplay = true;
      document.body.appendChild(audio);
      remoteAudios.set(peerId, audio);
    }
    audio.srcObject = e.streams[0];
  };
  return pc;
}

async function connectVoicePeers() {
  if (!roomState || !localStream || isDisplayHost) return;
  for (const p of roomState.players) {
    if (p.id === myId || myId > p.id) continue;
    const pc = await getOrCreatePeer(p.id);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    socket.emit('rtc_signal', { to: p.id, data: { sdp: pc.localDescription } });
  }
}

socket.on('rtc_signal', async ({ from, data }) => {
  try {
    const pc = await getOrCreatePeer(from);
    if (data.sdp) {
      await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));
      if (data.sdp.type === 'offer') {
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        socket.emit('rtc_signal', { to: from, data: { sdp: pc.localDescription } });
      }
    } else if (data.candidate) {
      await pc.addIceCandidate(new RTCIceCandidate(data.candidate));
    }
  } catch (err) {
    console.warn('WebRTC:', err);
  }
});

// ============================================================================
// Lobby Renderers (Local Host & Online)
// ============================================================================
function renderLocalLobby(room) {
  localRoomCodeEl.textContent = room.code;
  localControllerUrlEl.textContent = `${lanControllerBaseUrl}?code=${room.code}`;
  localPlayerCountEl.textContent = room.players.length;
  localRoundsInput.value = room.roundsToWin;
  localExcludeList.querySelectorAll('.power-exclude-btn').forEach((btn) => {
    btn.classList.toggle('excluded', room.excludedPowers.includes(btn.dataset.powerKey));
  });

  localPlayersListEl.innerHTML = '';
  room.players.forEach((p) => {
    const li = document.createElement('li');
    const left = document.createElement('span');
    const dot = document.createElement('span');
    dot.className = 'color-dot';
    dot.style.background = p.color;
    left.append(dot, document.createTextNode(p.nickname));
    const right = document.createElement('span');
    right.className = 'badge';
    right.textContent = 'Celular listo';
    li.append(left, right);
    localPlayersListEl.appendChild(li);
  });

  const canStart = room.players.length >= 2;
  btnLocalStart.disabled = !canStart;
  localStatusText.textContent = canStart
    ? `¡${room.players.length} jugadores listos! Pulsa PLAY >`
    : 'Esperando al menos 2 jugadores desde el celular...';
}

function renderOnlineLobby(room) {
  lobbyTitle.textContent = room.isPublic
    ? `PUBLICA (${room.desiredPlayers} JUGADORES)`
    : 'SALA PRIVADA';
  lobbyCode.textContent = room.code;
  lobbyPlayerCount.textContent = room.players.length;

  if (room.isPublic && room.publicWaitRemaining !== null) {
    lobbyWaitTimer.classList.remove('hidden');
    lobbyWaitTimer.textContent = `Inicio máx: ${formatClock(room.publicWaitRemaining)}`;
  } else {
    lobbyWaitTimer.classList.add('hidden');
  }

  lobbyPlayersEl.innerHTML = '';
  let myPlayer = null;
  room.players.forEach((p) => {
    if (p.id === myId) myPlayer = p;
    const li = document.createElement('li');
    const left = document.createElement('span');
    const dot = document.createElement('span');
    dot.className = 'color-dot';
    dot.style.background = p.color;
    left.append(dot, document.createTextNode(p.nickname + (p.id === room.hostId && !room.isPublic ? ' ★' : '')));
    const right = document.createElement('span');
    right.className = 'small-note';
    right.textContent = p.micEnabled ? 'Mic ON' : 'Mic OFF';
    li.append(left, right);
    lobbyPlayersEl.appendChild(li);
  });

  const takenColors = new Set(room.players.filter((p) => p.id !== myId).map((p) => p.color));
  Array.from(colorPickerEl.children).forEach((sw, idx) => {
    const hex = PLAYER_COLORS[idx];
    const isMine = Boolean(myPlayer && myPlayer.color === hex);
    const isTaken = takenColors.has(hex);
    sw.classList.toggle('selected', isMine);
    sw.classList.toggle('taken', isTaken);
    sw.disabled = isTaken;
    sw.title = isTaken ? 'Color ocupado por otro jugador' : hex;
  });
  if (myPlayer && showcasePlayerMesh) {
    tintModel(showcasePlayerMesh, myPlayer.color);
  }

  const isHostEditable = !room.isPublic && room.hostId === myId;
  hostRulesBox.classList.toggle('hidden', room.isPublic);
  lobbyRoundsInput.value = room.roundsToWin;
  lobbyRoundsInput.disabled = !isHostEditable;
  excludePowersList.querySelectorAll('.power-exclude-btn').forEach((btn) => {
    btn.classList.toggle('excluded', room.excludedPowers.includes(btn.dataset.powerKey));
    btn.disabled = !isHostEditable;
  });

  chatMessagesEl.innerHTML = '';
  room.chat.forEach((m) => {
    const row = document.createElement('div');
    const strong = document.createElement('strong');
    strong.style.color = m.color;
    strong.textContent = `${m.sender}: `;
    row.append(strong, document.createTextNode(m.text));
    chatMessagesEl.appendChild(row);
  });
  chatMessagesEl.scrollTop = chatMessagesEl.scrollHeight;

  if (room.isPublic) {
    btnStartMatch.classList.add('hidden');
    lobbyStatusText.textContent =
      room.players.length < 2
        ? 'Esperando al menos 2 jugadores...'
        : `Esperando más jugadores (${room.players.length}/${room.desiredPlayers})...`;
  } else {
    const canStart = room.hostId === myId && room.players.length >= 2;
    btnStartMatch.classList.toggle('hidden', room.hostId !== myId);
    btnStartMatch.disabled = !canStart;
    lobbyStatusText.textContent =
      room.players.length < 2
        ? 'Se necesitan mínimo 2 jugadores (máx. 10).'
        : room.hostId === myId
        ? '¡Listo para iniciar!'
        : 'Esperando al anfitrión...';
  }
}

// ============================================================================
// Match Entity Synchronization (Three.js)
// ============================================================================
function clearMatchEntities() {
  Object.values(entityMaps).forEach((map) => {
    map.forEach((obj) => matchGroup.remove(obj));
    map.clear();
  });
  clearCombatFx();
}

function syncMap(map, items, createFn, updateFn) {
  const seen = new Set();
  for (const item of items) {
    seen.add(item.id);
    let obj = map.get(item.id);
    if (!obj) {
      obj = createFn(item);
      if (obj) {
        map.set(item.id, obj);
        matchGroup.add(obj);
      }
    }
    if (obj && updateFn) updateFn(obj, item);
  }
  for (const [id, obj] of map.entries()) {
    if (!seen.has(id)) {
      matchGroup.remove(obj);
      map.delete(id);
    }
  }
}

function buildStaticRocks(rocks) {
  syncMap(entityMaps.rocks, rocks, (r) => {
    const m = cloneAsset('Roca_Normal');
    if (!m) return null;
    m.position.set(r.x, ISLAND_TOP_Y - 0.05, r.z);
    m.rotation.y = r.rotY;
    m.scale.setScalar(r.scale);
    return m;
  });
}

function syncMatchScene(state, tSec) {
  if (islandMesh) {
    islandMesh.scale.set(ARENA_SCALE_X * state.islandScale, 1, ARENA_SCALE_Z * state.islandScale);
  }

  const me = state.players.find((p) => p.id === myId);
  const myEyeBombActive = Boolean(me && me.alive && me.eyeBombHolder);

  syncMap(
    entityMaps.players,
    state.players,
    (p) => {
      const group = new THREE.Group();
      const body = createRiggedPlayer(p.color);
      if (body) {
        body.name = 'body';
        body.scale.setScalar(PLAYER_MODEL_SCALE);
        group.add(body);
      }
      const shield = cloneAsset('Escudo_Esferico_Desafio');
      if (shield) {
        shield.name = 'shield';
        shield.scale.setScalar(1.35);
        shield.visible = false;
        group.add(shield);
      }
      const eyeBomb = cloneAsset('Poder_Eye_Bomb');
      if (eyeBomb) {
        eyeBomb.name = 'eyebomb';
        eyeBomb.position.set(0, 3.35, 0);
        eyeBomb.scale.setScalar(0.65);
        eyeBomb.visible = false;
        group.add(eyeBomb);
      }
      // Every player gets a color-matched direction arrow ring (in Online mode, local player uses instant mouse localAimGroup!)
      const ring = createAimRing(p.color);
      ring.name = 'playerRing';
      ring.position.y = 0.16;
      group.add(ring);
      group.position.set(p.x, p.y, p.z);
      group.rotation.y = p.yaw;
      group.userData.anim = {
        targetPos: new THREE.Vector3(p.x, p.y, p.z),
        targetYaw: p.yaw,
        speed: 0,
        grounded: true,
        crouching: false,
        waterSubmerge: 0,
        lastServerPunch: 0,
      };
      return group;
    },
    (group, p) => {
      group.visible = p.alive;
      if (!p.alive) return;

      const anim = group.userData.anim;
      anim.targetPos.set(p.x, p.y, p.z);
      anim.targetYaw = p.yaw;
      anim.speed = p.speed || 0;
      anim.grounded = p.grounded !== false;
      anim.crouching = Boolean(p.crouching);
      anim.waterSubmerge = p.waterSubmerge || 0;

      const body = group.getObjectByName('body');
      if (body) {
        if (p.punchAnim > anim.lastServerPunch + 0.05 && body.userData.rig) {
          body.userData.rig.punchTimer = 0.32;
          body.userData.rig.punchSide = p.punchSide || 1;
        }
        anim.lastServerPunch = p.punchAnim || 0;
        setPlayerEmissiveState(body, !isDisplayHost && myEyeBombActive && p.id !== myId, Boolean(p.hitFlash));
      }

      const shield = group.getObjectByName('shield');
      if (shield) {
        shield.visible = p.shieldTimer > 0;
        if (shield.visible) {
          const maxT = p.shieldMaxTimer > 0 ? p.shieldMaxTimer : 12;
          const frac = Math.max(0.06, Math.min(1, p.shieldTimer / maxT));
          const s = 0.42 + 1.16 * frac;
          shield.scale.setScalar(s);
          shield.position.y = (1 - frac) * 0.72;
          shield.rotation.y = tSec * (0.8 + (1 - frac) * 1.6);
          const lowPulse = frac < 0.28 ? 0.55 + 0.45 * Math.sin(tSec * 16) : 1.0;
          shield.traverse((child) => {
            if (child.isMesh && child.material) {
              const mats = Array.isArray(child.material) ? child.material : [child.material];
              mats.forEach((m) => {
                m.transparent = true;
                m.opacity = (0.28 + 0.34 * frac) * lowPulse;
              });
            }
          });
        }
      }

      const eb = group.getObjectByName('eyebomb');
      if (eb) {
        eb.visible = p.eyeBombHolder;
        if (eb.visible) eb.rotation.y = tSec * 2.5;
      }

      const lr = group.getObjectByName('playerRing');
      if (lr) {
        const useInstantLocal = !isDisplayHost && p.id === myId;
        lr.visible = !useInstantLocal;
        if (lr.visible) {
          setAimRingColor(lr, p.color);
          lr.position.y = Math.max(0.16, 0.72 - p.y);
        }
      }
    }
  );

  function setModelLockedVisual(root, isReady) {
    if (root.userData._lastReady === isReady) return;
    root.userData._lastReady = isReady;
    root.traverse((child) => {
      if (!child.isMesh || !child.material) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((m) => {
        m.transparent = !isReady;
        m.opacity = isReady ? 1.0 : 0.34;
        m.needsUpdate = true;
      });
    });
  }

  function createSaltoHuecoOrb() {
    const grp = new THREE.Group();
    const sphereMat = new THREE.MeshStandardMaterial({
      color: '#6d4ae6',
      emissive: '#6d4ae6',
      emissiveIntensity: 0.32,
      roughness: 0.38,
      metalness: 0.08,
    });
    const sphere = new THREE.Mesh(new THREE.SphereGeometry(0.92, 22, 18), sphereMat);
    sphere.position.y = 0.92;
    grp.add(sphere);

    const ringMat = new THREE.MeshStandardMaterial({
      color: '#88f8a8',
      emissive: '#66e1a7',
      emissiveIntensity: 0.72,
      roughness: 0.32,
    });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.14, 12, 28), ringMat);
    ring.position.y = 0.92;
    ring.rotation.x = Math.PI * 0.38;
    grp.add(ring);
    return grp;
  }

  function createPinkPickupGlow(radius = 1.85) {
    const g = new THREE.Group();
    const innerGeo = new THREE.CircleGeometry(radius * 0.88, 32);
    innerGeo.rotateX(-Math.PI / 2);
    const innerMat = new THREE.MeshBasicMaterial({
      color: '#f25e8b',
      transparent: true,
      opacity: 0.34,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const inner = new THREE.Mesh(innerGeo, innerMat);
    inner.position.y = 0.05;
    inner.renderOrder = 2;
    g.add(inner);

    const ringGeo = new THREE.RingGeometry(radius * 0.78, radius * 1.06, 36);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#ff6ca8',
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.position.y = 0.08;
    ring.renderOrder = 3;
    g.add(ring);

    const outerGeo = new THREE.RingGeometry(radius * 1.06, radius * 1.38, 36);
    outerGeo.rotateX(-Math.PI / 2);
    const outerMat = new THREE.MeshBasicMaterial({
      color: '#f0508a',
      transparent: true,
      opacity: 0.36,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    const outer = new THREE.Mesh(outerGeo, outerMat);
    outer.position.y = 0.06;
    outer.renderOrder = 2;
    g.add(outer);

    g.userData.mats = [innerMat, ringMat, outerMat];
    return g;
  }

  function updatePinkPickupGlow(glow, isReady, tSec, phase = 0) {
    if (!glow) return;
    const wave = 0.5 + 0.5 * Math.sin(tSec * 4.2 + phase);
    const sc = isReady ? 0.96 + wave * 0.16 : 0.78;
    glow.scale.setScalar(sc);
    const [innerMat, ringMat, outerMat] = glow.userData.mats || [];
    if (innerMat) innerMat.opacity = isReady ? 0.28 + wave * 0.16 : 0.06;
    if (ringMat) ringMat.opacity = isReady ? 0.78 + wave * 0.2 : 0.14;
    if (outerMat) outerMat.opacity = isReady ? 0.28 + wave * 0.18 : 0.05;
  }

  const pickupAssetFor = {
    rayo_docil: 'Poder_Rayo_Docil',
    mina: 'Poder_Mina_Item',
    espinas: 'Trampa_Espinas',
  };
  syncMap(
    entityMaps.pickups,
    state.pickups,
    (pk) => {
      const model = pk.powerKey === 'salto_hueco'
        ? createSaltoHuecoOrb()
        : cloneAsset(pickupAssetFor[pk.powerKey] || 'Poder_Rayo_Docil');
      if (!model) return null;
      const wrap = new THREE.Group();
      model.name = 'powerModel';
      const baseScale = pk.powerKey === 'espinas' ? 0.96 : pk.powerKey === 'salto_hueco' ? 1.18 : 1.24;
      model.userData.baseScale = baseScale;
      model.scale.setScalar(baseScale);
      wrap.add(model);

      const glow = createPinkPickupGlow(1.95);
      glow.name = 'pickupGlow';
      wrap.add(glow);
      return wrap;
    },
    (wrap, pk) => {
      const isReady = pk.ready !== false;
      const model = wrap.getObjectByName('powerModel');
      const glow = wrap.getObjectByName('pickupGlow');
      wrap.position.set(pk.x, ISLAND_TOP_Y, pk.z);
      if (model) {
        setModelLockedVisual(model, isReady);
        const pulse = isReady ? 1.0 : 0.78 + Math.sin(tSec * 4.0 + pk.x) * 0.05;
        model.scale.setScalar((model.userData.baseScale || 1.2) * pulse);
        model.position.y = isReady ? 0.42 + Math.sin(tSec * 2.4 + pk.x) * 0.16 : 0.24;
        model.rotation.y = tSec * (isReady ? 1.15 : 0.35);
      }
      updatePinkPickupGlow(glow, isReady, tSec, pk.x);
    }
  );

  const lmAssetFor = { roca: 'Roca_Desafio_Brillante', flor: 'Flor_Desafio_Brillante', cactus: 'Cactus_Desafio_Brillante' };
  syncMap(
    entityMaps.landmarks,
    state.landmarks,
    (lm) => {
      const model = cloneAsset(lmAssetFor[lm.kind] || 'Roca_Desafio_Brillante');
      if (!model) return null;
      const wrap = new THREE.Group();
      model.name = 'powerModel';
      model.scale.setScalar(1.22);
      wrap.add(model);

      const glow = createPinkPickupGlow(2.35);
      glow.name = 'pickupGlow';
      wrap.add(glow);
      return wrap;
    },
    (wrap, lm) => {
      const isReady = lm.ready !== false;
      const model = wrap.getObjectByName('powerModel');
      const glow = wrap.getObjectByName('pickupGlow');
      wrap.position.set(lm.x, ISLAND_TOP_Y - 0.02, lm.z);
      if (model) {
        setModelLockedVisual(model, isReady);
        const pulse = isReady ? 1.24 : 1.02 + Math.sin(tSec * 3.2 + lm.x) * 0.05;
        model.scale.setScalar(pulse);
        model.rotation.y = tSec * (isReady ? 0.42 : 0.14);
      }
      updatePinkPickupGlow(glow, isReady, tSec, lm.x);
    }
  );

  const trapAssetFor = { mina: 'Trampa_Mina_Camuflada', espinas: 'Trampa_Espinas', crater: 'Trampa_Crater_Salto_Hueco' };
  syncMap(
    entityMaps.traps,
    state.traps,
    (tr) => {
      if (tr.kind === 'mina') {
        // Subtle earthy mound + faint pulsing pink dot so sharp eyes notice where the mine was planted!
        const wrap = new THREE.Group();
        const mound = new THREE.Mesh(
          new THREE.SphereGeometry(1.15, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5),
          new THREE.MeshStandardMaterial({ color: '#c8a389', roughness: 0.92 })
        );
        mound.scale.set(1.2, 0.42, 1.2);
        wrap.add(mound);

        const mineModel = cloneAsset('Trampa_Mina_Camuflada');
        if (mineModel) {
          mineModel.scale.setScalar(1.25);
          mineModel.position.y = 0.08;
          wrap.add(mineModel);
        }

        const beacon = new THREE.Mesh(
          new THREE.RingGeometry(0.95, 1.35, 24),
          new THREE.MeshBasicMaterial({
            color: '#f25e8b',
            transparent: true,
            opacity: 0.32,
            side: THREE.DoubleSide,
            depthWrite: false,
          })
        );
        beacon.rotation.x = -Math.PI / 2;
        beacon.position.y = 0.06;
        beacon.name = 'mineBeacon';
        wrap.add(beacon);

        wrap.position.set(tr.x, ISLAND_TOP_Y - 0.02, tr.z);
        return wrap;
      }
      const m = cloneAsset(trapAssetFor[tr.kind] || 'Trampa_Mina_Camuflada');
      if (m) {
        m.position.set(tr.x, ISLAND_TOP_Y - 0.04, tr.z);
        if (tr.kind === 'crater') {
          // Large crater on arena: comfortably fits 2-3+ dummies!
          m.scale.set(2.38, 1.35, 2.38);
        } else {
          m.scale.setScalar(0.95);
        }
      }
      return m;
    },
    (m, tr) => {
      if (tr.kind === 'mina') {
        const beacon = m.getObjectByName('mineBeacon');
        if (beacon && beacon.material) {
          beacon.material.opacity = 0.18 + 0.24 * (0.5 + 0.5 * Math.sin(tSec * 6.0 + tr.x));
        }
      }
    }
  );

  syncMap(
    entityMaps.walls,
    state.walls,
    (w) => {
      const m = cloneAsset('Muro_Cubo_Slime');
      if (m) {
        m.position.set(w.x, ISLAND_TOP_Y, w.z);
        m.rotation.y = w.yaw + Math.PI;
      }
      return m;
    },
    (m, w) => {
      const ratio = Math.max(0.35, w.hp / w.maxHp);
      m.scale.set(0.88, 0.88 * ratio, 0.88);
    }
  );

  syncMap(
    entityMaps.projectiles,
    state.projectiles,
    (pr) => {
      if (pr.kind === 'jab') {
        // Ranged right-hand light jab wave!
        const grp = new THREE.Group();
        const core = new THREE.Mesh(
          new THREE.SphereGeometry(0.42, 12, 10),
          new THREE.MeshBasicMaterial({ color: pr.color || '#7ec7cf', transparent: true, opacity: 0.92 })
        );
        core.scale.set(1.25, 0.7, 1.8);
        grp.add(core);
        const halo = new THREE.Mesh(
          new THREE.TorusGeometry(0.56, 0.1, 8, 18),
          new THREE.MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.78 })
        );
        halo.rotation.x = Math.PI / 2;
        grp.add(halo);
        return grp;
      }
      const m = cloneAsset(pr.kind === 'planta' ? 'Poder_Planta_Carnivora' : 'Poder_Eye_Bomb');
      if (m) m.scale.setScalar(0.85);
      return m;
    },
    (m, pr) => {
      m.position.set(pr.x, pr.y, pr.z);
      if (pr.kind === 'jab') {
        m.rotation.y = Math.atan2(pr.vx || 0, pr.vz || 1);
      } else {
        m.rotation.y = tSec * 4.5;
      }
    }
  );

  syncMap(
    entityMaps.crocodiles,
    state.crocodiles,
    () => {
      const m = cloneAsset('Cocodrilo_Muerte_Subita');
      if (m) m.scale.setScalar(1.15);
      return m;
    },
    (m, c) => {
      m.position.set(c.x, ISLAND_TOP_Y - 0.05, c.z);
      m.rotation.y = c.yaw + Math.PI;
    }
  );

  const cloudInstances = state.clouds.map((cl) => ({
    id: cl.id,
    x: cl.x,
    y: ISLAND_TOP_Y + 3.4,
    z: cl.z,
    showBolt: Boolean(cl.struck),
  }));
  syncMap(
    entityMaps.clouds,
    cloudInstances,
    () => cloneAsset('Nube_Rayo_Docil'),
    (m, ci) => {
      m.position.set(ci.x, ci.showBolt ? ci.y - 2.3 : ci.y, ci.z);
      m.scale.setScalar(ci.showBolt ? 1.08 : 0.82);
    }
  );
}

// ============================================================================
// HUD Updates (No HP numbers! Skewed rainbow bar + Dual Hexagons + PLAYERS: #)
// ============================================================================
function updateHud(state) {
  hudSuddenDeath.classList.toggle('hidden', !state.suddenDeath);
  const aliveCount = state.players.filter((p) => p.alive).length;
  hudAliveNum.textContent = String(aliveCount);

  if (isDisplayHost) return; // Local TV screen only shows arena + PLAYERS: #

  const me = state.players.find((p) => p.id === myId);
  if (!me) return;

  // No numbers displayed — pure visual skewed rainbow HP bar!
  const hpPct = Math.max(0, Math.min(100, me.hp));
  hudHpFill.style.width = `${hpPct}%`;

  // Rechargeable Dash hexagon (3 charges / 10s per charge)
  const dashPct = Math.max(0, Math.min(100, ((me.dashCharge ?? 3) / (me.dashMax || 3)) * 100));
  if (slotDashFill) slotDashFill.style.height = `${dashPct}%`;
  if (slotDashEl) {
    slotDashEl.classList.toggle('active', (me.dashCharge ?? 3) >= 0.85);
    slotDashEl.classList.toggle('dashing', Boolean(me.dashing));
  }

  if (me.basicPower) {
    slotBasicEl.classList.add('active');
    const maxU = me.basicPower.maxUses || POWER_MAX_USES[me.basicPower.key] || 1;
    const pct = Math.max(0, Math.min(100, (me.basicPower.uses / maxU) * 100));
    slotBasicFill.style.height = `${pct}%`;
    if (slotBasicIcon.dataset.key !== me.basicPower.key) {
      slotBasicIcon.dataset.key = me.basicPower.key;
      slotBasicIcon.innerHTML = POWER_ICONS[me.basicPower.key] || '';
    }
    slotBasicEl.title = `${POWER_LABELS[me.basicPower.key] || me.basicPower.key} (Q)`;
  } else {
    slotBasicEl.classList.remove('active');
    slotBasicFill.style.height = '0%';
    if (slotBasicIcon.dataset.key) {
      slotBasicIcon.dataset.key = '';
      slotBasicIcon.innerHTML = '';
    }
    slotBasicEl.title = 'Poder básico (Q)';
  }

  if (me.challengePower) {
    slotChallengeEl.classList.add('active');
    const maxU = me.challengePower.maxUses || POWER_MAX_USES[me.challengePower.key] || 5;
    const pct = Math.max(0, Math.min(100, (me.challengePower.uses / maxU) * 100));
    slotChallengeFill.style.height = `${pct}%`;
    if (slotChallengeIcon.dataset.key !== me.challengePower.key) {
      slotChallengeIcon.dataset.key = me.challengePower.key;
      slotChallengeIcon.innerHTML = POWER_ICONS[me.challengePower.key] || '';
    }
    slotChallengeEl.title = `${POWER_LABELS[me.challengePower.key] || me.challengePower.key} (E)`;
  } else {
    slotChallengeEl.classList.remove('active');
    slotChallengeFill.style.height = '0%';
    if (slotChallengeIcon.dataset.key) {
      slotChallengeIcon.dataset.key = '';
      slotChallengeIcon.innerHTML = '';
    }
    slotChallengeEl.title = 'Poder de desafío (E)';
  }

  hudStatusPills.innerHTML = '';
  if (me.shieldTimer > 0) {
    const b = document.createElement('span');
    b.className = 'badge';
    b.textContent = 'Escudo activo';
    hudStatusPills.appendChild(b);
  }
  if (me.eyeBombHolder) {
    const b = document.createElement('span');
    b.className = 'badge warn';
    b.textContent = '¡Eye Bomb! Pásala';
    hudStatusPills.appendChild(b);
  }
  if (me.slowTimer > 0) {
    const b = document.createElement('span');
    b.className = 'badge warn';
    b.textContent = 'Ralentizado';
    hudStatusPills.appendChild(b);
  }

  spectatorBanner.classList.toggle('hidden', me.alive);
  interactPrompt.classList.toggle('hidden', !me.canInteract);
}

// ============================================================================
// 4 Interactive Mini-Challenges (10s post-preview; Wordle 30s with 5 rows)
// ============================================================================
function evaluateWordleGuess(guess, target) {
  const res = Array(5).fill('absent');
  const pool = target.split('');
  for (let i = 0; i < 5; i++) {
    if (guess[i] === pool[i]) {
      res[i] = 'correct';
      pool[i] = null;
    }
  }
  for (let i = 0; i < 5; i++) {
    if (res[i] === 'correct') continue;
    const idx = pool.indexOf(guess[i]);
    if (idx !== -1) {
      res[i] = 'present';
      pool[idx] = null;
    }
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
  if (wordleKeyHandler) {
    window.removeEventListener('keydown', wordleKeyHandler);
    wordleKeyHandler = null;
  }
  challengeModal.classList.add('hidden');
  challengeBody.innerHTML = '';
  if (activeChallenge && submitSuccess !== null) {
    socket.emit('challenge_submit', { success: submitSuccess });
    showToast(submitSuccess ? '¡Desafío completado!' : 'Desafío fallido.');
  }
  activeChallenge = null;
  resetKeys();
}

function openChallenge(duration, ch) {
  resetKeys();
  activeChallenge = ch;
  challengeModal.classList.remove('hidden');
  challengeBody.innerHTML = '';
  challengeTimerFill.style.width = '100%';
  clearInterval(challengeInterval);
  clearInterval(cageAnimInterval);
  cageAnimInterval = null;
  challengeTimeouts.forEach((id) => clearTimeout(id));
  challengeTimeouts = [];

  // Starts countdown strictly AFTER instructions/pattern/sequence finish displaying!
  const startCountdown = (sec) => {
    const startMs = Date.now();
    const totalMs = sec * 1000;
    challengeTimerFill.style.width = '100%';
    clearInterval(challengeInterval);
    challengeInterval = setInterval(() => {
      if (!activeChallenge) return;
      const rem = Math.max(0, totalMs - (Date.now() - startMs));
      challengeTimerFill.style.width = `${(rem / totalMs) * 100}%`;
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
    const upd = () => { info.textContent = `Presiona los blancos: ${hits} / ${targetGoal}`; };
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
    // Cuadrícula 7x7: memoriza el patrón y recréalo en 10s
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
      btn.addEventListener('click', () => {
        if (showing || !activeChallenge || foundSet.has(i)) return;
        if (targetSet.has(i)) {
          foundSet.add(i);
          btn.classList.add('found');
          status.textContent = `Recrea el patrón (${foundSet.size}/${targetSet.size})`;
          if (foundSet.size >= targetSet.size) {
            closeChallenge(true);
          }
        } else {
          btn.classList.add('wrong');
          scheduleChallengeTimeout(() => closeChallenge(false), 220);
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
    // Wordle real: 5 filas (5 intentos), pista de letra, único con 30 segundos
    challengeTitle.textContent = 'WORDLE';
    const clueIdx = Number.isInteger(ch.clueIdx) ? ch.clueIdx : 0;
    const clueLetter = ch.clueLetter || ch.word[clueIdx];
    const clue = document.createElement('p');
    clue.className = 'wordle-clue';
    clue.textContent = `Pista: contiene "${clueLetter}" en la posición ${clueIdx + 1} · 5 intentos (30 s)`;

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
    let curText = '';

    const renderCurrentRow = () => {
      if (curRow >= 5) return;
      for (let c = 0; c < 5; c++) {
        const cell = rowCells[curRow][c];
        cell.textContent = curText[c] || '';
        cell.classList.toggle('filled', Boolean(curText[c]));
      }
    };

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
    btn.textContent = 'PROBAR';
    form.append(inp, btn);

    const submitGuess = () => {
      const guess = curText.trim().toUpperCase().replace(/[^A-Z]/g, '');
      if (guess.length !== 5 || curRow >= 5) return;
      const evals = evaluateWordleGuess(guess, ch.word);
      for (let c = 0; c < 5; c++) {
        const cell = rowCells[curRow][c];
        cell.textContent = guess[c];
        cell.classList.remove('filled');
        cell.classList.add(evals[c]);
      }
      curRow += 1;
      curText = '';
      inp.value = '';
      if (guess === ch.word) {
        scheduleChallengeTimeout(() => closeChallenge(true), 220);
      } else if (curRow >= 5) {
        scheduleChallengeTimeout(() => closeChallenge(false), 380);
      }
    };

    inp.addEventListener('input', () => {
      curText = inp.value.toUpperCase().replace(/[^A-Z]/g, '').slice(0, 5);
      inp.value = curText;
      renderCurrentRow();
    });

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      submitGuess();
    });

    wordleKeyHandler = (e) => {
      if (!activeChallenge || activeChallenge.type !== 'wordle') return;
      if (document.activeElement === inp) return;
      if (e.key === 'Enter') {
        e.preventDefault();
        submitGuess();
      } else if (e.key === 'Backspace') {
        e.preventDefault();
        curText = curText.slice(0, -1);
        inp.value = curText;
        renderCurrentRow();
      } else if (/^[a-zA-Z]$/.test(e.key) && curText.length < 5) {
        curText += e.key.toUpperCase();
        inp.value = curText;
        renderCurrentRow();
      }
    };
    window.addEventListener('keydown', wordleKeyHandler);

    challengeBody.append(clue, rowsEl, form);
    startCountdown(duration || 30);
    scheduleChallengeTimeout(() => inp.focus(), 40);
  } else if (ch.type === 'ritmo') {
    // Secuencia de 10 botones: los 10s corren al terminar de mostrarse la secuencia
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
      status.textContent = `Observa la secuencia (0/${seqLen})...`;
      let step = 0;
      const tick = () => {
        if (!activeChallenge) return;
        buttons.forEach((b) => b.classList.remove('lit'));
        if (step >= seqLen) {
          showing = false;
          status.textContent = `¡Repite los ${seqLen} botones! (0/${seqLen}) · 10 s`;
          startCountdown(duration || 10);
          return;
        }
        const idx = ch.sequence[step];
        buttons[idx].classList.add('lit');
        status.textContent = `Observa la secuencia (${step + 1}/${seqLen})...`;
        scheduleChallengeTimeout(() => {
          if (!activeChallenge) return;
          buttons[idx].classList.remove('lit');
          step += 1;
          scheduleChallengeTimeout(tick, 140);
        }, 360);
      };
      scheduleChallengeTimeout(tick, 350);
    };

    for (let i = 0; i < 9; i++) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'rhythm-btn';
      b.addEventListener('click', () => {
        if (showing || !activeChallenge) return;
        if (i !== ch.sequence[playerIdx]) {
          b.classList.add('wrong');
          scheduleChallengeTimeout(() => closeChallenge(false), 180);
          return;
        }
        b.classList.add('lit');
        scheduleChallengeTimeout(() => b.classList.remove('lit'), 160);
        playerIdx += 1;
        status.textContent = `¡Repite los ${seqLen} botones! (${playerIdx}/${seqLen})`;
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
// Keyboard & Mouse Controls (Online Mode — clean reset between rounds!)
// ============================================================================
function resetKeys() {
  keys.w = false;
  keys.a = false;
  keys.s = false;
  keys.d = false;
  keys.jump = false;
  keys.crouch = false;
  keys.dash = false;
  lastWTapMs = 0;
  if (mode === 'playing' && !isDisplayHost) {
    socket.emit('player_input', { ...keys, yaw: camYaw });
  }
}

function emitInput() {
  if (mode !== 'playing' || isDisplayHost || activeChallenge) return;
  socket.emit('player_input', { ...keys, yaw: camYaw });
}

window.addEventListener('blur', resetKeys);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) resetKeys();
});

window.addEventListener('keydown', (e) => {
  if (mode !== 'playing' || isDisplayHost || activeChallenge) return;
  if (['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;

  const k = e.key.toLowerCase();
  let changed = false;
  if (k === 'w') {
    if (!e.repeat && !keys.w) {
      const now = performance.now();
      if (now - lastWTapMs <= 340) {
        keys.dash = true;
      }
    }
    keys.w = true;
    changed = true;
  }
  else if (k === 'a') { keys.a = true; changed = true; }
  else if (k === 's') { keys.s = true; changed = true; }
  else if (k === 'd') { keys.d = true; changed = true; }
  else if (e.code === 'Space') { e.preventDefault(); keys.jump = true; changed = true; }
  else if (e.key === 'Shift') { keys.crouch = true; changed = true; }
  else if (e.key === 'ArrowLeft') {
    e.preventDefault();
    socket.emit('player_melee', { side: 'left' });
    const rig = entityMaps.players.get(myId)?.getObjectByName('body')?.userData?.rig;
    if (rig && rig.punchTimer <= 0.02) { rig.punchTimer = 0.32; rig.punchSide = -1; }
  } else if (e.key === 'ArrowRight') {
    e.preventDefault();
    socket.emit('player_melee', { side: 'right' });
    const rig = entityMaps.players.get(myId)?.getObjectByName('body')?.userData?.rig;
    if (rig && rig.punchTimer <= 0.02) { rig.punchTimer = 0.32; rig.punchSide = 1; }
  }
  else if (k === 'r') socket.emit('player_interact');
  else if (k === 'q') socket.emit('player_use_basic');
  else if (k === 'e') socket.emit('player_use_challenge');

  if (changed) emitInput();
});

// Always process keyup regardless of mode so keys NEVER get stuck between rounds!
window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  let changed = false;
  if (k === 'w') {
    keys.w = false;
    keys.dash = false;
    lastWTapMs = performance.now();
    changed = true;
  }
  else if (k === 'a') { keys.a = false; changed = true; }
  else if (k === 's') { keys.s = false; changed = true; }
  else if (k === 'd') { keys.d = false; changed = true; }
  else if (e.code === 'Space') { keys.jump = false; changed = true; }
  else if (e.key === 'Shift') { keys.crouch = false; changed = true; }
  if (changed && mode === 'playing' && !isDisplayHost && !activeChallenge) emitInput();
});

function updateAimFromMouse() {
  if (!hasMouseAim || mode !== 'playing' || isDisplayHost || activeChallenge || !gameState) return;
  const myGroup = entityMaps.players.get(myId);
  const me = gameState.players.find((p) => p.id === myId);
  if (!me || !me.alive) return;

  raycaster.setFromCamera(mouseNdc, camera);
  if (raycaster.ray.intersectPlane(aimPlane, aimHitPoint)) {
    const px = myGroup ? myGroup.position.x : me.x;
    const pz = myGroup ? myGroup.position.z : me.z;
    const dx = aimHitPoint.x - px;
    const dz = aimHitPoint.z - pz;
    if (dx * dx + dz * dz > 0.04) camYaw = Math.atan2(dx, dz);
  }
}

window.addEventListener('mousemove', (e) => {
  mouseNdc.x = (e.clientX / window.innerWidth) * 2 - 1;
  mouseNdc.y = -(e.clientY / window.innerHeight) * 2 + 1;
  hasMouseAim = true;
  if (mode === 'playing' && !isDisplayHost && !activeChallenge) {
    updateAimFromMouse();
    emitInput();
  }
});

// ============================================================================
// Socket.IO Handlers
// ============================================================================
socket.on('error_msg', (msg) => showToast(msg));

socket.on('joined_room', ({ playerId, isDisplayHost: hostDisplay, room }) => {
  myId = playerId;
  isDisplayHost = Boolean(hostDisplay);
  roomState = room;
  if (isDisplayHost) {
    renderLocalLobby(room);
    setScreen('local_lobby');
  } else {
    renderOnlineLobby(room);
    setScreen('lobby');
  }
});

socket.on('room_update', (room) => {
  roomState = room;
  if (isDisplayHost) {
    renderLocalLobby(room);
    if (room.phase === 'lobby') setScreen('local_lobby');
  } else {
    renderOnlineLobby(room);
    if (room.phase === 'lobby' && mode !== 'howto') setScreen('lobby');
  }
});

socket.on('left_room', () => {
  roomState = null;
  gameState = null;
  isDisplayHost = false;
  clearMatchEntities();
  setScreen('modes');
});

socket.on('round_started', ({ staticRocks }) => {
  clearInterval(waitBarInterval);
  closeChallenge(null);
  resetKeys();
  clearMatchEntities();
  buildStaticRocks(staticRocks);
  setScreen('playing');
  connectVoicePeers();
});

socket.on('game_state', (state) => {
  gameState = state;
  if (mode === 'playing') updateHud(state);
});

socket.on('combat_fx', (fx) => {
  if (mode === 'playing' || mode === 'round_end') spawnCombatFx(fx);
});

socket.on('challenge_start', ({ duration, challenge }) => {
  if (!isDisplayHost) openChallenge(duration, challenge);
});

socket.on('challenge_timeout', () => {
  if (!isDisplayHost) {
    closeChallenge(null);
    showToast('Se agotó el tiempo del desafío.');
  }
});

socket.on('player_eliminated', ({ nickname }) => {
  showToast(`${nickname} eliminado`);
});

// Mockup 8: Crown Scoreboard + Organic Black Wait Bar
socket.on('round_ended', ({ roundNumber, winner, scoreboard, waitSeconds }) => {
  closeChallenge(null);
  resetKeys();
  document.getElementById('scoreboard-winner-line').textContent = winner
    ? stripAuroraAccents(`RONDA ${roundNumber} - ${winner.nickname} GANA UNA CORONA`)
    : `RONDA ${roundNumber} - EMPATE`;
  renderCrownRows(document.getElementById('scoreboard-rows'), scoreboard);

  const fill = document.getElementById('wait-bar-fill');
  fill.style.width = '0%';
  const startMs = Date.now();
  const totalMs = (waitSeconds || 6) * 1000;
  clearInterval(waitBarInterval);
  waitBarInterval = setInterval(() => {
    const pct = Math.min(100, ((Date.now() - startMs) / totalMs) * 100);
    fill.style.width = `${pct}%`;
    if (pct >= 100) clearInterval(waitBarInterval);
  }, 60);

  setScreen('round_end');
});

socket.on('match_ended', ({ winner, scoreboard, winHistory }) => {
  clearInterval(waitBarInterval);
  closeChallenge(null);
  resetKeys();
  document.getElementById('victory-winner').textContent = winner
    ? stripAuroraAccents(`${winner.nickname} ES EL LAST DUMMY STANDING`)
    : 'PARTIDA FINALIZADA';
  renderCrownRows(document.getElementById('victory-rows'), scoreboard);

  const histEl = document.getElementById('victory-history');
  histEl.innerHTML = '';
  winHistory.slice().reverse().forEach((h, idx) => {
    const li = document.createElement('li');
    li.textContent = `Partida #${winHistory.length - idx}: ${h.winner} (${h.roundsToWin} coronas)`;
    histEl.appendChild(li);
  });

  setScreen('match_end');
});

// ============================================================================
// Render Loop
// ============================================================================
const clock = new THREE.Clock();
let lastInputKeepalive = 0;

function animate() {
  requestAnimationFrame(animate);
  const dt = clock.getDelta();
  const elapsed = clock.elapsedTime;

  if (mode === 'playing' || mode === 'round_end') {
    if (gameState) {
      syncMatchScene(gameState, elapsed);

      const posBlend = Math.min(1, dt * 18);
      for (const group of entityMaps.players.values()) {
        if (!group.visible || !group.userData.anim) continue;
        const anim = group.userData.anim;
        group.position.lerp(anim.targetPos, posBlend);
        let dYaw = anim.targetYaw - group.rotation.y;
        while (dYaw > Math.PI) dYaw -= Math.PI * 2;
        while (dYaw < -Math.PI) dYaw += Math.PI * 2;
        group.rotation.y += dYaw * Math.min(1, dt * 16);

        const body = group.getObjectByName('body');
        if (body) updateGangBeastsRig(body, anim, dt, elapsed);
      }

      positionArenaCamera(dt, false);
      updateCombatFx(dt);
      if (camShake > 0.01) {
        const amp = camShake * 1.15;
        camera.position.x += (Math.random() - 0.5) * amp;
        camera.position.y += (Math.random() - 0.5) * amp * 0.7;
        camera.position.z += (Math.random() - 0.5) * amp;
      }
      updateAimFromMouse();

      if (!isDisplayHost && mode === 'playing') {
        const me = gameState.players.find((p) => p.id === myId);
        const myGroup = entityMaps.players.get(myId);
        if (me && me.alive) {
          const px = myGroup ? myGroup.position.x : me.x;
          const py = myGroup ? myGroup.position.y : me.y;
          const pz = myGroup ? myGroup.position.z : me.z;
          setAimRingColor(localAimGroup, me.color);
          localAimGroup.visible = true;
          localAimGroup.position.set(px, Math.max(py, 0.58) + 0.16, pz);
          localAimGroup.rotation.y = camYaw;
        } else {
          localAimGroup.visible = false;
        }
      } else {
        localAimGroup.visible = false;
      }
    }

    if (mode === 'playing' && !isDisplayHost && elapsed - lastInputKeepalive > 0.08) {
      lastInputKeepalive = elapsed;
      emitInput();
    }
  } else {
    if (showcasePlayerMesh) {
      updateGangBeastsRig(showcasePlayerMesh, { speed: 2.2, grounded: true, crouching: false }, dt, elapsed);
    }
    for (const s of slowSpinners) s.obj.rotation.y += dt * s.speed;
    orbitControls.update();
  }

  if (waterUniforms) {
    waterUniforms.uTime.value = elapsed;
    waterUniforms.uIslandScale.value =
      (mode === 'playing' || mode === 'round_end') && gameState ? gameState.islandScale : 1.0;

    const uPl = waterUniforms.uPlayers.value;
    let idx = 0;
    if ((mode === 'playing' || mode === 'round_end') && gameState) {
      for (const group of entityMaps.players.values()) {
        if (idx >= 10) break;
        const anim = group.userData.anim;
        if (group.visible && anim && anim.waterSubmerge > 0.02) {
          uPl[idx].set(group.position.x, group.position.z, anim.waterSubmerge, 1.0);
          idx++;
        }
      }
    }
    while (idx < 10) {
      uPl[idx].set(0, 0, 0, 0);
      idx++;
    }
  }

  renderer.render(scene, camera);
}

animate();

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
  if (mode === 'playing' || mode === 'round_end') {
    positionArenaCamera(0.016, true);
  }
  updateScrollHints();
});

/* Starlight Café avatar stage — VRM host (vpuppr-style puppet in browser).
   three r160 (engine/lib) + @pixiv/three-vrm 3.6.1 vendored in lib/.
   Model: Godette (SirRichard94, VRM adaptation Lyuma, CC-BY 3.0) — see
   assets/CREDITS.md. Host can swap any .vrm via ?avatar=<url> or panel.
   Exposes window.StarAvatar; game.js drives speech/emotion/dance. */
import * as THREE from 'three';
import { GLTFLoader } from './GLTFLoader.js';
import { VRMLoaderPlugin, VRMUtils } from './three-vrm.module.min.js';

const canvas = document.getElementById('sc-avatar');
const state = { ready: false, failed: false, talking: false, emotion: 'neutral',
  action: 'idle', model: '', expressions: [] };
let renderer, scene, camera, vrm, clock;
let talkUntil = 0, talkText = '', emotionUntil = 0, actionUntil = 0, actionStart = 0, actionDur = 2200;
let blinkAt = 2, blinkPhase = 0, camPunch = 0, lookTarget = { x: 0, y: 0 };
let camMode = 'idle', rimLight = null, rimLight2 = null;
const poseCur = { la: [0, 0, 1.25], ra: [0, 0, -1.25], lf: [-0.25, 0, 0], rf: [-0.25, 0, 0] };
function easePose(key, target, dt) {
  const k = 1 - Math.pow(0.0015, dt); // frame-rate independent smoothing
  poseCur[key] = poseCur[key].map((v, i) => v + (target[i] - v) * k);
  return poseCur[key];
}
const VISEMES = ['aa', 'ih', 'ou', 'ee', 'oh'];
const EMOTIONS = { happy: 'happy', joy: 'happy', fun: 'relaxed', relaxed: 'relaxed',
  surprised: 'surprised', sad: 'sad', angry: 'angry', neutral: 'neutral' };

function expr(name, v) {
  if (!vrm || !vrm.expressionManager) return;
  try { vrm.expressionManager.setValue(name, Math.max(0, Math.min(1, v))); } catch (e) { /* model lacks it */ }
}
function bone(name) {
  return vrm && vrm.humanoid ? vrm.humanoid.getNormalizedBoneNode(name) : null;
}
const REST = {}; // rest rotations captured after load
function captureRest() {
  ['hips', 'spine', 'chest', 'neck', 'head', 'leftUpperArm', 'leftLowerArm',
   'rightUpperArm', 'rightLowerArm', 'leftShoulder', 'rightShoulder'].forEach((n) => {
    const b = bone(n); if (b) REST[n] = b.rotation.clone();
  });
}
function setRot(name, x, y, z, k) {
  const b = bone(name), r = REST[name]; if (!b || !r) return;
  b.rotation.set(r.x + x * k, r.y + y * k, r.z + z * k);
}

async function loadModel(url) {
  state.ready = false; state.model = url;
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  const gltf = await loader.loadAsync(url);
  if (vrm) { scene.remove(vrm.scene); VRMUtils.deepDispose(vrm.scene); }
  vrm = gltf.userData.vrm;
  VRMUtils.rotateVRM0(vrm); // VRM0 faces -Z; base yaw PI (spin adds to it)
  vrm.scene.traverse((o) => { o.frustumCulled = false; });
  scene.add(vrm.scene);
  captureRest();
  state.expressions = vrm.expressionManager
    ? Object.keys(vrm.expressionManager.expressionMap || {}) : [];
  state.ready = true; state.failed = false;
  document.dispatchEvent(new CustomEvent('star-avatar-ready', { detail: state }));
}

function init() {
  try {
    renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  } catch (e) { state.failed = true; return; }
  renderer.setSize(1080, 1920, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(30, 1080 / 1920, 0.1, 50);
  camera.position.set(0, 1.28, 4.4);
  camera.lookAt(0, 1.02, 0);
  scene.add(new THREE.AmbientLight(0xfff2e0, 1.15));
  const key = new THREE.DirectionalLight(0xffffff, 2.2);
  key.position.set(1.5, 2.4, 2.5); scene.add(key);
  rimLight = new THREE.PointLight(0xff7ad9, 18, 8);
  rimLight.position.set(-1.6, 1.8, -0.6); scene.add(rimLight);
  rimLight2 = new THREE.PointLight(0x6ee7ff, 12, 8);
  rimLight2.position.set(1.7, 1.4, -0.4); scene.add(rimLight2);
  clock = new THREE.Clock();
  const params = new URLSearchParams(location.search);
  loadModel(params.get('avatar') || 'assets/godette.vrm').catch((e) => {
    state.failed = true; console.warn('VRM load failed, 2D fallback:', e && e.message);
    document.dispatchEvent(new CustomEvent('star-avatar-failed'));
  });
  renderer.setAnimationLoop(tick);
}

function tick() {
  const dt = Math.min(clock.getDelta(), 0.05);
  const t = clock.elapsedTime;
  if (vrm && state.ready) {
    const talking = performance.now() < talkUntil;
    state.talking = talking;
    // --- lip-sync: cycle visemes shaped by the spoken text
    if (talking) {
      const i = Math.floor(t * 11) % Math.max(1, talkText.length);
      const ch = (talkText[i] || 'a').toLowerCase();
      const open = 'aeiou'.includes(ch) ? 0.95 : ('bmp'.includes(ch) ? 0.08 : 0.55);
      const v = { a: 'aa', e: 'ee', i: 'ih', o: 'oh', u: 'ou' }[ch] || VISEMES[Math.floor(t * 7) % 5];
      VISEMES.forEach((n) => expr(n, n === v ? open * (0.75 + 0.25 * Math.sin(t * 23)) : 0));
    } else VISEMES.forEach((n) => expr(n, 0));
    // --- emotion (timed, decays to a gentle happy idle)
    const emo = performance.now() < emotionUntil ? state.emotion : 'happy';
    ['happy', 'relaxed', 'surprised', 'sad', 'angry'].forEach((n) =>
      expr(n, n === emo ? (emo === 'happy' && performance.now() >= emotionUntil ? 0.35 : 0.9) : 0));
    // --- blink
    if (t > blinkAt) { blinkPhase = 1; blinkAt = t + 1.8 + Math.random() * 2.8; }
    if (blinkPhase > 0) {
      blinkPhase = Math.max(0, blinkPhase - dt * 7);
      const bv = Math.sin((1 - blinkPhase) * Math.PI);
      if (state.emotion === 'happy' && performance.now() < emotionUntil && Math.random() < 0.002) {
        expr('blinkLeft', bv); expr('blink', 0); // occasional wink
      } else { expr('blink', bv); expr('blinkLeft', 0); }
    } else { expr('blink', 0); expr('blinkLeft', 0); }
    // --- body: idle sway + action poses, eased by action envelope
    const act = performance.now() < actionUntil ? state.action : 'idle';
    const sway = Math.sin(t * 1.6) * 0.035;
    const bounce = act === 'dance' ? Math.abs(Math.sin(t * 7)) * 0.09
      : act === 'cheer' ? Math.abs(Math.sin(t * 9)) * 0.06 : Math.sin(t * 1.6) * 0.012;
    const hips = bone('hips');
    if (hips) { hips.position.y = (REST.hipsY ?? (REST.hipsY = hips.position.y)) + bounce;
      hips.rotation.y = (REST.hips ? REST.hips.y : 0) + sway * 1.4 +
        (act === 'spin' ? Math.sin(Math.min(1, 1 - (actionUntil - performance.now()) / 900) * Math.PI * 2) * 0 : 0); }
    if (vrm.scene) {
      const baseYaw = vrm.meta && vrm.meta.metaVersion === '0' ? Math.PI : 0;
      if (act === 'spin') {
        const p = Math.min(1, (performance.now() - actionStart) / 1100);
        const eased = 1 - Math.pow(1 - p, 3);
        vrm.scene.rotation.y = baseYaw + eased * Math.PI * 2;
      } else vrm.scene.rotation.y = baseYaw;
    }
    setRot('spine', act === 'bow' ? 0.55 : 0.03 + (talking ? Math.sin(t * 5) * 0.02 : 0), sway, sway * 0.6, 1);
    const wanderX = talking ? 0 : Math.sin(t * 0.37) * 0.16 + Math.sin(t * 0.13) * 0.1;
    const tilt = act === 'think' ? 0.22 : act === 'sleepy' ? 0.3 :
      act === 'dance' ? Math.sin(t * 7) * 0.12 : Math.sin(t * 1.1) * 0.03;
    setRot('head', (talking ? Math.sin(t * 6.3) * 0.045 : Math.sin(t * 0.9) * 0.03) - lookTarget.y * 0.18 +
      (act === 'sleepy' ? 0.28 : 0),
      lookTarget.x * 0.35 + wanderX + Math.sin(t * 0.7) * 0.05, tilt, 1);
    // arms: rest is T-pose-ish for VRM0 normalized; fold down, then pose
    const fold = 1.25;
    let la = [0, 0, fold], ra = [0, 0, -fold], lf = [-0.25, 0, 0], rf = [-0.25, 0, 0];
    if (act === 'wave') { ra = [0, 0, -2.7]; rf = [0, 0, Math.sin(t * 10) * 0.55 - 0.3]; }
    if (act === 'cheer' || act === 'dance') {
      const s = Math.sin(t * (act === 'dance' ? 7 : 9));
      la = [s * 0.7, 0, fold + 1.9 + s * 0.5]; ra = [-s * 0.7, 0, -fold - 1.9 + s * 0.5];
      lf = [-0.6, 0, 0]; rf = [-0.6, 0, 0];
    }
    if (act === 'point') { ra = [-1.35, 0, -0.25]; rf = [-0.1, 0, 0]; }
    if (act === 'bow') { la = [0.4, 0, fold - 0.3]; ra = [0.4, 0, -fold + 0.3]; }
    if (act === 'heart') { // both hands up-in, heart-ish frame by the face
      la = [-0.5, 0, fold + 1.55]; ra = [-0.5, 0, -fold - 1.55];
      lf = [-1.15, 0, 0.5]; rf = [-1.15, 0, -0.5];
    }
    if (act === 'clap') {
      const c = Math.abs(Math.sin(t * 11)) * 0.35;
      la = [-1.15, 0, fold - 0.75 + c]; ra = [-1.15, 0, -fold + 0.75 - c];
      lf = [-0.35, 0, 0]; rf = [-0.35, 0, 0];
    }
    if (act === 'shrug') {
      la = [0, 0, fold + 0.75]; ra = [0, 0, -fold - 0.75];
      lf = [-0.9, 0, 0]; rf = [-0.9, 0, 0];
    }
    if (act === 'think') { // hand to chin, other arm folded
      ra = [-0.55, 0, -fold + 0.55]; rf = [-2.15, 0, 0];
      la = [-0.5, 0, fold - 0.8]; lf = [-1.5, 0, 0];
    }
    if (act === 'mic') { // holding an invisible mic, singing sway
      ra = [-0.75, 0, -fold + 0.45]; rf = [-1.95, 0, 0];
      la = [Math.sin(t * 3.4) * 0.4, 0, fold + 0.9 + Math.sin(t * 3.4) * 0.35];
      lf = [-0.5, 0, 0];
    }
    if (act === 'sleepy') { la = [0.25, 0, fold - 0.15]; ra = [0.25, 0, -fold + 0.15]; }
    if (act === 'kiss') { // blow a kiss: hand to lips, then extend out
      const p = Math.min(1, (performance.now() - actionStart) / 1500);
      const out = p < 0.42 ? 0 : Math.min(1, (p - 0.42) / 0.3);
      ra = [-0.55 - out * 0.95, 0, -fold + 0.55 + out * 0.35];
      rf = [-2.15 + out * 1.95, 0, 0];
      la = [-0.4, 0, fold + 0.75]; lf = [-0.7, 0, 0];
    }
    if (talking && act === 'idle') { // conversational hand gestures
      lf = [-0.25 - Math.max(0, Math.sin(t * 3.1)) * 0.7, 0, 0];
      rf = [-0.25 - Math.max(0, Math.cos(t * 2.7)) * 0.7, 0, 0];
    }
    const ela = easePose('la', la, dt), era = easePose('ra', ra, dt);
    const elf = easePose('lf', lf, dt), erf = easePose('rf', rf, dt);
    setRot('leftUpperArm', ela[0], ela[1], ela[2], 1);
    setRot('rightUpperArm', era[0], era[1], era[2], 1);
    setRot('leftLowerArm', elf[0], elf[1], elf[2], 1);
    setRot('rightLowerArm', erf[0], erf[1], erf[2], 1);
    vrm.update(dt);
  }
  // camera punch-in on gifts, eases back
  camPunch *= Math.pow(0.25, dt);
  const modeZ = camMode === 'song' ? 4.08 : camMode === 'close' ? 3.62 : 4.4;
  const modeY = camMode === 'close' ? 1.42 : 1.28;
  const swayX = camMode === 'song' ? Math.sin(t * 1.4) * 0.22 : Math.sin(t * 0.4) * 0.05;
  camera.position.x += (swayX - camera.position.x) * (1 - Math.pow(0.01, dt));
  camera.position.z += ((modeZ - camPunch * 0.55) - camera.position.z) * (1 - Math.pow(0.005, dt));
  camera.position.y += ((modeY + camPunch * 0.12) - camera.position.y) * (1 - Math.pow(0.005, dt));
  camera.lookAt(0, 1.02 + camPunch * 0.1 + (camMode === 'close' ? 0.16 : 0), 0);
  renderer.render(scene, camera);
}

window.StarAvatar = {
  state,
  say(text, ms) { talkText = String(text || ''); talkUntil = performance.now() + (ms || 1600); },
  stopTalking() { talkUntil = 0; },
  setEmotion(name, ms) { state.emotion = EMOTIONS[name] || 'happy';
    emotionUntil = performance.now() + (ms || 2600); },
  act(name, ms) { state.action = name; actionDur = ms || 2200; actionStart = performance.now(); actionUntil = actionStart + actionDur; },
  punch(amount) { camPunch = Math.min(1, camPunch + (amount || 0.6)); },
  look(x, y) { lookTarget = { x: Math.max(-1, Math.min(1, x)), y: Math.max(-1, Math.min(1, y)) }; },
  loadModel(url) { return loadModel(url); },
  setCamera(mode) { camMode = mode || 'idle'; state.camera = camMode; },
  setTheme(th) {
    if (!th) return;
    if (rimLight && th.rim) rimLight.color.setHex(th.rim);
    if (rimLight2 && th.accent) rimLight2.color.set(th.accent);
    state.theme = th.id || '';
  }
};
init();

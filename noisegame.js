/* =============================================
   noisegame.js – Balloon Noise Game v3
   Admin = Host (controls mic, broadcasts state)
   User  = Viewer (reads Firebase, mirrors UI)
   ============================================= */

/* ════════════════════════════════════════════
   FIREBASE PATH  →  noisegame/state
   {
     running   : bool,
     room      : string,
     threshold : number,
     currentDb : number,
     popped    : { [studentId]: true },
     updatedAt : number
   }
   ════════════════════════════════════════════ */

const NG_FB_PATH = 'noisegame/state';

const NG = {
  /* mic / audio */
  audioCtx   : null,
  analyser   : null,
  sfxCtx     : null,
  micStream  : null,
  animFrame  : null,

  /* game state (local) */
  running    : false,
  room       : 'all',
  threshold  : 65,
  balloons   : {},     // { studentId: { popped, el, phase } }
  lastDb     : 0,
  warnPlayed : false,

  /* role */
  isHost     : false,  // true only for admin
  fbListener : null,   // Firebase .on() unsubscribe handle
};

/* ─── Helpers ─────────────────────────────── */
function ngFbRef() {
  if (typeof firebase !== 'undefined' && firebase.database) {
    return firebase.database().ref(NG_FB_PATH);
  }
  return null;
}

function ngIsAdmin() {
  // getCurrentStudent lives in app.js
  if (typeof getCurrentStudent === 'function') {
    const s = getCurrentStudent();
    return s && s.isAdmin === true;
  }
  return false;
}

/* ─── Init when section shown ─────────────── */
function ngInit() {
  NG.isHost = ngIsAdmin();
  ngRenderControls();   // show/hide controls based on role
  ngRenderRoleBadge();  // show role indicator
  ngRenderBalloons();
  ngSubscribeFirebase(); // both roles listen for state
}

function ngRenderRoleBadge() {
  const badge   = document.getElementById('ng-role-badge');
  const notice  = document.getElementById('ng-viewer-notice');
  if (NG.isHost) {
    if (badge) {
      badge.style.display = 'inline-flex';
      badge.innerHTML = '🎙️ คุณคือ <strong>Host</strong> — ควบคุมเกมได้';
      badge.className = 'ng-role-badge ng-role-host';
    }
    if (notice) notice.style.display = 'none';
  } else {
    if (badge) {
      badge.style.display = 'inline-flex';
      badge.innerHTML = '👁️ คุณอยู่ใน <strong>โหมดผู้ชม</strong>';
      badge.className = 'ng-role-badge ng-role-viewer';
    }
    if (notice) notice.style.display = 'flex';
    const statusEl = document.getElementById('ng-status');
    if (statusEl) statusEl.textContent = '⏳ รอ Admin เริ่มเกม...';
  }
}

/* ─── Render controls (hide for users) ────── */
function ngRenderControls() {
  const ctrlEl   = document.querySelector('.noisegame-controls');
  const meterEl  = document.getElementById('ng-meter-wrap');

  if (!ctrlEl) return;

  if (NG.isHost) {
    ctrlEl.style.display = '';
    // Meter visible for host only
    if (meterEl) meterEl.style.display = '';
    // Update room buttons state
    ngRefreshRoomBtns();
  } else {
    ctrlEl.style.display = 'none';
    // User sees a "waiting" meter (read-only, populated from Firebase)
    if (meterEl) meterEl.style.display = '';
  }
}

function ngRefreshRoomBtns() {
  document.querySelectorAll('.ng-room-btn').forEach(b => b.classList.remove('active'));
  const idMap = {
    all: 'ng-room-all',
    'ปวช.2/8':  'ng-room-1',
    'ปวช.2/9':  'ng-room-2',
    'ปวช.2/10': 'ng-room-3'
  };
  const btn = document.getElementById(idMap[NG.room] || 'ng-room-all');
  if (btn) btn.classList.add('active');
}

/* ─── Firebase subscribe ───────────────────── */
function ngSubscribeFirebase() {
  const ref = ngFbRef();
  if (!ref) return;

  // Remove old listener if any
  if (NG.fbListener) {
    ngFbRef().off('value', NG.fbListener);
    NG.fbListener = null;
  }

  NG.fbListener = ref.on('value', snap => {
    const state = snap.val();
    if (!state) return;

    if (NG.isHost) return; // host drives its own loop, ignores Firebase updates

    // ── User: mirror admin state
    const prevRunning = NG.running;
    NG.running   = !!state.running;
    NG.room      = state.room      || 'all';
    NG.threshold = state.threshold || 65;
    const db     = state.currentDb  || 0;
    NG.lastDb    = db;

    // Update room button display (users can see but not click)
    ngRefreshRoomBtns();

    // Update DB label
    const dbVal = document.getElementById('ng-db-val');
    if (dbVal) dbVal.textContent = NG.threshold;
    const slider = document.getElementById('ng-db-slider');
    if (slider) slider.value = NG.threshold;

    // Update meter
    ngUpdateMeter(db);

    // Render balloons if room changed or just started
    if (!prevRunning || state.room !== NG.room) {
      ngRenderBalloons();
    }

    // Update status label
    const statusEl = document.getElementById('ng-status');
    if (statusEl) {
      if (!NG.running) {
        statusEl.textContent = '⏳ รอ Admin เริ่มเกม...';
      } else {
        const warnZone = NG.threshold * 0.82;
        if (db >= NG.threshold) {
          statusEl.textContent = '💥 เสียงดังเกินกำหนด! ลูกโป่งกำลังแตก...';
        } else if (db >= warnZone) {
          statusEl.innerHTML = `⚠️ <span style="color:#FF8E53">ใกล้ถึงขีดจำกัดแล้ว! ${db} dB</span>  |  ขีดจำกัด: ${NG.threshold} dB`;
        } else {
          statusEl.textContent = `🎙️ Host กำลังฟังเสียง: ${db} dB  |  ขีดจำกัด: ${NG.threshold} dB`;
        }
      }
    }

    // Animate balloons from Firebase dB
    if (NG.running) {
      const intensity = db / 100;
      Object.entries(NG.balloons).forEach(([id, b]) => {
        if (!b.popped) ngAnimateBalloon(b, intensity, id);
      });
    } else {
      // Stop JS animations for users when game not running
      Object.values(NG.balloons).forEach(b => {
        if (b.el && !b.popped) {
          b.el.style.transform = '';
          b.el.style.animation = '';
        }
      });
    }

    // Process pops from Firebase
    const fbPopped = state.popped || {};
    Object.keys(fbPopped).forEach(id => {
      const b = NG.balloons[id];
      if (b && !b.popped) {
        // Slight random delay per balloon for visual stagger
        setTimeout(() => ngPopBalloon(id, true), Math.random() * 300);
      }
    });
  });
}

/* ─── Unsubscribe Firebase ─────────────────── */
function ngUnsubscribeFirebase() {
  const ref = ngFbRef();
  if (ref && NG.fbListener) {
    ref.off('value', NG.fbListener);
    NG.fbListener = null;
  }
}

/* ─── HOST: Push state to Firebase ─────────── */
function ngPushState(extra = {}) {
  const ref = ngFbRef();
  if (!ref) return;
  ref.update({
    running    : NG.running,
    room       : NG.room,
    threshold  : NG.threshold,
    currentDb  : NG.lastDb,
    updatedAt  : firebase.database.ServerValue.TIMESTAMP,
    ...extra
  });
}

/* ─── HOST: Broadcast a single balloon pop ── */
function ngPushPop(studentId) {
  const ref = ngFbRef();
  if (!ref) return;
  ref.child('popped/' + studentId).set(true);
}

/* ─── HOST: Clear all pops from Firebase ─── */
function ngClearFbPops() {
  const ref = ngFbRef();
  if (!ref) return;
  ref.update({ popped: null, currentDb: 0, running: false });
}

/* ═══════════════════════════════════════════
   CONTROLS  (Admin / Host only)
   ═══════════════════════════════════════════ */
function ngSelectRoom(room) {
  if (!NG.isHost) return;
  NG.room = room;
  ngRefreshRoomBtns();
  ngRenderBalloons();
  if (NG.running) ngPushState();
}

function ngUpdateDbLabel(val) {
  if (!NG.isHost) return;
  NG.threshold = parseInt(val);
  document.getElementById('ng-db-val').textContent = val;
  if (NG.running) ngPushState();
}

/* ─── HOST Start / Stop ─────────────────────── */
async function ngStart() {
  if (!NG.isHost) return;
  if (NG.running) { ngStop(); return; }

  const btn = document.getElementById('ng-btn-start');
  btn.textContent = '⏹ หยุดเกม';
  btn.classList.add('ng-btn-stop');

  const statusEl = document.getElementById('ng-status');
  if (statusEl) statusEl.textContent = '🎙️ กำลังฟังเสียงอยู่...';

  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
    NG.micStream = stream;
    NG.audioCtx  = new (window.AudioContext || window.webkitAudioContext)();
    NG.analyser  = NG.audioCtx.createAnalyser();
    NG.analyser.fftSize = 512;
    NG.analyser.smoothingTimeConstant = 0.7;
    const source = NG.audioCtx.createMediaStreamSource(stream);
    source.connect(NG.analyser);

    NG.running   = true;
    NG.warnPlayed = false;

    ngRenderBalloons();
    ngPushState({ popped: null });  // clear pops for fresh game
    ngLoop();
  } catch (err) {
    if (statusEl) statusEl.textContent = '❌ ไม่สามารถเข้าถึงไมค์ได้: ' + err.message;
    btn.textContent = '🎙️ เริ่มเกม';
    btn.classList.remove('ng-btn-stop');
  }
}

function ngStop() {
  if (!NG.isHost) return;
  NG.running = false;

  if (NG.animFrame) cancelAnimationFrame(NG.animFrame);
  if (NG.micStream) NG.micStream.getTracks().forEach(t => t.stop());
  if (NG.audioCtx)  NG.audioCtx.close().catch(() => {});
  NG.audioCtx  = null;
  NG.analyser  = null;
  NG.micStream = null;

  // Reset balloon styles
  Object.values(NG.balloons).forEach(b => {
    if (b.el && !b.popped) {
      b.el.style.transform = '';
      b.el.style.animation = '';
      const body = b.el.querySelector('.ng-balloon-body');
      if (body) { body.style.transform = ''; body.style.filter = ''; }
    }
  });

  const btn = document.getElementById('ng-btn-start');
  if (btn) { btn.textContent = '🎙️ เริ่มเกม'; btn.classList.remove('ng-btn-stop'); }
  const statusEl = document.getElementById('ng-status');
  if (statusEl) statusEl.textContent = 'กด "เริ่มเกม" เพื่อเปิดไมค์';

  const bar = document.getElementById('ng-meter-bar');
  if (bar) { bar.style.width = '0%'; bar.style.background = ''; }
  const label = document.getElementById('ng-meter-label');
  if (label) label.textContent = '0 dB';

  ngPushState({ currentDb: 0 });  // broadcast stop to users
}

function ngReset() {
  if (!NG.isHost) return;
  ngStop();
  Object.keys(NG.balloons).forEach(id => { NG.balloons[id].popped = false; });
  ngClearFbPops();       // wipe popped map on Firebase
  ngRenderBalloons();
  const statusEl = document.getElementById('ng-status');
  if (statusEl) statusEl.textContent = 'กด "เริ่มเกม" เพื่อเปิดไมค์';
}

/* ═══════════════════════════════════════════
   HOST AUDIO LOOP
   ═══════════════════════════════════════════ */
let _ngFbThrottle = 0; // throttle Firebase writes

function ngLoop() {
  if (!NG.running || !NG.analyser) return;

  const data = new Uint8Array(NG.analyser.frequencyBinCount);
  NG.analyser.getByteFrequencyData(data);

  let sum = 0;
  for (let i = 0; i < data.length; i++) sum += data[i] * data[i];
  const rms = Math.sqrt(sum / data.length);
  const db  = rms === 0 ? 0 : Math.min(100, Math.round(20 * Math.log10(rms / 6 + 1)));
  NG.lastDb = db;

  // ── Meter
  ngUpdateMeter(db);

  // ── Warning sound
  const warnZone = NG.threshold * 0.82;
  if (db >= warnZone && db < NG.threshold && !NG.warnPlayed) {
    NG.warnPlayed = true;
    ngPlayWarnSound();
  }
  if (db < warnZone) NG.warnPlayed = false;

  // ── Animate host-local balloons
  const intensity = db / 100;
  Object.entries(NG.balloons).forEach(([id, b]) => {
    if (!b.popped) ngAnimateBalloon(b, intensity, id);
  });

  // ── Status
  const statusEl = document.getElementById('ng-status');
  if (statusEl) {
    if (db >= NG.threshold) {
      statusEl.textContent = '💥 เสียงดังเกินกำหนด! ลูกโป่งกำลังแตก...';
    } else if (db >= warnZone) {
      statusEl.innerHTML = `⚠️ <span style="color:#FF8E53">ใกล้ถึงขีดจำกัดแล้ว! ${db} dB</span>  |  ขีดจำกัด: ${NG.threshold} dB`;
    } else {
      statusEl.textContent = `🎙️ ระดับเสียง: ${db} dB  |  ขีดจำกัด: ${NG.threshold} dB`;
    }
  }

  // ── Push to Firebase (throttled to ~10x/sec)
  const now = Date.now();
  if (now - _ngFbThrottle > 100) {
    _ngFbThrottle = now;
    ngPushState();
  }

  // ── Pop check
  if (db >= NG.threshold) {
    Object.keys(NG.balloons).forEach(id => {
      if (!NG.balloons[id].popped) {
        ngPopBalloon(id);
        ngPushPop(id);  // broadcast pop to Firebase
      }
    });
  }

  NG.animFrame = requestAnimationFrame(ngLoop);
}

/* ─── Meter bar helper ───────────────────── */
function ngUpdateMeter(db) {
  const pct = Math.min((db / 100) * 100, 100);
  const bar  = document.getElementById('ng-meter-bar');
  if (bar) {
    bar.style.width = pct + '%';
    const hue = Math.max(0, 120 - db * 1.3);
    bar.style.background = `linear-gradient(90deg,hsl(${hue},90%,40%),hsl(${hue},100%,60%))`;
  }
  const label = document.getElementById('ng-meter-label');
  if (label) label.textContent = db + ' dB';
}

/* ═══════════════════════════════════════════
   BALLOON RENDERING
   ═══════════════════════════════════════════ */
function ngRenderBalloons() {
  const grid = document.getElementById('ng-balloons-grid');
  if (!grid) return;

  const db      = loadDB();
  let students  = db.students.slice();
  if (NG.room !== 'all') students = students.filter(s => s.room === NG.room);

  const newMap = {};
  students.forEach(s => {
    const existing = NG.balloons[s.id];
    newMap[s.id] = existing
      ? { popped: existing.popped, el: null, phase: existing.phase }
      : { popped: false, el: null, phase: Math.random() * Math.PI * 2 };
  });
  NG.balloons = newMap;

  const COLORS = [
    ['#FF6B9D','#C44DFF'], ['#FF8E53','#FE3752'], ['#6C63FF','#3EC6E0'],
    ['#43e97b','#38f9d7'], ['#f7971e','#FFD200'], ['#a18cd1','#fbc2eb'],
    ['#00C9FF','#92FE9D'], ['#fa709a','#fee140'], ['#FF9A9E','#FAD0C4'],
    ['#A1C4FD','#C2E9FB'],
  ];

  grid.innerHTML = '';
  students.forEach((s, i) => {
    const b = NG.balloons[s.id];
    const avatarUrl  = typeof getStudentAvatarUrl === 'function' ? getStudentAvatarUrl(s.id) : null;
    const avatarChar = typeof getAvatarChar === 'function'
      ? getAvatarChar(s.nickname || s.firstname)
      : (s.nickname || s.firstname || '?')[0].toUpperCase();
    const [c1, c2] = COLORS[i % COLORS.length];

    const card = document.createElement('div');
    card.className = 'ng-balloon-card' + (b.popped ? ' ng-popped' : '');
    card.id = 'ng-card-' + s.id;
    if (NG.running && !b.popped) card.style.animation = 'none';

    const avatarHtml = avatarUrl
      ? `<img src="${avatarUrl}" class="ng-balloon-avatar-img" alt="${s.nickname}">`
      : `<div class="ng-balloon-avatar-char">${avatarChar}</div>`;

    card.innerHTML = `
      <div class="ng-balloon-wrap">
        <div class="ng-balloon-body" style="--c1:${c1};--c2:${c2}${b.popped ? ';opacity:0' : ''}">
          <div class="ng-balloon-face">${avatarHtml}</div>
          <div class="ng-balloon-sheen"></div>
        </div>
        <div class="ng-balloon-tip" style="background:${c1}"></div>
        <div class="ng-balloon-knot" style="border-top-color:${c1}"></div>
        <div class="ng-balloon-string"></div>
        <div class="ng-balloon-boom" style="display:${b.popped ? 'flex' : 'none'}">💥</div>
      </div>
      <div class="ng-balloon-name">${s.nickname || s.firstname}</div>
      <div class="ng-balloon-room">${s.room}</div>
    `;

    b.el = card;
    grid.appendChild(card);
  });

  ngUpdateScore();
}

/* ─── Per-frame balloon movement ────────── */
function ngAnimateBalloon(b, intensity, id) {
  if (!b.el) return;
  if (b.phase === undefined) b.phase = Math.random() * Math.PI * 2;
  const t = Date.now() / 1000;

  const floatY    = Math.sin(t * 1.4 + b.phase) * (6 + intensity * 14);
  const floatRot  = Math.sin(t * 0.9 + b.phase) * (2 + intensity * 7);
  const pulseScale = 1 + Math.sin(t * 6 + b.phase) * (intensity * 0.07);

  b.el.style.transform  = `translateY(${floatY}px) rotate(${floatRot}deg)`;
  b.el.style.transition = 'transform 0.05s linear';

  const body = b.el.querySelector('.ng-balloon-body');
  if (body) {
    body.style.transform  = `scale(${pulseScale})`;
    body.style.transition = 'transform 0.05s linear';
    if (intensity > 0.6) {
      const glow = Math.round((intensity - 0.6) * 200);
      body.style.filter = `brightness(${1 + intensity * 0.3}) drop-shadow(0 0 ${glow / 12}px rgba(255,80,80,0.7))`;
    } else {
      body.style.filter = `brightness(${1 + intensity * 0.15})`;
    }
  }
}

/* ─── Pop a balloon ─────────────────────── */
function ngPopBalloon(studentId, fromFirebase = false) {
  const b = NG.balloons[studentId];
  if (!b || b.popped) return;
  b.popped = true;

  // Sound effect (with stagger for visual appeal)
  setTimeout(() => ngPlayPopSound(), Math.random() * 250);

  const card = document.getElementById('ng-card-' + studentId);
  if (!card) return;

  card.style.animation  = 'none';
  card.style.transform  = '';
  card.classList.add('ng-shaking');

  setTimeout(() => {
    card.classList.remove('ng-shaking');
    card.classList.add('ng-popped');
    const body = card.querySelector('.ng-balloon-body');
    const boom = card.querySelector('.ng-balloon-boom');
    if (body) {
      body.style.transition = 'opacity 0.25s ease, transform 0.25s ease';
      body.style.opacity    = '0';
      body.style.transform  = 'scale(1.6)';
    }
    if (boom) { boom.style.display = 'flex'; boom.classList.add('ng-boom-anim'); }
    ngUpdateScore();

    // All-clear chime + random student popup
    const allPopped = Object.values(NG.balloons).every(x => x.popped);
    if (allPopped) {
      setTimeout(() => ngPlayClearSound(), 400);
      const statusEl = document.getElementById('ng-status');
      if (statusEl) statusEl.textContent = '🎉 ลูกโป่งแตกหมดแล้ว!';
      setTimeout(() => ngShowRandomPopup(), 700);
    }
  }, 280);
}

/* ─── Score ─────────────────────────────── */
function ngUpdateScore() {
  const total  = Object.keys(NG.balloons).length;
  const popped = Object.values(NG.balloons).filter(b => b.popped).length;
  const aliveEl  = document.getElementById('ng-alive-count');
  const poppedEl = document.getElementById('ng-popped-count');
  if (aliveEl)  aliveEl.textContent  = total - popped;
  if (poppedEl) poppedEl.textContent = popped;
}

/* ═══════════════════════════════════════════
   SOUND EFFECTS (Web Audio Synthesis)
   ═══════════════════════════════════════════ */
function ngGetSfxCtx() {
  if (!NG.sfxCtx || NG.sfxCtx.state === 'closed') {
    NG.sfxCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (NG.sfxCtx.state === 'suspended') NG.sfxCtx.resume();
  return NG.sfxCtx;
}

function ngPlayPopSound() {
  try {
    const ctx = ngGetSfxCtx(), t = ctx.currentTime;
    const master = ctx.createGain();
    master.gain.setValueAtTime(3.5, t);  // LOUD master gain
    master.connect(ctx.destination);

    // ── Layer 1: Sharp crack (white noise, very short)
    const crackSize = Math.floor(ctx.sampleRate * 0.05);
    const crackBuf  = ctx.createBuffer(1, crackSize, ctx.sampleRate);
    const crackData = crackBuf.getChannelData(0);
    for (let i = 0; i < crackSize; i++) crackData[i] = (Math.random() * 2 - 1);
    const crack = ctx.createBufferSource();
    crack.buffer = crackBuf;
    const crackGain = ctx.createGain();
    crackGain.gain.setValueAtTime(2.5, t);
    crackGain.gain.exponentialRampToValueAtTime(0.001, t + 0.05);
    crack.connect(crackGain); crackGain.connect(master);
    crack.start(t); crack.stop(t + 0.05);

    // ── Layer 2: Big noise rumble (longer decay)
    const rumbleSize = Math.floor(ctx.sampleRate * 0.4);
    const rumbleBuf  = ctx.createBuffer(1, rumbleSize, ctx.sampleRate);
    const rumbleData = rumbleBuf.getChannelData(0);
    for (let i = 0; i < rumbleSize; i++) rumbleData[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / rumbleSize, 2);
    const rumble = ctx.createBufferSource();
    rumble.buffer = rumbleBuf;
    const lpf = ctx.createBiquadFilter();
    lpf.type = 'lowpass'; lpf.frequency.setValueAtTime(800, t); lpf.frequency.exponentialRampToValueAtTime(60, t + 0.35);
    const rumbleGain = ctx.createGain();
    rumbleGain.gain.setValueAtTime(1.8, t);
    rumbleGain.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
    rumble.connect(lpf); lpf.connect(rumbleGain); rumbleGain.connect(master);
    rumble.start(t); rumble.stop(t + 0.4);

    // ── Layer 3: Pitched BOOM thud (sub-bass punch)
    const boom = ctx.createOscillator();
    boom.type = 'sine';
    boom.frequency.setValueAtTime(180, t);
    boom.frequency.exponentialRampToValueAtTime(28, t + 0.25);
    const boomGain = ctx.createGain();
    boomGain.gain.setValueAtTime(3.0, t);
    boomGain.gain.exponentialRampToValueAtTime(0.001, t + 0.28);
    boom.connect(boomGain); boomGain.connect(master);
    boom.start(t); boom.stop(t + 0.28);

    // ── Layer 4: High snap click (attack transient)
    const snap = ctx.createOscillator();
    snap.type = 'square';
    snap.frequency.setValueAtTime(1200, t);
    snap.frequency.exponentialRampToValueAtTime(80, t + 0.03);
    const snapGain = ctx.createGain();
    snapGain.gain.setValueAtTime(1.5, t);
    snapGain.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    snap.connect(snapGain); snapGain.connect(master);
    snap.start(t); snap.stop(t + 0.03);
  } catch (e) {}
}

function ngPlayWarnSound() {
  try {
    const ctx = ngGetSfxCtx(), t = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(440, t);
    osc.frequency.setValueAtTime(380, t + 0.05);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.18, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    osc.connect(g); g.connect(ctx.destination);
    osc.start(t); osc.stop(t + 0.18);
  } catch (e) {}
}

function ngPlayClearSound() {
  try {
    const ctx = ngGetSfxCtx();
    [523, 659, 784, 1047].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const g   = ctx.createGain();
      const t   = ctx.currentTime + i * 0.12;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, t);
      g.gain.setValueAtTime(0.3, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
      osc.connect(g); g.connect(ctx.destination);
      osc.start(t); osc.stop(t + 0.3);
    });
  } catch (e) {}
}


/* -------------------------------------------
   RANDOM STUDENT POPUP
   ------------------------------------------- */
function ngShowRandomPopup() {
  var db2 = loadDB();
  var poppedIds = Object.keys(NG.balloons).filter(function(id){ return NG.balloons[id].popped; });
  if (!poppedIds.length) return;
  var chosenId = poppedIds[Math.floor(Math.random() * poppedIds.length)];
  var student  = db2.students.find(function(s){ return s.id === chosenId; });
  if (!student) return;

  var avatarUrl  = (typeof getStudentAvatarUrl === 'function') ? getStudentAvatarUrl(chosenId) : null;
  var avatarChar = (typeof getAvatarChar === 'function') ? getAvatarChar(student.nickname || student.firstname) : (student.nickname || student.firstname||'?')[0].toUpperCase();
  var idx2 = db2.students.findIndex(function(s){ return s.id === chosenId; });
  var avatarBg = (typeof getAvatarBg === 'function') ? getAvatarBg(idx2) : 'linear-gradient(135deg,#FF6B9D,#C44DFF)';
  var avatarHtml = avatarUrl
    ? '<img src="'+avatarUrl+'" class="ngp-avatar-img" alt="'+(student.nickname||'')+'">'
    : '<div class="ngp-avatar-char" style="background:'+avatarBg+'">'+avatarChar+'</div>';

  var old2 = document.getElementById('ng-random-popup');
  if (old2) old2.remove();

  var overlay = document.createElement('div');
  overlay.id = 'ng-random-popup';
  overlay.className = 'ngp-overlay';
  overlay.innerHTML =
    '<div class="ngp-card" id="ngp-card">' +
    '<div class="ngp-confetti-wrap" id="ngp-confetti"></div>' +
    '<div class="ngp-boom-icon">&#x1F4A5;</div>' +
    '<div class="ngp-label">&#x1F388; ลูกโป่งพุ่งหา...</div>' +
    '<div class="ngp-avatar-wrap">'+avatarHtml+'</div>' +
    '<div class="ngp-name">'+(student.nickname||student.firstname)+'</div>' +
    '<div class="ngp-fullname">'+student.firstname+' '+(student.lastname||'')+'</div>' +
    '<div class="ngp-room-badge">'+student.room+'</div>' +
    '<div class="ngp-tagline">&#x1F514; ระวังด้วยนะ! เสียงดังเกินไปแล้ว</div>' +
    '<button class="ngp-close-btn" onclick="document.getElementById(\'ng-random-popup\').remove()">&#x2715; ปิด</button>' +
    '</div>';
  document.body.appendChild(overlay);

  var cEl = document.getElementById('ngp-confetti');
  if (cEl) {
    var cols = ['#FF6B9D','#FFD200','#43e97b','#3EC6E0','#C44DFF','#FF8E53'];
    for (var ci=0; ci<40; ci++) {
      var cp = document.createElement('div');
      cp.className = 'ngp-confetti-piece';
      cp.style.cssText = 'left:'+(Math.random()*100)+'%;background:'+cols[Math.floor(Math.random()*cols.length)]+';width:'+(6+Math.random()*8)+'px;height:'+(6+Math.random()*8)+'px;border-radius:'+(Math.random()>0.5?'50%':'3px')+';animation-delay:'+(Math.random()*0.6)+'s;animation-duration:'+(0.8+Math.random()*0.8)+'s;';
      cEl.appendChild(cp);
    }
  }
  try {
    var ctx2 = ngGetSfxCtx(), t2 = ctx2.currentTime;
    [880,1100,1320].forEach(function(freq, ii) {
      var o2=ctx2.createOscillator(), g2=ctx2.createGain(), st2=t2+ii*0.08;
      o2.type='triangle'; o2.frequency.setValueAtTime(freq,st2);
      g2.gain.setValueAtTime(0.5,st2); g2.gain.exponentialRampToValueAtTime(0.001,st2+0.2);
      o2.connect(g2); g2.connect(ctx2.destination); o2.start(st2); o2.stop(st2+0.2);
    });
  } catch(e2) {}
  setTimeout(function(){
    var el2=document.getElementById('ng-random-popup');
    if(el2){el2.style.opacity='0';el2.style.transition='opacity 0.5s';setTimeout(function(){el2.remove();},500);}
  }, 8000);
}
/* ═══════════════════════════════════════════
   LIFECYCLE – hook into showSection
   ═══════════════════════════════════════════ */
document.addEventListener('DOMContentLoaded', function () {
  const _patch = setInterval(function () {
    if (typeof showSection !== 'function') return;
    clearInterval(_patch);

    const _origShow = showSection;
    window.showSection = function (name) {
      // Leaving noisegame → stop mic (host only) & unsubscribe
      if (name !== 'noisegame') {
        if (NG.isHost && NG.running) ngStop();
        ngUnsubscribeFirebase();
      }
      _origShow(name);
      // Entering noisegame → init
      if (name === 'noisegame') {
        setTimeout(ngInit, 80);
      }
    };
  }, 100);
});

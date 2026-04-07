// ================================================================
//  BATTLE MODE – battle.js
//  Firebase Realtime Database: /battle/
//  Supports: lobby, VS screen, quiz battle, bracket, champion
// ================================================================

const battleState = {
  currentBattleId: null,
  myStudentId: null,
  myMatchId: null,
  myOpponentId: null,
  questions: [],
  currentQIndex: 0,
  myScore: 0,
  oppScore: 0,
  answered: false,
  timer: null,
  timerVal: 0,
  timerMax: 30,
  vsCountdownTimer: null,
  dbRef: null,
  matchRef: null,
  isAdmin: false,
  battleData: null,
  vsShown: false,
  unsubscribers: [],
};

function isBattleAdmin() {
  const me = getCurrentStudent();
  if (!me) return false;
  // Admin user has isAdmin flag or id === '__admin__'
  return !!(me.isAdmin || me.id === '__admin__');
}



// ── Colour palette for avatars ──────────────────────────────────
const BATTLE_COLORS = [
  '#6C63FF','#FF3250','#3EC6E0','#FF8C42','#4ade80',
  '#f472b6','#818cf8','#fb923c','#34d399','#e879f9',
];

function getBattleColor(id) {
  if (!id) return BATTLE_COLORS[0];
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) & 0xFFFFFF;
  return BATTLE_COLORS[Math.abs(h) % BATTLE_COLORS.length];
}

function getBattleInitials(student) {
  if (!student) return '?';
  const nick = student.nickname || '';
  const first = student.firstName || '';
  if (nick) return nick.substring(0, 2).toUpperCase();
  if (first) return first.substring(0, 2).toUpperCase();
  return '?';
}

function getBattleAvatarHTML(student, size = 48, border = false) {
  const color = getBattleColor(student?.id);
  const initials = getBattleInitials(student);
  const img = student?.avatarDataUrl || student?.avatarUrl || '';
  const borderStyle = border ? `border:3px solid ${color};` : '';
  const sizeStyle = `width:${size}px;height:${size}px;min-width:${size}px;`;
  if (img) {
    return `<div style="${sizeStyle}border-radius:50%;overflow:hidden;${borderStyle}flex-shrink:0"><img src="${img}" style="width:100%;height:100%;object-fit:cover;border-radius:50%;"></div>`;
  }
  return `<div style="${sizeStyle}border-radius:50%;background:${color};display:flex;align-items:center;justify-content:center;font-weight:800;font-size:${Math.round(size*0.35)}px;color:#fff;${borderStyle}flex-shrink:0">${initials}</div>`;
}

// ── Section entry point ──────────────────────────────────────────
function onBattleSectionEnter() {
  const me = getCurrentStudent();
  battleState.myStudentId = me ? me.id : null;
  battleState.isAdmin = isBattleAdmin();
  renderBattleHome();
}

// ── Render Home ──────────────────────────────────────────────────
function renderBattleHome() {
  const db = firebase.database();
  const content = document.getElementById('battle-content');
  if (!content) return;

  const me = getCurrentStudent();
  const admin = isBattleAdmin();
  const cats = quizState.categories || {};
  const catOptions = Object.entries(cats).map(([id, cat]) =>
    `<option value="${id}">${cat.icon || '📚'} ${cat.name}</option>`
  ).join('');

  content.innerHTML = `
    <div class="battle-home">
      <!-- Banner -->
      <div class="battle-header-banner">
        <div class="battle-banner-title">⚔️ BATTLE MODE ⚔️</div>
        <div class="battle-banner-subtitle">สู้กันตัวต่อตัว ใครตอบถูกมากที่สุด ผ่านเข้ารอบ!</div>
      </div>

      <!-- Admin Panel -->
      ${admin ? `
      <div class="battle-admin-panel">
        <div class="battle-admin-title">⚙️ ควบคุม Battle (Admin)</div>
        <div class="battle-config-grid" style="margin-bottom:10px">
          <div class="battle-config-card">
            <div class="battle-config-label">หมวดหมู่ข้อสอบ</div>
            <select class="battle-config-select" id="battle-cat-select">
              ${catOptions || '<option value="">ยังไม่มีหมวดหมู่</option>'}
            </select>
          </div>
          <div class="battle-config-card" style="display:none;">
            <input type="hidden" id="battle-q-count" value="0">
          </div>
          <div class="battle-config-card">
            <div class="battle-config-label">เวลาต่อข้อ (วินาที)</div>
            <select class="battle-config-select" id="battle-timer-select">
              <option value="20">20 วินาที</option>
              <option value="30" selected>30 วินาที</option>
              <option value="45">45 วินาที</option>
              <option value="60">60 วินาที</option>
            </select>
          </div>
          <div class="battle-config-card">
            <div class="battle-config-label">เลือกห้องเรียน</div>
            <select class="battle-config-select" id="battle-room-select">
              <option value="">ทุกห้อง</option>
              <option value="ปวช.2/8">ปวช.2/8</option>
              <option value="ปวช.2/9">ปวช.2/9</option>
              <option value="ปวช.2/10">ปวช.2/10</option>
            </select>
          </div>
        </div>
        <div class="battle-admin-btns">
          <button class="battle-admin-btn battle-admin-btn-red" onclick="adminCreateBattle()">🚀 สร้าง Battle ใหม่</button>
          <button class="battle-admin-btn battle-admin-btn-gray" onclick="adminResetBattle()">🗑️ รีเซ็ต Battle</button>
        </div>
      </div>
      ` : ''}

      <!-- Current Battle Status -->
      <div id="battle-status-area">
        <div class="battle-waiting-wrap" style="padding:2rem">
          <div class="battle-waiting-spinner"></div>
          <div class="battle-waiting-text">กำลังตรวจสอบ Battle...</div>
        </div>
      </div>
    </div>
  `;

  // Listen for active battle
  listenForActiveBattle();
}

// ── Listen for active battle in Firebase ────────────────────────
function listenForActiveBattle() {
  const db = firebase.database();
  // Cleanup old
  battleState.unsubscribers.forEach(u => u());
  battleState.unsubscribers = [];

  const ref = db.ref('battle/active');
  const unsub = ref.on('value', snap => {
    const data = snap.val();
    battleState.battleData = data;
    renderBattleStatusArea(data);
  });
  battleState.unsubscribers.push(() => ref.off('value', unsub));
}

// ── Render status area based on battle state ─────────────────────
function renderBattleStatusArea(data) {
  const area = document.getElementById('battle-status-area');
  if (!area) return;

  if (!data) {
    area.innerHTML = `
      <div class="battle-waiting-wrap">
        <div style="font-size:3rem">⚔️</div>
        <div class="battle-waiting-text">ยังไม่มี Battle ที่กำลังดำเนินการ</div>
        <p style="color:var(--text-muted);font-size:0.85rem">${battleState.isAdmin ? 'สร้าง Battle ใหม่ด้านบน' : 'รอครูเปิด Battle'}</p>
      </div>`;
    return;
  }

  const me = getCurrentStudent();
  const { status, participants, brackets, categoryId, questionCount, timePerQ, roomFilter } = data;

  // Build participants display
  const db = firebase.database();
  const allStudents = loadDB().students || [];
  const allFilter = roomFilter ? allStudents.filter(s => s.room === roomFilter) : allStudents;
  const partKeys = participants ? Object.keys(participants) : [];

  if (status === 'lobby') {
    renderBattleLobby(data, allStudents);
  } else if (status === 'running') {
    renderBattleRunningView(data, allStudents);
  } else if (status === 'finished') {
    renderBattleFinishedView(data, allStudents);
  }
}

// ── Lobby View ───────────────────────────────────────────────────
function renderBattleLobby(data, allStudents) {
  const area = document.getElementById('battle-status-area');
  const me = getCurrentStudent();
  const { participants, categoryId, questionCount, timePerQ, roomFilter } = data;
  const cats = quizState.categories || {};
  const cat = cats[categoryId] || {};
  const partList = participants ? Object.values(participants) : [];

  const myPart = me && participants && participants[me.id];
  const isJoined = !!myPart;

  // Build participant slots
  const partHTML = partList.map(p => {
    const stu = allStudents.find(s => s.id === p.studentId);
    const avatarHtml = getBattleAvatarHTML(stu, 38, false);
    const name = stu ? `${stu.nickname || stu.firstName}` : p.studentId;
    return `<div class="battle-participant-slot filled">
      ${avatarHtml}
      <div class="battle-slot-name">${name}</div>
    </div>`;
  }).join('');

  // Empty slots (up to 12 shown)
  const emptyCount = Math.max(0, 12 - partList.length);
  const emptyHTML = [...Array(emptyCount)].map(() =>
    `<div class="battle-participant-slot"><span style="font-size:1.5rem;color:var(--text-muted)">+</span></div>`
  ).join('');

  area.innerHTML = `
    <div class="battle-lobby">
      <div class="battle-lobby-card">
        <div style="font-size:1.3rem;font-weight:800;color:var(--text-light);margin-bottom:8px">
          ⚔️ Battle Lobby
        </div>
        <div style="font-size:0.9rem;color:var(--text-muted);margin-bottom:12px">
          หมวดหมู่: ${cat.icon || '📚'} ${cat.name || categoryId} · ${questionCount} ข้อ · ${timePerQ} วิ/ข้อ
          ${roomFilter ? ` · ห้อง ${roomFilter}` : ''}
        </div>

        <div class="battle-status-bar">
          <div class="battle-status-dot"></div>
          <div class="battle-status-text">กำลังรอนักเรียนเข้าร่วม... (${partList.length} คน)</div>
        </div>

        <div class="battle-participants-grid">
          ${partHTML}
          ${emptyHTML}
        </div>

        ${me ? (!isJoined ? `
          <button class="battle-start-btn" onclick="joinBattle()" style="margin-top:0">
            ⚔️ เข้าร่วม Battle!
          </button>
        ` : `
          <div style="background:rgba(74,222,128,0.1);border:1px solid rgba(74,222,128,0.3);border-radius:12px;padding:14px;text-align:center;font-weight:700;color:#4ade80;margin-top:0">
            ✅ คุณเข้าร่วมแล้ว รอครูเริ่ม Battle...
          </div>
        `) : ''}

        ${battleState.isAdmin ? `
          <div style="margin-top:12px;display:flex;gap:10px">
            <button class="battle-admin-btn battle-admin-btn-red" onclick="adminStartBattle()" style="flex:1;padding:12px">
              ▶️ เริ่ม Battle (${partList.length} คน)
            </button>
          </div>
        ` : ''}
      </div>
    </div>`;
}

// ── Running View (shows bracket + my match status) ───────────────
function renderBattleRunningView(data, allStudents) {
  const area = document.getElementById('battle-status-area');
  const me = getCurrentStudent();
  const { brackets, currentRound, totalRounds } = data;

  if (!brackets) {
    area.innerHTML = `<div class="battle-waiting-wrap"><div class="battle-waiting-spinner"></div><div class="battle-waiting-text">Battle กำลังดำเนินการ...</div></div>`;
    return;
  }

  // Find my current round match
  let myMatch = null;
  let myMatchId = null;
  if (me && brackets) {
    const curMatches = brackets[String(currentRound)] || {};
    for (const [matchId, match] of Object.entries(curMatches)) {
      if (match.player1 === me.id || match.player2 === me.id) {
        myMatch = match; myMatchId = matchId; break;
      }
    }
  }

  const bracketHTML = buildBracketHTML(brackets, allStudents, me);

  let myStatusHTML = '';
  if (me && myMatch) {
    const oppId = myMatch.player1 === me.id ? myMatch.player2 : myMatch.player1;
    const opp = allStudents.find(s => s.id === oppId);
    const myScore = myMatch[`score_${me.id}`] ?? '-';
    const oppScore = myMatch[`score_${oppId}`] ?? '-';
    const matchStatus = myMatch.status;
    if (matchStatus === 'playing') {
      myStatusHTML = `<div class="battle-my-status">
        ${getBattleAvatarHTML(me, 45, true)}
        <div class="battle-my-info">
          <div class="battle-my-name">${me.nickname||me.firstName}</div>
          <div class="battle-my-state state-playing">⚔️ กำลังแข่งกับ ${opp?(opp.nickname||opp.firstName):'คู่แข่ง'}...</div>
        </div>
        <button class="battle-admin-btn battle-admin-btn-red" onclick="openBattlePlayScreen('${myMatchId}')">▶️ เล่นต่อ</button>
      </div>`;
    } else if (matchStatus === 'done') {
      const iWon = myMatch.winner === me.id;
      myStatusHTML = `<div class="battle-my-status">
        ${getBattleAvatarHTML(me, 45, true)}
        <div class="battle-my-info">
          <div class="battle-my-name">${me.nickname||me.firstName}</div>
          <div class="battle-my-state ${iWon?'state-ready':''}">${iWon?'🏆 ชนะแล้ว! รอรอบต่อไป':'❌ แพ้แล้ว สู้ต่อไปนะ!'}</div>
        </div>
        <div style="font-size:1.2rem;font-weight:800;color:${iWon?'#4ade80':'#f87171'}">${myScore} - ${oppScore}</div>
      </div>`;
    } else {
      myStatusHTML = `<div class="battle-my-status">
        ${getBattleAvatarHTML(me, 45, true)}
        <div class="battle-my-info">
          <div class="battle-my-name">${me.nickname||me.firstName}</div>
          <div class="battle-my-state state-waiting">⏳ รอรอบถัดไป...</div>
        </div>
      </div>`;
    }
  } else if (me) {
    myStatusHTML = `<div class="battle-my-status">
      ${getBattleAvatarHTML(me, 45, true)}
      <div class="battle-my-info">
        <div class="battle-my-name">${me.nickname||me.firstName}</div>
        <div class="battle-my-state state-waiting">👀 ชมการแข่งขัน</div>
      </div>
    </div>`;
  }

  // Check if all matches done → admin can see auto-advance hint
  const curMatches = brackets[String(currentRound)] || {};
  const allDone = Object.values(curMatches).every(m => m.status === 'done');
  const adminControls = battleState.isAdmin ? `
    <div class="battle-admin-panel" style="margin-top:1rem">
      <div class="battle-admin-title">⚙️ Admin Controls · รอบ ${currentRound}/${totalRounds||'?'}</div>
      ${allDone
        ? `<button class="battle-admin-btn battle-admin-btn-red" onclick="adminAdvanceRound()" style="animation:statusPulse 1s ease infinite">⏭️ ทุกแมทช์เสร็จแล้ว — ไปรอบถัดไป!</button>`
        : `<span style="color:rgba(255,200,100,0.7);font-size:0.85rem">⏳ รอผู้เล่นแข่งขัน... (${Object.values(curMatches).filter(m=>m.status==='done').length}/${Object.values(curMatches).filter(m=>m.player2).length} เสร็จ)</span>`
      }
      <button class="battle-admin-btn battle-admin-btn-gray" onclick="adminAdvanceRound()" style="margin-left:8px">⏭️ บังคับไปรอบถัดไป</button>
      <button class="battle-admin-btn battle-admin-btn-gray" onclick="adminResetBattle()">🗑️ รีเซ็ต</button>
    </div>` : '';

  area.innerHTML = `<div style="max-width:960px;margin:0 auto">
    ${myStatusHTML}
    <div class="battle-bracket">
      <div class="battle-bracket-title">🏆 Tournament Bracket · รอบ ${currentRound||1}/${totalRounds||'?'}</div>
      <div class="bbt-wrapper">${bracketHTML}</div>
    </div>
    ${adminControls}
  </div>`;

  if (me && myMatch && myMatch.status === 'playing' && !battleState.vsShown) {
    const oppId = myMatch.player1 === me.id ? myMatch.player2 : myMatch.player1;
    const opp = allStudents.find(s => s.id === oppId);
    showVSScreen(me, opp, data.currentRound, () => openBattlePlayScreen(myMatchId));
    battleState.vsShown = true;
  }
}

// ── Build Bracket HTML (Tournament Style) ───────────────────────
function buildBracketHTML(brackets, allStudents, me) {
  const roundKeys = Object.keys(brackets || {}).sort((a,b) => parseInt(a)-parseInt(b));
  const totalRounds = roundKeys.length;

  function playerLine(stu, stuId, score, winner, isDone) {
    const isWinner = winner === stuId;
    const color = stuId ? getBattleColor(stuId) : '#555';
    const avatar = stu
      ? (stu.avatarDataUrl || stu.avatarUrl ? `<img src="${stu.avatarDataUrl||stu.avatarUrl}" style="width:100%;height:100%;object-fit:cover;border-radius:50%">` : getBattleInitials(stu))
      : '?';
    const name = stu ? (stu.nickname || stu.firstName) : (stuId ? stuId.substring(0,8) : 'TBD');
    const isMe = me && stuId === me.id;
    const scoreHTML = (isDone && score !== '') ? `<span class="bbt-score ${isWinner?'bbt-score-win':'bbt-score-lose'}">${score}</span>` : '';
    return `<div class="bbt-player ${isDone?(isWinner?'bbt-winner':'bbt-loser'):''}">
      <div class="bbt-avatar" style="background:${color};color:#fff;flex-shrink:0">${avatar}</div>
      <span class="bbt-name${isMe?' bbt-me':''}" title="${name}${isMe?' (ฉัน)':''}">${name}${isMe?' ★':''}</span>
      ${scoreHTML}
    </div>`;
  }

  const cols = roundKeys.map((rKey, ri) => {
    const matches = brackets[rKey];
    const matchEntries = Object.entries(matches || {}).filter(([k]) => k !== 'bye');
    const isLastRound = ri === totalRounds - 1;
    const roundLabels = ['รอบแรก','รอบ 2','รอบ 3','รอบ 4','รอบ 5','รอบ 6'];
    const specialLabels = { [totalRounds-1]: 'รอบชิงชนะเลิศ', [totalRounds-2]: 'รอบรองชนะเลิศ' };
    const label = specialLabels[ri] || roundLabels[ri] || `รอบ ${rKey}`;

    const matchesHTML = matchEntries.map(([matchId, match]) => {
      const p1 = allStudents.find(s => s.id === match.player1);
      const p2 = allStudents.find(s => s.id === match.player2);
      const s1 = match[`score_${match.player1}`] ?? '';
      const s2 = match[`score_${match.player2}`] ?? '';
      const isActive = match.status === 'playing';
      const isDone = match.status === 'done';
      return `<div class="bbt-match ${isActive?'bbt-active':''} ${isDone?'bbt-done':''}">
        ${isActive ? '<div class="bbt-live">LIVE ⚡</div>' : ''}
        ${match.player1 ? playerLine(p1,match.player1,s1,match.winner,isDone) : '<div class="bbt-player bbt-tbd"><span class="bbt-name">TBD</span></div>'}
        <div class="bbt-divider"></div>
        ${match.player2 ? playerLine(p2,match.player2,s2,match.winner,isDone) : '<div class="bbt-player bbt-tbd"><span class="bbt-name">TBD</span></div>'}
      </div>`;
    }).join('<div class="bbt-match-gap"></div>');

    const byeMatch = Object.entries(matches||{}).find(([k])=>k==='bye');
    const byeHTML = byeMatch ? `<div class="bbt-bye">🎯 ${(() => { const s=allStudents.find(x=>x.id===byeMatch[1].player1); return s?(s.nickname||s.firstName):byeMatch[1].player1; })()} ผ่านรอบอัตโนมัติ</div>` : '';

    return `<div class="bbt-round-col">
      <div class="bbt-round-label">${label}</div>
      <div class="bbt-matches-wrap">${matchesHTML}${byeHTML}</div>
      ${!isLastRound ? '<div class="bbt-connector-col"></div>' : ''}
    </div>`;
  });

  // Append trophy column
  const champId = (brackets && Object.values(brackets).pop());
  cols.push(`<div class="bbt-trophy-col">🏆</div>`);
  return cols.join('');
}

// ── Finished View ────────────────────────────────────────────────
function renderBattleFinishedView(data, allStudents) {
  const area = document.getElementById('battle-status-area');
  const winner = data.champion;
  const champStu = allStudents.find(s => s.id === winner);

  // Show champion overlay
  showChampionScreen(champStu || { id: winner, firstName: 'ผู้ชนะ' });

  const bracketHTML = buildBracketHTML(data.brackets, allStudents, getCurrentStudent());
  area.innerHTML = `
    <div style="max-width:900px;margin:0 auto">
      <div class="battle-bracket" style="margin-top:1rem">
        <div class="battle-bracket-title">🏆 ผลการแข่งขัน</div>
        <div class="battle-rounds-container">${bracketHTML}</div>
      </div>
      ${battleState.isAdmin ? `<div class="battle-admin-panel"><div class="battle-admin-title">⚙️ Admin Controls</div>
        <div class="battle-admin-btns"><button class="battle-admin-btn battle-admin-btn-gray" onclick="adminResetBattle()">🗑️ รีเซ็ต Battle</button></div>
      </div>` : ''}
    </div>`;
}

// ── VS Screen ───────────────────────────────────────────────────
function showVSScreen(player1, player2, round, callback) {
  // Remove existing
  document.getElementById('battle-vs-overlay')?.remove();

  const color1 = getBattleColor(player1?.id);
  const color2 = getBattleColor(player2?.id);
  const avatar1HTML = player1?.avatarDataUrl || player1?.avatarUrl
    ? `<img src="${player1.avatarDataUrl || player1.avatarUrl}" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`
    : `<span style="font-size:2.5rem">${getBattleInitials(player1)}</span>`;
  const avatar2HTML = player2?.avatarDataUrl || player2?.avatarUrl
    ? `<img src="${player2.avatarDataUrl || player2.avatarUrl}" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`
    : `<span style="font-size:2.5rem">${getBattleInitials(player2)}</span>`;

  const roundLabels = { 1: 'รอบแรก', 2: 'รอบรองชนะเลิศ', 3: 'รอบชิงชนะเลิศ' };
  const roundLabel = roundLabels[round] || `รอบ ${round}`;

  const el = document.createElement('div');
  el.id = 'battle-vs-overlay';
  el.className = 'battle-vs-overlay';
  el.innerHTML = `
    <div class="battle-vs-screen">
      <div class="battle-vs-player player-left">
        <div class="battle-vs-avatar" style="background:${color1};border-color:${color1}60">${avatar1HTML}</div>
        <div class="battle-vs-name">${player1?.nickname || player1?.firstName || 'ผู้เล่น 1'}</div>
        <div class="battle-vs-room">${player1?.room || ''}</div>
        <div class="battle-vs-tokens">🪙 ${player1?.tokens ?? 0}</div>
      </div>

      <div class="battle-vs-center">
        <div class="battle-vs-round">${roundLabel}</div>
        <div class="battle-vs-label">VS</div>
        <div class="battle-vs-countdown" id="vs-countdown">3</div>
      </div>

      <div class="battle-vs-player player-right">
        <div class="battle-vs-avatar red-player" style="background:${color2};border-color:${color2}60">${avatar2HTML}</div>
        <div class="battle-vs-name">${player2?.nickname || player2?.firstName || 'ผู้เล่น 2'}</div>
        <div class="battle-vs-room">${player2?.room || ''}</div>
        <div class="battle-vs-tokens">🪙 ${player2?.tokens ?? 0}</div>
      </div>
    </div>`;

  document.body.appendChild(el);

  // Countdown 3-2-1 then start
  let count = 3;
  const cdEl = el.querySelector('#vs-countdown');
  const interval = setInterval(() => {
    count--;
    if (count > 0 && cdEl) {
      cdEl.textContent = count;
    } else if (count === 0 && cdEl) {
      cdEl.textContent = '🔥 FIGHT!';
    } else {
      clearInterval(interval);
      el.remove();
      if (callback) callback();
    }
  }, 1000);
}

// ── Open Battle Play Screen ──────────────────────────────────────
function openBattlePlayScreen(matchId) {
  const db = firebase.database();
  const data = battleState.battleData;
  if (!data) return;

  const me = getCurrentStudent();
  let match = null;
  let matchRoundKey = '1';
  for (const [rKey, matches] of Object.entries(data.brackets || {})) {
    if (matches[matchId]) { match = matches[matchId]; matchRoundKey = rKey; break; }
  }
  if (!match) return;

  const oppId = match.player1 === me.id ? match.player2 : match.player1;
  const allStudents = loadDB().students || [];
  const opp = allStudents.find(s => s.id === oppId);

  // Use question IDs stored in Firebase for reliable lookup (includes correctIndex/isCorrect)
  const questionMap = quizState.questions || {};
  const assignedIds = match.questionIds || null;
  let myQuestions;

  if (assignedIds && assignedIds.length > 0) {
    // Look up each question by its Firebase key — guarantees correct answer data is present
    myQuestions = assignedIds.map(qid => {
      const q = questionMap[qid];
      if (!q) return null;
      // Ensure correctIdx is always set for the battle renderer
      if (q.correctIdx === undefined && Array.isArray(q.choices)) {
        q.correctIdx = q.choices.findIndex(c => c.isCorrect || c.correct);
      }
      return q;
    }).filter(Boolean);
  } else {
    // Fallback: shuffle all questions in category
    const allCatQ = Object.values(questionMap).filter(q => q.catId === data.categoryId);
    const shuffled = [...allCatQ].sort(() => Math.random() - 0.5);
    const qCount = Math.min(data.qPerMatch || 5, shuffled.length);
    myQuestions = shuffled.slice(0, qCount).map(q => {
      if (q.correctIdx === undefined && Array.isArray(q.choices)) {
        q.correctIdx = q.choices.findIndex(c => c.isCorrect || c.correct);
      }
      return q;
    });
  }

  battleState.questions = myQuestions;
  battleState.currentQIndex = 0;
  battleState.myScore = match[`score_${me.id}`] ?? 0;
  battleState.oppScore = match[`score_${oppId}`] ?? 0;
  battleState.answered = false;
  battleState.myMatchId = matchId;
  battleState.myOpponentId = oppId;
  battleState.timerMax = data.timePerQ || 30;

  if (battleState.questions.length === 0) {
    showToast('ไม่มีคำถามในหมวดนี้', '⚠️');
    return;
  }

  renderBattlePlayScreen(me, opp, match, data);
}

// ── Render Play Screen (full screen) ────────────────────────────
function renderBattlePlayScreen(me, opp, match, data) {
  document.getElementById('battle-play-screen')?.remove();

  const color1 = getBattleColor(me?.id);
  const color2 = getBattleColor(opp?.id);

  const el = document.createElement('div');
  el.id = 'battle-play-screen';
  el.className = 'battle-play-screen';
  el.innerHTML = `
    <div class="battle-play-header">
      <!-- My Score -->
      <div class="battle-score-panel">
        <div class="battle-score-player my-score">
          <div class="battle-score-name" style="color:${color1}">${me?.nickname || me?.firstName || 'ฉัน'}</div>
          <div class="battle-score-val" id="bps-my-score">${battleState.myScore}</div>
        </div>
        <div class="battle-score-vs-sep">VS</div>
        <div class="battle-score-player opp-score">
          <div class="battle-score-name" style="color:${color2}">${opp?.nickname || opp?.firstName || 'คู่แข่ง'}</div>
          <div class="battle-score-val" id="bps-opp-score">${battleState.oppScore}</div>
        </div>
      </div>

      <!-- Timer -->
      <div class="battle-timer-wrap">
        <div class="battle-timer-num" id="bps-timer">${battleState.timerMax}</div>
        <div class="battle-timer-bar-outer">
          <div class="battle-timer-bar-inner" id="bps-timer-bar"></div>
        </div>
      </div>

      <!-- Q Info -->
      <div class="battle-q-info">
        <div id="bps-q-index">ข้อ 1/${battleState.questions.length}</div>
        <div style="color:#FF8C90;font-size:0.75rem;margin-top:2px">⚔️ Battle</div>
      </div>
    </div>

    <div class="battle-play-body">
      <div id="bps-question-area" class="battle-q-card">
        <div class="battle-waiting-wrap">
          <div class="battle-waiting-spinner"></div>
          <div class="battle-waiting-text">โหลดคำถาม...</div>
        </div>
      </div>
    </div>

    <!-- Answer feedback -->
    <div class="battle-answer-feedback" id="bps-feedback">
      <span class="battle-feedback-icon" id="bps-feedback-icon"></span>
      <div class="battle-feedback-text" id="bps-feedback-text"></div>
    </div>
  `;
  document.body.appendChild(el);

  // Listen for opponent score updates
  const db = firebase.database();
  const matchRef = db.ref(`battle/active/brackets/${getCurrentBracketRound(battleState.myMatchId)}/${battleState.myMatchId}`);
  battleState.matchRef = matchRef;
  matchRef.on('value', snap => {
    const d = snap.val();
    if (!d) return;
    const oppScore = d[`score_${battleState.myOpponentId}`] ?? 0;
    battleState.oppScore = oppScore;
    const el = document.getElementById('bps-opp-score');
    if (el) el.textContent = oppScore;
  });

  renderBattleQuestion();
}

function getCurrentBracketRound(matchId) {
  const data = battleState.battleData;
  if (!data || !data.brackets) return '1';
  for (const [rKey, matches] of Object.entries(data.brackets)) {
    if (matches[matchId]) return rKey;
  }
  return '1';
}

// ── Render Question ──────────────────────────────────────────────
function renderBattleQuestion() {
  const q = battleState.questions[battleState.currentQIndex];
  if (!q) {
    endBattleMatch();
    return;
  }

  battleState.answered = false;
  const area = document.getElementById('bps-question-area');
  const qIndexEl = document.getElementById('bps-q-index');
  if (qIndexEl) qIndexEl.textContent = `ข้อ ${battleState.currentQIndex + 1}/${battleState.questions.length}`;

  const labels = ['A','B','C','D','E','F'];
  const choices = q.choices || [];
  const choicesHTML = choices.map((c, i) => `
    <button class="battle-choice-btn" id="bcb-${i}" onclick="selectBattleAnswer(${i}, ${q.correctIdx !== undefined ? q.correctIdx : (c.isCorrect || c.correct) ? i : -1})">
      <span class="battle-choice-label">${labels[i] || i+1}</span>
      <span>${c.text || c}</span>
    </button>`).join('');

  const correctIdx = q.correctIdx !== undefined ? q.correctIdx : choices.findIndex(c => c.isCorrect || c.correct);

  area.innerHTML = `
    ${q.image ? `<img src="${q.image}" class="battle-q-image" alt="โจทย์">` : ''}
    <div class="battle-q-text">${q.question || q.text || ''}</div>
    <div class="battle-choices-grid">
      ${choices.map((c, i) => `
        <button class="battle-choice-btn" id="bcb-${i}" onclick="selectBattleAnswer(${i}, ${correctIdx})">
          <span class="battle-choice-label">${labels[i] || i+1}</span>
          <span>${c.text || c}</span>
        </button>`).join('')}
    </div>`;

  // Start timer
  clearInterval(battleState.timer);
  battleState.timerVal = battleState.timerMax;
  updateBattleTimerUI();
  battleState.timer = setInterval(() => {
    battleState.timerVal--;
    updateBattleTimerUI();
    if (battleState.timerVal <= 0) {
      clearInterval(battleState.timer);
      if (!battleState.answered) {
        selectBattleAnswer(-1, correctIdx); // time out
      }
    }
  }, 1000);
}

function updateBattleTimerUI() {
  const numEl = document.getElementById('bps-timer');
  const barEl = document.getElementById('bps-timer-bar');
  if (!numEl || !barEl) return;
  const pct = (battleState.timerVal / battleState.timerMax) * 100;
  numEl.textContent = battleState.timerVal;
  barEl.style.width = pct + '%';
  const isDanger = battleState.timerVal <= 5;
  numEl.classList.toggle('danger', isDanger);
  barEl.classList.toggle('danger', isDanger);
}

// ── Select Battle Answer ─────────────────────────────────────────
function selectBattleAnswer(chosenIdx, correctIdx) {
  if (battleState.answered) return;
  battleState.answered = true;
  clearInterval(battleState.timer);

  // Disable all buttons
  document.querySelectorAll('.battle-choice-btn').forEach(b => b.disabled = true);

  const isCorrect = chosenIdx === correctIdx && chosenIdx !== -1;

  // Visual feedback on buttons
  if (correctIdx >= 0) {
    const correctBtn = document.getElementById(`bcb-${correctIdx}`);
    if (correctBtn) correctBtn.classList.add('correct');
  }
  if (chosenIdx >= 0 && chosenIdx !== correctIdx) {
    const wrongBtn = document.getElementById(`bcb-${chosenIdx}`);
    if (wrongBtn) wrongBtn.classList.add('wrong');
  }

  // Show feedback banner
  const feedback = document.getElementById('bps-feedback');
  const feedIcon = document.getElementById('bps-feedback-icon');
  const feedText = document.getElementById('bps-feedback-text');
  if (feedback && feedIcon && feedText) {
    feedIcon.textContent = isCorrect ? '✅' : (chosenIdx === -1 ? '⏰' : '❌');
    feedText.textContent = isCorrect ? 'ถูกต้อง! +1 คะแนน' : (chosenIdx === -1 ? 'หมดเวลา!' : 'ผิด!');
    feedText.style.color = isCorrect ? '#4ade80' : '#f87171';
    feedback.classList.add('show');
  }

  if (isCorrect) {
    battleState.myScore++;
    const scoreEl = document.getElementById('bps-my-score');
    if (scoreEl) scoreEl.textContent = battleState.myScore;

    // Save score to Firebase
    const db = firebase.database();
    const me = getCurrentStudent();
    const roundKey = getCurrentBracketRound(battleState.myMatchId);
    db.ref(`battle/active/brackets/${roundKey}/${battleState.myMatchId}/score_${me.id}`).set(battleState.myScore);
  }

  // Next question after 1.5s
  setTimeout(() => {
    if (feedback) feedback.classList.remove('show');
    battleState.currentQIndex++;
    if (battleState.currentQIndex < battleState.questions.length) {
      renderBattleQuestion();
    } else {
      endBattleMatch();
    }
  }, 1500);
}

// ── End Battle Match ─────────────────────────────────────────────
function endBattleMatch() {
  clearInterval(battleState.timer);
  if (battleState.matchRef) battleState.matchRef.off();

  // Remove play screen
  document.getElementById('battle-play-screen')?.remove();

  const me = getCurrentStudent();
  const db = firebase.database();
  const allStudents = loadDB().students || [];
  const opp = allStudents.find(s => s.id === battleState.myOpponentId);
  const roundKey = getCurrentBracketRound(battleState.myMatchId);

  // Determine winner (both players will write; last write wins but same result)
  const myS = battleState.myScore;
  const oppS = battleState.oppScore;
  const isMeWinner = myS > oppS || (myS === oppS && me.id < battleState.myOpponentId);
  const winnerId = isMeWinner ? me.id : battleState.myOpponentId;

  // Write to Firebase
  db.ref(`battle/active/brackets/${roundKey}/${battleState.myMatchId}`).update({
    [`score_${me.id}`]: myS,
    status: 'done',
    winner: winnerId,
  });

  // Show result overlay
  showBattleResult(myS, oppS, isMeWinner, me, opp);
}

// ── Show Match Result ────────────────────────────────────────────
function showBattleResult(myScore, oppScore, iWon, me, opp) {
  document.getElementById('battle-result-overlay')?.remove();

  const isDraw = myScore === oppScore;
  let title, icon, titleClass;
  if (isDraw) { title = 'เสมอ!'; icon = '🤝'; titleClass = ''; }
  else if (iWon) { title = 'ชนะแล้ว! 🎉'; icon = '🏆'; titleClass = 'win-text'; }
  else { title = 'แพ้แล้ว...'; icon = '😔'; titleClass = 'lose-text'; }

  const el = document.createElement('div');
  el.id = 'battle-result-overlay';
  el.className = 'battle-result-overlay';
  el.innerHTML = `
    <div class="battle-result-card">
      <div class="battle-result-icon">${icon}</div>
      <div class="battle-result-title ${titleClass}">${title}</div>
      <div class="battle-result-subtitle">${opp ? `vs ${opp.nickname || opp.firstName}` : ''}</div>

      <div class="battle-result-scores">
        <div class="brs-player">
          <div class="brs-name">${me?.nickname || me?.firstName || 'ฉัน'}</div>
          <div class="brs-score ${isDraw ? 'draw' : iWon ? 'win' : 'lose'}">${myScore}</div>
        </div>
        <div class="brs-vs">vs</div>
        <div class="brs-player">
          <div class="brs-name">${opp?.nickname || opp?.firstName || 'คู่แข่ง'}</div>
          <div class="brs-score ${isDraw ? 'draw' : !iWon ? 'win' : 'lose'}">${oppScore}</div>
        </div>
      </div>

      <div class="battle-result-btns">
        <button class="battle-result-btn battle-result-btn-primary" onclick="closeBattleResult()">
          ${iWon ? '🎉 รอรอบต่อไป!' : '👀 ดูผลการแข่งขัน'}
        </button>
      </div>
    </div>`;
  document.body.appendChild(el);
  battleState.vsShown = false; // reset for next round
}

function closeBattleResult() {
  document.getElementById('battle-result-overlay')?.remove();
  // Refresh battle view
  const data = battleState.battleData;
  if (data) renderBattleStatusArea(data);
}

// ── Champion Screen ──────────────────────────────────────────────
function showChampionScreen(champStu) {
  document.getElementById('battle-champion-overlay')?.remove();

  const avatarHTML = champStu.avatarDataUrl || champStu.avatarUrl
    ? `<img src="${champStu.avatarDataUrl || champStu.avatarUrl}" style="width:100%;height:100%;object-fit:cover;border-radius:50%">`
    : `<span>${getBattleInitials(champStu)}</span>`;

  const el = document.createElement('div');
  el.id = 'battle-champion-overlay';
  el.className = 'battle-champion-overlay';
  el.style.cursor = 'pointer';
  el.onclick = () => el.remove();
  el.innerHTML = `
    <canvas class="battle-confetti-canvas" id="battle-confetti"></canvas>
    <div class="battle-champion-content">
      <div class="battle-champion-crown">👑</div>
      <div class="battle-champion-avatar" style="background:${getBattleColor(champStu.id)}">${avatarHTML}</div>
      <div class="battle-champion-name">${champStu.nickname || champStu.firstName || 'ผู้ชนะ'}</div>
      <div class="battle-champion-label">🏆 CHAMPION 🏆</div>
      <p style="color:rgba(255,255,255,0.5);font-size:0.85rem;margin-top:16px">แตะเพื่อปิด</p>
    </div>`;
  document.body.appendChild(el);
  startConfetti('battle-confetti');
}

// ── Confetti ─────────────────────────────────────────────────────
function startConfetti(canvasId) {
  const canvas = document.getElementById(canvasId);
  if (!canvas) return;
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
  const ctx = canvas.getContext('2d');
  const particles = [];
  const colors = ['#FF3250','#FFD700','#4ade80','#6C63FF','#3EC6E0','#f472b6','#FF8C42'];

  for (let i = 0; i < 120; i++) {
    particles.push({
      x: Math.random() * canvas.width,
      y: Math.random() * canvas.height - canvas.height,
      w: Math.random() * 10 + 5,
      h: Math.random() * 5 + 3,
      color: colors[Math.floor(Math.random() * colors.length)],
      speed: Math.random() * 3 + 2,
      angle: Math.random() * 360,
      spin: Math.random() * 4 - 2,
    });
  }

  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    let alive = false;
    particles.forEach(p => {
      if (p.y < canvas.height + 20) { alive = true; p.y += p.speed; p.angle += p.spin; }
      ctx.save();
      ctx.translate(p.x + p.w / 2, p.y + p.h / 2);
      ctx.rotate(p.angle * Math.PI / 180);
      ctx.fillStyle = p.color;
      ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
      ctx.restore();
    });
    if (alive) requestAnimationFrame(draw);
  }
  draw();
}

// ── Join Battle ──────────────────────────────────────────────────
function joinBattle() {
  const me = getCurrentStudent();
  if (!me) { showToast('กรุณาเข้าสู่ระบบก่อน', '⚠️'); return; }

  const db = firebase.database();
  const ref = db.ref(`battle/active/participants/${me.id}`);
  ref.set({
    studentId: me.id,
    joinedAt: Date.now(),
  }).then(() => {
    showToast('เข้าร่วม Battle สำเร็จ!', '⚔️');
  }).catch(e => {
    showToast('เกิดข้อผิดพลาด: ' + e.message, '❌');
  });
}

// ── Admin: Create Battle ─────────────────────────────────────────
function adminCreateBattle() {
  const catId = document.getElementById('battle-cat-select')?.value;
  const timeQ = parseInt(document.getElementById('battle-timer-select')?.value || '30');
  const room = document.getElementById('battle-room-select')?.value || '';

  if (!catId) { showToast('เลือกหมวดหมู่ก่อน', '⚠️'); return; }

  // Count actual questions in the selected category
  let qCount = 0;
  if (quizState && quizState.questions) {
    qCount = Object.values(quizState.questions).filter(q => q.catId === catId).length;
  }
  if (qCount === 0) { showToast('หมวดหมู่นี้ยังไม่มีข้อสอบ', '⚠️'); return; }

  const db = firebase.database();
  db.ref('battle/active').set({
    status: 'lobby',
    categoryId: catId,
    questionCount: qCount,
    timePerQ: timeQ,
    roomFilter: room,
    createdAt: Date.now(),
    participants: {},
    brackets: {},
    currentRound: 0,
    totalRounds: 0,
  }).then(() => {
    showToast('สร้าง Battle สำเร็จ!', '⚔️');
  });
}

// ── Helper: assign questions to matches (uses stable Firebase question IDs) ────
// catQIds: array of Firebase question keys in this category
// usedIds: array of already-used question IDs (tracks across rounds)
function assignQuestionsToMatches(matches, catQIds, qPerMatch, usedIds) {
  const total = catQIds.length;
  if (total === 0) return;
  const matchIds = Object.keys(matches).filter(k => k !== 'bye');
  // Each round offset by number of already-used questions so new rounds get fresh questions
  const poolStart = usedIds.length % total;
  matchIds.forEach((matchId, mi) => {
    const qIds = [];
    for (let qi = 0; qi < qPerMatch; qi++) {
      // Interleave: match 0 gets slots 0,M,2M... match 1 gets slots 1,M+1,2M+1...
      // so pairs in the SAME round get DIFFERENT questions
      const idx = (poolStart + mi + qi * matchIds.length) % total;
      qIds.push(catQIds[idx]);
    }
    matches[matchId].questionIds = qIds;  // Store IDs, not indices
    qIds.forEach(id => { if (!usedIds.includes(id)) usedIds.push(id); });
  });
}

// ── Admin: Start Battle (create bracket) ────────────────────────
function adminStartBattle() {
  const data = battleState.battleData;
  if (!data) return;

  const allStudents = loadDB().students || [];
  let participants = Object.values(data.participants || {}).map(p => p.studentId);

  if (data.roomFilter) {
    participants = participants.filter(id => {
      const s = allStudents.find(st => st.id === id);
      return s && s.room === data.roomFilter;
    });
  }

  if (participants.length < 2) {
    showToast('ต้องมีผู้เข้าร่วมอย่างน้อย 2 คน', '⚠️');
    return;
  }

  // Get question IDs for this category (keys from Firebase — stable & reliable)
  const questionMap = quizState.questions || {};
  const catQIds = Object.keys(questionMap).filter(k => questionMap[k].catId === data.categoryId);
  const numMatches = Math.floor(participants.length / 2);
  // Distribute evenly: e.g. 10 questions / 5 pairs = 2 questions each pair
  const qPerMatch = catQIds.length > 0
    ? Math.max(1, Math.min(10, Math.floor(catQIds.length / Math.max(numMatches, 1)) || catQIds.length))
    : 5;

  const shuffled = [...participants].sort(() => Math.random() - 0.5);
  const brackets = {};
  const round1 = {};
  for (let i = 0; i < shuffled.length - 1; i += 2) {
    const matchId = `m${Math.floor(i/2)+1}`;
    round1[matchId] = { player1: shuffled[i], player2: shuffled[i+1], status: 'playing' };
    round1[matchId][`score_${shuffled[i]}`] = 0;
    round1[matchId][`score_${shuffled[i+1]}`] = 0;
  }
  if (shuffled.length % 2 === 1) {
    const byeId = shuffled[shuffled.length - 1];
    round1['bye'] = { player1: byeId, player2: null, status: 'done', winner: byeId };
  }

  // Assign question IDs to each match
  const usedIds = [];
  assignQuestionsToMatches(round1, catQIds, qPerMatch, usedIds);
  brackets['1'] = round1;

  const totalRounds = Math.ceil(Math.log2(shuffled.length));

  firebase.database().ref('battle/active').update({
    status: 'running',
    brackets,
    currentRound: 1,
    totalRounds,
    qPerMatch,
    usedQuestionIds: usedIds,
    startedAt: Date.now(),
  }).then(() => {
    showToast('Battle เริ่มแล้ว! 🔥', '⚔️');
  });
}

// ── Admin: Advance Round ─────────────────────────────────────────
function adminAdvanceRound() {
  const data = battleState.battleData;
  if (!data) return;

  const db = firebase.database();
  const allStudents = loadDB().students || [];
  const currentRound = data.currentRound || 1;
  const currentMatches = data.brackets?.[String(currentRound)] || {};

  // Check all done
  const allDone = Object.values(currentMatches).every(m => m.status === 'done');
  if (!allDone) {
    if (!confirm('ยังมีแมทช์ที่ยังไม่เสร็จ ต้องการไปรอบต่อไปหรือไม่?')) return;
  }

  // Collect winners
  const winners = Object.values(currentMatches).map(m => m.winner).filter(Boolean);

  if (winners.length === 1) {
    // Champion!
    db.ref('battle/active').update({
      status: 'finished',
      champion: winners[0],
      finishedAt: Date.now(),
    });
    showToast('มีแชมป์แล้ว! 🏆', '👑');
    return;
  }

  if (winners.length < 2) {
    showToast('ผู้เข้ารอบไม่พอ', '⚠️');
    return;
  }

  // Create next round bracket
  const nextRound = currentRound + 1;
  const shuffled = [...winners].sort(() => Math.random() - 0.5);
  const nextMatches = {};
  for (let i = 0; i < shuffled.length - 1; i += 2) {
    const matchId = `m${Math.floor(i/2)+1}`;
    nextMatches[matchId] = { player1: shuffled[i], player2: shuffled[i+1], status: 'playing' };
    nextMatches[matchId][`score_${shuffled[i]}`] = 0;
    nextMatches[matchId][`score_${shuffled[i+1]}`] = 0;
  }
  if (shuffled.length % 2 === 1) {
    const byeId = shuffled[shuffled.length - 1];
    nextMatches['bye'] = { player1: byeId, player2: null, status: 'done', winner: byeId };
  }

  // Assign different question IDs for next round (avoid reusing previous rounds' questions)
  const questionMap = quizState.questions || {};
  const catQIds = Object.keys(questionMap).filter(k => questionMap[k].catId === data.categoryId);
  const qPerMatch = data.qPerMatch || 5;
  const prevUsed = data.usedQuestionIds || [];
  const usedIds = [...prevUsed];
  assignQuestionsToMatches(nextMatches, catQIds, qPerMatch, usedIds);

  db.ref('battle/active').update({
    currentRound: nextRound,
    [`brackets/${nextRound}`]: nextMatches,
    usedQuestionIds: usedIds,
  }).then(() => {
    battleState.vsShown = false;
    showToast(`รอบ ${nextRound} เริ่มแล้ว!`, '⚔️');
  });
}

// ── Admin: Reset Battle ───────────────────────────────────────────
function adminResetBattle() {
  if (!confirm('รีเซ็ต Battle ทั้งหมด?')) return;
  const db = firebase.database();
  db.ref('battle/active').remove().then(() => {
    battleState.vsShown = false;
    showToast('รีเซ็ต Battle แล้ว', '🗑️');
  });
}

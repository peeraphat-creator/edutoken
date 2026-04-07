// grouping.js - Script for Random Group Picker System

let allNamesList = [];
let specificLocks = {}; // Format: { groupNumber: [name1, name2] }
let isGroupingAnimating = false;

// Audio Context for sound effect
const GroupingSound = {
  ctx: null,
  init() {
    if (!this.ctx) {
      this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    }
  },
  play(type) {
    this.init();
    if (this.ctx.state === 'suspended') this.ctx.resume();
    const now = this.ctx.currentTime;

    if (type === 'tick') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(600, now);
      osc.frequency.exponentialRampToValueAtTime(1000, now + 0.05);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.3, now + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.1);
      osc.start(now); osc.stop(now + 0.1);

    } else if (type === 'slot') {
      // Fast slot machine tick - high-pitched click
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.type = 'square';
      osc.frequency.setValueAtTime(1200 + Math.random() * 400, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.04);
      osc.start(now); osc.stop(now + 0.04);

    } else if (type === 'countdown') {
      // Deep dramatic countdown beep
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(220, now);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.5, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.6);
      osc.start(now); osc.stop(now + 0.6);

    } else if (type === 'countdown_final') {
      // Final "GO!" sound - rising sweep
      [220, 330, 440, 660].forEach((f, i) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sawtooth'; o.connect(g); g.connect(this.ctx.destination);
        o.frequency.setValueAtTime(f, now + i * 0.06);
        g.gain.setValueAtTime(0, now + i * 0.06);
        g.gain.linearRampToValueAtTime(0.3, now + i * 0.06 + 0.03);
        g.gain.exponentialRampToValueAtTime(0.01, now + i * 0.06 + 0.3);
        o.start(now + i * 0.06); o.stop(now + i * 0.06 + 0.3);
      });

    } else if (type === 'suspense') {
      // Low rumble suspense
      const bufferSize = this.ctx.sampleRate * 0.4;
      const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) data[i] = (Math.random() * 2 - 1) * 0.5;
      const noise = this.ctx.createBufferSource();
      noise.buffer = buffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 120;
      const gain = this.ctx.createGain();
      noise.connect(filter); filter.connect(gain); gain.connect(this.ctx.destination);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.4, now + 0.1);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
      noise.start(now); noise.stop(now + 0.4);

    } else if (type === 'spotlight') {
      // Spotlight "whoosh" reveal
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(100, now);
      osc.frequency.exponentialRampToValueAtTime(600, now + 0.15);
      osc.frequency.exponentialRampToValueAtTime(400, now + 0.3);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.4, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.4);
      osc.start(now); osc.stop(now + 0.4);

    } else if (type === 'flip') {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.connect(gain); gain.connect(this.ctx.destination);
      osc.type = 'sine';
      osc.frequency.setValueAtTime(300, now);
      osc.frequency.exponentialRampToValueAtTime(800, now + 0.1);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(0.5, now + 0.05);
      gain.gain.exponentialRampToValueAtTime(0.01, now + 0.2);
      osc.start(now); osc.stop(now + 0.2);

    } else if (type === 'reveal') {
      // Dramatic reveal chord
      [261.63, 329.63, 392, 523.25].forEach((f, i) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'triangle'; o.connect(g); g.connect(this.ctx.destination);
        o.frequency.value = f;
        g.gain.setValueAtTime(0, now + i * 0.03);
        g.gain.linearRampToValueAtTime(0.2, now + i * 0.03 + 0.05);
        g.gain.exponentialRampToValueAtTime(0.01, now + i * 0.03 + 0.8);
        o.start(now + i * 0.03); o.stop(now + i * 0.03 + 0.8);
      });

    } else if (type === 'win') {
      // Fanfare
      [440, 554.37, 659.25, 880].forEach((f, i) => {
        const o = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        o.type = 'sine';
        o.connect(g); g.connect(this.ctx.destination);
        o.frequency.value = f;
        g.gain.setValueAtTime(0, now + i * 0.15);
        g.gain.linearRampToValueAtTime(0.3, now + i * 0.15 + 0.05);
        g.gain.exponentialRampToValueAtTime(0.01, now + i * 0.15 + 1);
        o.start(now + i * 0.15); o.stop(now + i * 0.15 + 1);
      });
    }
  }
};

function switchGroupingTab(tab) {
  document.getElementById('g-tab-excel').classList.add('hidden');
  document.getElementById('g-tab-manual').classList.add('hidden');
  document.getElementById('g-tab-btn-excel').classList.remove('active');
  document.getElementById('g-tab-btn-manual').classList.remove('active');
  
  document.getElementById(`g-tab-${tab}`).classList.remove('hidden');
  document.getElementById(`g-tab-btn-${tab}`).classList.add('active');
}

function handleGroupingExcelUpload(event) {
  const file = event.target.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = function(e) {
    const data = new Uint8Array(e.target.result);
    // require xlsx loaded in html
    if(typeof XLSX === 'undefined') {
      alert("Error: ขาดไลบรารี XLSX");
      return;
    }
    const workbook = XLSX.read(data, {type: 'array'});
    const firstSheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[firstSheetName];
    // Convert to JSON array of arrays
    const json = XLSX.utils.sheet_to_json(worksheet, {header: 1});
    
    // Read only the first column
    const newNames = [];
    json.forEach(row => {
      if (row.length > 0 && row[0]) {
        let name = String(row[0]).trim();
        if(name && name.toLowerCase() !== 'ชื่อ' && name.toLowerCase() !== 'name') {
          newNames.push(name);
        }
      }
    });

    if (newNames.length > 0) {
      addNamesToList(newNames);
      document.getElementById('group-excel-file').value = ''; // reset
    } else {
      alert("ไม่พบข้อมูลชื่อในคอลัมน์แรกเลย");
    }
  };
  reader.readAsArrayBuffer(file);
}

function loadManualNamesForGrouping() {
  const text = document.getElementById('group-manual-text').value;
  const names = text.split('\n').map(n => n.trim()).filter(n => n !== '');
  if (names.length > 0) {
    addNamesToList(names);
    document.getElementById('group-manual-text').value = '';
  }
}

function addNamesToList(names) {
  names.forEach(n => {
    if (!allNamesList.includes(n)) {
      allNamesList.push(n);
    }
  });
  updateNamesListUI();
  GroupingSound.play('flip');
}

function removeNameFromList(nameToRemove) {
  allNamesList = allNamesList.filter(n => n !== nameToRemove);
  // Also remove from locks
  for (let group in specificLocks) {
    specificLocks[group] = specificLocks[group].filter(n => n !== nameToRemove);
  }
  updateNamesListUI();
  renderSpecificGroupsLockUI();
}

function clearAllGroupingNames() {
  if (confirm("ต้องการล้างรายชื่อและความพยายามจัดกลุ่มทั้งหมดหรือไม่?")) {
    allNamesList = [];
    specificLocks = {};
    updateNamesListUI();
    renderSpecificGroupsLockUI();
  }
}

function updateNamesListUI() {
  document.getElementById('g-total-names').textContent = allNamesList.length;
  
  const container = document.getElementById('g-names-list');
  if (allNamesList.length === 0) {
    container.innerHTML = `<div class="empty-state" style="padding: 30px 20px;">
        <span style="font-size:2rem;display:block;margin-bottom:10px;opacity:0.5;">📋</span>
        ยังไม่มีรายชื่อนักเรียน
      </div>`;
    return;
  }

  container.innerHTML = allNamesList.map((name, index) => {
    return `<div class="g-name-item">
      <span>${index + 1}. ${name}</span>
      <button onclick="removeNameFromList('${name}')" class="g-name-del">✕</button>
    </div>`;
  }).join('');
}

// ========================
// Specific Group Assignment
// ========================

function getGroupsCount() {
  return parseInt(document.getElementById('g-num-groups').value) || 1;
}

function renderSpecificGroupsLockUI() {
  const numGroups = getGroupsCount();
  const container = document.getElementById('g-specific-groups');
  
  let html = '';
  const colors = ['#f43f5e', '#3b82f6', '#eab308', '#a855f7', '#10b981', '#f97316', '#0ea5e9', '#ec4899'];
  
  for (let i = 1; i <= numGroups; i++) {
    const cColor = colors[(i - 1) % colors.length];
    const lockedNames = specificLocks[i] || [];
    
    html += `<div class="g-sg-card" style="border-left: 4px solid ${cColor}">
      <div class="g-sg-header">กลุ่มที่ ${i}</div>
      <div class="g-sg-body">`;
      
    if (lockedNames.length === 0) {
      html += `<span style="color:var(--text-muted); font-size:0.8rem;">สุ่มอัตโนมัติ</span>`;
    } else {
      lockedNames.forEach(name => {
         html += `<div class="g-sg-locked-name">${name}</div>`;
      });
    }
    
    html += `</div></div>`;
  }
  
  if (numGroups > 0) {
    container.innerHTML = html;
  } else {
    container.innerHTML = `<p style="color:var(--text-muted); text-align:center;">กรุณาระบุจำนวนกลุ่ม</p>`;
  }
  
  // Also update combobox in modal
  const modalSelect = document.getElementById('g-specific-group-filter');
  const currentVal = modalSelect.value;
  modalSelect.innerHTML = '';
  for(let i=1; i<=numGroups; i++) {
    modalSelect.innerHTML += `<option value="${i}">กลุ่มที่ ${i}</option>`;
  }
  if (currentVal) modalSelect.value = currentVal;
}

function openGroupingSpecificAssignModal() {
  if (allNamesList.length === 0) {
    alert("กรุณานำเข้ารายชื่อนักเรียนก่อน");
    return;
  }
  document.getElementById('g-specific-modal').classList.remove('hidden');
  renderSpecificModalList();
}

function renderSpecificModalList() {
  const search = document.getElementById('g-specific-search').value.toLowerCase();
  const container = document.getElementById('g-specific-modal-list');
  const targetGroup = parseInt(document.getElementById('g-specific-group-filter').value) || 1;
  const numGroups = getGroupsCount();
  
  let html = '';
  
  allNamesList.forEach(name => {
    if (search && !name.toLowerCase().includes(search)) return;
    
    // Find if this user is already locked in any group
    let currentLockedGroup = null;
    for (let g = 1; g <= numGroups; g++) {
      if (specificLocks[g] && specificLocks[g].includes(name)) {
        currentLockedGroup = g;
        break;
      }
    }
    
    if (currentLockedGroup) {
      html += `<div class="g-sn-item assigned">
        <div>
          <span style="font-weight:bold;">${name}</span>
          <div style="font-size:0.7rem; color:var(--primary);">🔒 อยู่กลุ่มที่ ${currentLockedGroup}</div>
        </div>
        <button onclick="toggleSpecificLock('${name}', null)">✕</button>
      </div>`;
    } else {
      html += `<div class="g-sn-item" onclick="toggleSpecificLock('${name}', ${targetGroup})">
        <span>${name}</span>
        <span style="opacity:0.5;">+ เพิ่ม</span>
      </div>`;
    }
  });
  
  container.innerHTML = html;
}

function toggleSpecificLock(name, targetGroup) {
  // First remove from any existing lock
  for (let g in specificLocks) {
    if (specificLocks[g]) {
       specificLocks[g] = specificLocks[g].filter(n => n !== name);
    }
  }
  
  // Then add to target group if provided
  if (targetGroup !== null) {
    if (!specificLocks[targetGroup]) specificLocks[targetGroup] = [];
    specificLocks[targetGroup].push(name);
    GroupingSound.play('tick');
  }
  
  renderSpecificGroupsLockUI();
  renderSpecificModalList();
}

// When combo box changes in modal
document.getElementById('g-specific-group-filter').addEventListener('change', renderSpecificModalList);

// ========================
// Grouping & Animation Engine
// ========================

let finalGroups = [];

function startRandomGroupingAnimation() {
  if (isGroupingAnimating) return;
  const numGroups = getGroupsCount();
  
  if (allNamesList.length === 0) {
    alert('ไม่มีรายชื่อ กรุณาเพิ่มรายชื่อก่อนครับ');
    return;
  }
  if (numGroups < 1 || numGroups > allNamesList.length) {
    alert('จำนวนกลุ่มไม่ถูกต้อง (ควรอยู่ระหว่าง 1 ถึงจำนวนรายชื่อ)');
    return;
  }

  isGroupingAnimating = true;

  // 1. Preparation logic
  finalGroups = Array.from({length: numGroups}, () => []);
  
  // 1.1 Put specifically assigned ones first
  let availableNames = [...allNamesList];
  
  for (let i = 1; i <= numGroups; i++) {
    if (specificLocks[i]) {
      specificLocks[i].forEach(lockedName => {
         if (availableNames.includes(lockedName)) {
           finalGroups[i-1].push(lockedName);
           availableNames = availableNames.filter(n => n !== lockedName);
         }
      });
    }
  }

  // 1.2 Shuffle remaining
  availableNames.sort(() => Math.random() - 0.5);

  // 1.3 Distribute remaining evenly
  while(availableNames.length > 0) {
    let minLengths = finalGroups.map(g => g.length);
    let minSize = Math.min(...minLengths);
    let eligibleIndices = [];
    for(let i=0; i<numGroups; i++) {
      if(finalGroups[i].length === minSize) eligibleIndices.push(i);
    }
    let chosenIndex = eligibleIndices[Math.floor(Math.random() * eligibleIndices.length)];
    finalGroups[chosenIndex].push(availableNames.pop());
  }

  // 2. Show overlay
  const overlay = document.getElementById('g-fullscreen-result');
  overlay.classList.remove('hidden');
  document.getElementById('g-close-result-btn').style.display = 'none';
  const container = document.getElementById('g-result-cards-container');
  container.innerHTML = '';
  resizeConfettiCanvas();

  // ─────────────────────────────────────────────
  // PHASE 1: CINEMATIC INTRO + SLOT MACHINE (4s)
  // ─────────────────────────────────────────────

  // Create slot machine overlay
  const slotOverlay = document.createElement('div');
  slotOverlay.id = 'g-slot-overlay';
  
  // Determine number of reels to show (match numGroups, but cap at 8 for UI reasons)
  const displayReelsCount = Math.min(Math.max(numGroups, 3), 8);
  
  let reelsHtml = '';
  for (let i = 1; i <= displayReelsCount; i++) {
    reelsHtml += `
      <div class="g-slot-reel-wrap">
        <div class="g-slot-reel-mask"></div>
        <div class="g-slot-reel" id="g-slot-reel-${i}"></div>
      </div>
    `;
  }

  slotOverlay.innerHTML = `
    <div class="g-slot-content">
      <div class="g-slot-title-top">🎲 กำลังสุ่มรายชื่อ...</div>
      <div class="g-slot-machine">
        ${reelsHtml}
      </div>
      <div class="g-slot-sub">ระบบกำลังประมวลผล...</div>
    </div>
  `;
  overlay.appendChild(slotOverlay);
  document.getElementById('g-result-title').textContent = '';

  // Animate slot reels
  const allN = [...allNamesList];
  let slotIntervals = [];
  const reelIndices = Array.from({length: displayReelsCount}, (_, i) => i + 1);
  
  reelIndices.forEach((reelNum, ri) => {
    const reel = document.getElementById(`g-slot-reel-${reelNum}`);
    if (!reel) return;
    const iv = setInterval(() => {
      const idx = Math.floor(Math.random() * allN.length);
      reel.style.transition = 'transform 0.06s ease';
      reel.style.transform = `translateY(-${idx * 60}px)`;
      reel.innerHTML = allN.map(n => `<div class="g-slot-item">${n}</div>`).join('');
      GroupingSound.play('slot');
    }, 80 + ri * 20);
    slotIntervals.push(iv);
  });

  // ─────────────────────────────────────────────
  // PHASE 2: COUNTDOWN 3...2...1...GO! (after 2.5s, takes 3s)
  // ─────────────────────────────────────────────
  setTimeout(() => {
    // Stop slot reels gradually
    slotIntervals.forEach(iv => clearInterval(iv));

    const cdOverlay = document.createElement('div');
    cdOverlay.id = 'g-countdown-overlay';
    cdOverlay.innerHTML = `<div class="g-cd-number" id="g-cd-number">3</div>`;
    overlay.appendChild(cdOverlay);

    // Stop slot animation
    const slotOv = document.getElementById('g-slot-overlay');
    if (slotOv) slotOv.style.opacity = '0.3';

    let count = 3;

    const doCount = () => {
      const numEl = document.getElementById('g-cd-number');
      if (!numEl) return;
      if (count > 0) {
        numEl.style.animation = 'none';
        numEl.offsetHeight; // reflow
        numEl.style.animation = 'g-cd-pop 0.9s cubic-bezier(0.36, 0.07, 0.19, 0.97) forwards';
        numEl.textContent = count;
        numEl.style.color = count === 3 ? '#f43f5e' : count === 2 ? '#eab308' : '#10b981';
        numEl.style.textShadow = `0 0 60px ${count === 3 ? '#f43f5e' : count === 2 ? '#eab308' : '#10b981'}`;
        GroupingSound.play('countdown');
        count--;
        setTimeout(doCount, 1000);
      } else {
        numEl.style.animation = 'none';
        numEl.offsetHeight;
        numEl.style.animation = 'g-cd-go 0.7s cubic-bezier(0.36, 0.07, 0.19, 0.97) forwards';
        numEl.textContent = '🚀 GO!';
        numEl.style.color = '#fff';
        numEl.style.textShadow = '0 0 80px #fff, 0 0 40px #10b981';
        GroupingSound.play('countdown_final');

        // Remove both overlays
        setTimeout(() => {
          const slotOv = document.getElementById('g-slot-overlay');
          if (slotOv) slotOv.remove();
          cdOverlay.style.animation = 'g-fade-out 0.5s ease forwards';
          setTimeout(() => {
            cdOverlay.remove();
            showCardsPhase();
          }, 500);
        }, 700);
      }
    };

    doCount();

  }, 2500);

  // ─────────────────────────────────────────────
  // PHASE 3: SHOW CARDS + SPOTLIGHT REVEAL
  // ─────────────────────────────────────────────
  function showCardsPhase() {
    const colors = ['#f43f5e', '#3b82f6', '#eab308', '#059669', '#10b981', '#f97316', '#0ea5e9', '#34d399'];

    document.getElementById('g-result-title').textContent = '🔍 เตรียมเปิดผล...';

    // Draw facedown cards
    finalGroups.forEach((val, index) => {
      const cColor = colors[index % colors.length];
      const cardEl = document.createElement('div');
      cardEl.className = 'g-group-card-3d';
      cardEl.id = `g-card-${index}`;
      cardEl.style.opacity = '0';
      cardEl.style.transform = 'translateY(60px) scale(0.8)';
      
      cardEl.innerHTML = `
        <div class="g-card-inner" id="g-card-inner-${index}">
          <div class="g-card-front">
            <div style="font-size:4rem; margin-bottom:10px;">❓</div>
            <div style="font-size:1.5rem; font-weight:bold;">กลุ่มที่ ${index+1}</div>
          </div>
          <div class="g-card-back" style="background: linear-gradient(135deg, ${cColor}dd, ${cColor}aa); border-color: ${cColor};">
            <h3 class="g-card-back-title">กลุ่มที่ ${index+1}</h3>
            <div class="g-card-back-list" id="g-card-list-${index}"></div>
          </div>
        </div>
      `;
      container.appendChild(cardEl);
    });

    // Entrance: cascade in
    finalGroups.forEach((_, index) => {
      setTimeout(() => {
        const el = document.getElementById(`g-card-${index}`);
        if(el) {
          el.style.transition = 'all 0.55s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
          el.style.opacity = '1';
          el.style.transform = 'translateY(0) scale(1)';
          GroupingSound.play('suspense');
        }
      }, 120 * index);
    });

    // Wait for cards to appear, then do dramatic spotlight reveal per card
    const cardEntranceTime = finalGroups.length * 120 + 400;

    setTimeout(() => {
      document.getElementById('g-result-title').textContent = '✨ เตรียมเปิดผลกลุ่ม...';
    }, cardEntranceTime);

    // Reveal each card with spotlight + shake
    const REVEAL_GAP = 2200; // time between each group reveal

    finalGroups.forEach((groupData, index) => {
      const revealTime = cardEntranceTime + 500 + index * REVEAL_GAP;

      // Step A: spotlight pulse on card (400ms before flip)
      setTimeout(() => {
        const el = document.getElementById(`g-card-${index}`);
        if (el) {
          document.getElementById('g-result-title').textContent = `🔮 กำลังเปิดกลุ่มที่ ${index + 1}...`;
          el.classList.add('g-card-spotlight');
          GroupingSound.play('spotlight');
        }
      }, revealTime - 400);

      // Step B: shake + flip
      setTimeout(() => {
        GroupingSound.play('reveal');
        const inner = document.getElementById(`g-card-inner-${index}`);
        const el = document.getElementById(`g-card-${index}`);
        if (inner) {
          inner.classList.add('flipped');

          // Remove spotlight class
          if (el) {
            el.classList.remove('g-card-spotlight');
            el.classList.add('g-card-revealed');
          }

          // Populate names with stagger
          const listEl = document.getElementById(`g-card-list-${index}`);
          if (listEl) {
            groupData.forEach((name, ni) => {
              setTimeout(() => {
                const nameEl = document.createElement('div');
                nameEl.className = 'g-cd-name g-cd-name-enter';
                nameEl.textContent = name;
                listEl.appendChild(nameEl);
                // trigger animation
                requestAnimationFrame(() => {
                  requestAnimationFrame(() => {
                    nameEl.style.animation = 'g-name-pop 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) forwards';
                  });
                });
              }, ni * 120);
            });
          }
        }
      }, revealTime);
    });

    // Final celebration
    const endTime = cardEntranceTime + 500 + finalGroups.length * REVEAL_GAP + 600;
    setTimeout(() => {
      isGroupingAnimating = false;
      document.getElementById('g-result-title').textContent = '🎉 สร้างกลุ่มสำเร็จ! 🎉';
      GroupingSound.play('win');
      document.getElementById('g-close-result-btn').style.display = 'inline-block';
      startConfetti();
    }, endTime);
  }
}

function closeGroupingResult() {
  document.getElementById('g-fullscreen-result').classList.add('hidden');
  stopConfetti();
}

// ========================
// Confetti System
// ========================
let confettiParticles = [];
let confettiCtx = null;
let confettiW = 0;
let confettiH = 0;
let confettiEq;

function resizeConfettiCanvas() {
  const canvas = document.getElementById('g-particles-canvas');
  if (canvas) {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
    confettiW = canvas.width;
    confettiH = canvas.height;
    confettiCtx = canvas.getContext('2d');
  }
}

window.addEventListener('resize', resizeConfettiCanvas);

function startConfetti() {
  if(!confettiCtx) resizeConfettiCanvas();
  confettiParticles = [];
  const colors = ['#f43f5e', '#3b82f6', '#eab308', '#a855f7', '#10b981', '#f97316', '#0ea5e9', '#ec4899', '#ffffff'];
  
  for (let i = 0; i < 150; i++) {
    confettiParticles.push({
      x: Math.random() * confettiW,
      y: (Math.random() * confettiH) - confettiH, // start slightly above
      w: Math.random() * 8 + 4,
      h: Math.random() * 8 + 4,
      color: colors[Math.floor(Math.random() * colors.length)],
      vy: Math.random() * 5 + 2,
      vx: (Math.random() - 0.5) * 4,
      rot: Math.random() * 360,
      rotr: (Math.random() - 0.5) * 10
    });
  }
  
  if (!confettiEq) {
    function animate() {
      if(confettiParticles.length === 0) return;
      confettiCtx.clearRect(0, 0, confettiW, confettiH);
      for(let i=0; i<confettiParticles.length; i++) {
        let p = confettiParticles[i];
        confettiCtx.save();
        confettiCtx.translate(p.x, p.y);
        confettiCtx.rotate(p.rot * Math.PI / 180);
        confettiCtx.fillStyle = p.color;
        confettiCtx.fillRect(-p.w/2, -p.h/2, p.w, p.h);
        confettiCtx.restore();
        
        p.x += p.vx;
        p.y += p.vy;
        p.rot += p.rotr;
        
        // boundary
        if (p.x < 0 || p.x > confettiW) p.vx *= -1;
      }
      // Keep only particles on screen
      confettiParticles = confettiParticles.filter(p => p.y < confettiH + 50);
      confettiEq = requestAnimationFrame(animate);
    }
    animate();
  }
}

function stopConfetti() {
  confettiParticles = [];
  if (confettiCtx) confettiCtx.clearRect(0, 0, confettiW, confettiH);
  if (confettiEq) cancelAnimationFrame(confettiEq);
  confettiEq = null;
}

// Initialization calls
document.addEventListener('DOMContentLoaded', () => {
  renderSpecificGroupsLockUI();
});

import * as security from './crypto.js';
import * as db from './storage.js';
import { setMotion, getMotion, feedback, syncNavPill } from './motion3d.js';

const $ = (id) => document.getElementById(id);
const esc = (v) =>
  String(v ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );
const uid = () => crypto.randomUUID();
const formatDate = (t) => new Date(t).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const paths = {
  lock: 'M5 10H19V21H5Z M8 10V7A4 4 0 0 1 16 7V10M12 14V17',
  sun: 'M17 12A5 5 0 1 1 7 12A5 5 0 1 1 17 12M12 1V3M12 21V23M1 12H3M21 12H23M4 4L6 6M18 18L20 20M4 20L6 18M18 6L20 4',
  moon: 'M20 15A9 9 0 0 1 9 3A9.3 9.3 0 1 0 20 15Z',
  spark: 'M12 2L14.5 9.5L22 12L14.5 14.5L12 22L9.5 14.5L2 12L9.5 9.5Z',
  all: 'M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z',
  star: 'M12 2L15 9 22 9 17 14 18 21 12 17 6 21 7 14 2 9 9 9Z',
  key: 'M14 13A6 6 0 1 0 11 10L3 18V21H7V18H10ZM17 7H17.2',
  id: 'M2 4H22V20H2ZM12 15Q8 11 5 15M10 10A2 2 0 1 1 6 10A2 2 0 1 1 10 10M15 9H19M15 13H18',
  bank: 'M2 5H22V19H2ZM2 10H22M6 15H10',
  note: 'M5 2H19V16L13 22H5ZM13 22V16H19M9 7H15M9 11H13',
  wifi: 'M2 8Q12 -1 22 8M5 12Q12 5 19 12M8 16Q12 12 16 16M12 20H12.2',
  doc: 'M5 2H14L20 8V22H5ZM14 2V8H20M9 13H16M9 17H13',
  shield: 'M12 2L21 6V11Q21 18 12 22Q3 18 3 11V6ZM8 12L11 15 16 9',
  trash: 'M3 6H21M9 6V3H15V6M5 6L6 21H18L19 6M10 10V17M14 10V17',
  search: 'M17 10A7 7 0 1 1 3 10A7 7 0 1 1 17 10M15 15L21 21',
  copy: 'M9 8H20V21H9ZM5 16H3V3H15V5',
  filter: 'M3 7H8M12 7H21M3 17H13M17 17H21M8 5H12V9H8ZM13 15H17V19H13Z',
  settings: 'M21 12A9 9 0 1 1 3 12A9 9 0 1 1 21 12M15 12A3 3 0 1 1 9 12A3 3 0 1 1 15 12M12 1V4M12 20V23M1 12H4M20 12H23',
  menu: 'M3 5H21M3 12H21M3 19H21',
  erase: 'M9 5H22V19H9L2 12ZM12 9L18 15M12 15L18 9',
  edit: 'M4 16L16 4 20 8 8 20 3 21ZM13 7L17 11',
  back: 'M15 5L8 12 15 19',
  close: 'M6 6L18 18M18 6L6 18',
  log: 'M3 11A9 9 0 1 1 5 18M2 6V11H7M12 7V12L16 14',
  expand: 'M4 9V4H9M15 4H20V9M4 15V20H9M15 20H20V15',
  wand: 'M15 4V2M15 16V14M8 9H10M20 9H22M17.8 11.8L19 13M17.8 6.2L19 5M3 21L12 12M12.2 6.2L11 5',
  download: 'M12 3V15M7 10L12 15L17 10M4 20H20',
};

const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${paths[name] || ''}"/></svg>`;
const btn = (action, text, value = '', cls = '', title = '') =>
  `<button type="button" class="${cls}" data-action="${action}" data-value="${esc(value)}" ${title ? `aria-label="${esc(title)}" title="${esc(title)}"` : ''}>${text}</button>`;
const ib = (a, i, t, v = '', cls = '') => btn(a, icon(i), v, cls, t);
const options = (pairs, selected) =>
  pairs.map(([v, t]) => `<option value="${esc(v)}" ${String(v) === String(selected) ? 'selected' : ''}>${esc(t)}</option>`).join('');
const select = (id, label, pairs, value) => `<label>${label}<select id="${id}">${options(pairs, value)}</select></label>`;
const input = (id, label, value = '', type = 'text', extra = '') =>
  `<label>${label}<input id="${id}" type="${type}" value="${esc(value)}" autocomplete="off" ${extra}></label>`;
const check = (id, label, on) => `<label class="check"><input type="checkbox" id="${id}" ${on ? 'checked' : ''}>${label}</label>`;

const types = ['รหัสผ่านแอป', 'บัตรประจำตัว', 'บัตรและบัญชี', 'โน้ตลับ', 'Wi-Fi', 'เอกสารและลิขสิทธิ์'];
const symbols = ['key', 'id', 'bank', 'note', 'wifi', 'doc'];
const motionLabels = { full: '3D เต็มรูปแบบ', soft: '3D นุ่มนวล', off: 'ประหยัดพลังงาน' };
const motionOrder = ['full', 'soft', 'off'];

const fields = [
  [
    ['url', 'เว็บไซต์ / แอป', 'url'],
    ['user', 'Username / Email'],
    ['pass', 'รหัสผ่าน', 'secret'],
    ['otp', '2FA Secret (Base32 หรือ otpauth://)', 'secret'],
    ['question', 'คำถามกันลืม'],
  ],
  [
    ['thai', 'ชื่อ-นามสกุล (ไทย)'],
    ['english', 'ชื่อ-นามสกุล (อังกฤษ)'],
    ['national', 'เลขบัตรประชาชน', 'secret'],
    ['passport', 'เลขพาสปอร์ต', 'secret'],
    ['issue', 'วันออกบัตร', 'date'],
    ['expiry', 'วันหมดอายุ', 'date'],
    ['birth', 'วันเกิด', 'date'],
    ['blood', 'กรุ๊ปเลือด'],
    ['phone', 'เบอร์โทร'],
    ['email', 'อีเมล'],
    ['address', 'ที่อยู่'],
    ['contact', 'ผู้ติดต่อฉุกเฉิน'],
  ],
  [
    ['holder', 'ชื่อบนบัตร'],
    ['number', 'เลขบัตร', 'secret'],
    ['expiry', 'วันหมดอายุ', 'date'],
    ['cvv', 'รหัสหลังบัตร (CVV)', 'secret'],
    ['atm', 'รหัสกดเงิน (ATM PIN)', 'secret'],
    ['bank', 'ชื่อธนาคาร'],
    ['account', 'เลขบัญชีธนาคาร'],
    ['promptpay', 'PromptPay'],
  ],
  [['codes', 'ข้อความลับ / Recovery Codes', 'area']],
  [
    ['ssid', 'ชื่อเครือข่าย (SSID)'],
    ['protocol', 'ประเภทความปลอดภัย', 'protocol'],
    ['pass', 'รหัสผ่าน Wi-Fi', 'secret'],
    ['ip', 'IP เราเตอร์'],
  ],
  [
    ['license', 'License Key', 'secret'],
    ['email', 'อีเมลที่ลงทะเบียน'],
    ['expiry', 'วันต่ออายุ / หมดอายุ', 'date'],
  ],
];

const defaults = { minutes: 5, clipboard: 30, privacy: true, motion: 'full' };

const MAX_PROFILE_EMAILS = 5;

function profileEmails(p) {
  if (!p) return [];
  const raw = Array.isArray(p.emails) ? p.emails : p.email ? [p.email] : [];
  return [...new Set(raw.map((e) => String(e ?? '').trim()).filter(Boolean))].slice(0, MAX_PROFILE_EMAILS);
}

function profileEmailSummary(p) {
  const list = profileEmails(p);
  if (!list.length) return p?.username ? `@${p.username}` : 'ยังไม่ได้ตั้งอีเมล';
  return list.length === 1 ? list[0] : `${list[0]} (+${list.length - 1} อีเมล)`;
}

function avatarChar(p) {
  if (!p) return '◎';
  const list = profileEmails(p);
  const source = (p.name || list[0] || 'P').trim();
  return Array.from(source)[0]?.toUpperCase() || 'P';
}

function entry(type, profileId, data = {}) {
  const now = Date.now();
  return {
    id: uid(),
    profile: profileId,
    type,
    title: '',
    fields: [],
    history: [],
    images: [],
    tags: '',
    note: '',
    created: now,
    updated: now,
    changed: now,
    used: 0,
    ...data,
  };
}

function seed() {
  const pMain = uid();
  const pFamily = uid();
  const future = (days) => new Date(Date.now() + 86400000 * days).toISOString().slice(0, 10);
  return {
    profiles: [
      {
        id: pMain,
        name: 'ส่วนตัว',
        email: 'arin@example.com',
        emails: ['arin@example.com', 'arin.work@example.com'],
        username: 'arin.s',
        color: '#80caef',
      },
      {
        id: pFamily,
        name: 'ครอบครัว',
        email: 'family@example.com',
        emails: ['family@example.com'],
        username: '',
        color: '#e2c774',
      },
    ],
    settings: { ...defaults },
    log: [],
    items: [
      entry(0, pMain, {
        title: 'Apple Account / iCloud',
        user: 'arin@example.com',
        url: 'https://account.apple.com',
        pass: 'Luna#Blue72!skY',
        otp: 'JBSWY3DPEHPK3PXP',
        question: 'เมืองที่ชอบที่สุด',
        tags: 'Apple, สำคัญ',
        favorite: true,
        note: 'บัญชีตัวอย่างพร้อมรหัส 2FA คำนวณจริงตามเวลา',
      }),
      entry(2, pMain, {
        title: 'iVualt Obsidian Platinum',
        holder: 'ARIN SIRI',
        number: '4111111111111111',
        bank: 'iVualt Bank',
        expiry: future(730),
        cvv: '842',
        atm: '482910',
        account: '012-3-45678-9',
        promptpay: '080-000-0000',
        tags: 'การเงิน',
        favorite: true,
      }),
      entry(1, pMain, {
        title: 'บัตรประจำตัวประชาชน',
        thai: 'อริน สิริ',
        english: 'Arin Siri',
        national: '1 1000 00000 00 1',
        passport: 'AA0000000',
        issue: '2020-01-01',
        expiry: future(68),
        birth: '1998-03-12',
        blood: 'O',
        phone: '080-000-0000',
        email: 'arin@example.com',
        address: 'ขอนแก่น ประเทศไทย',
        contact: 'ครอบครัว · 081-111-1111',
        tags: 'เอกสารส่วนตัว',
      }),
      entry(3, pMain, {
        title: 'GitHub Recovery Codes',
        codes: 'MOON-4829-BLUE\nSTAR-0137-GOLD\nWAVE-8012-JADE\nNOVA-5519-MINT',
        tags: 'สำรอง, สำคัญ',
      }),
      entry(4, pFamily, {
        title: 'Home Fiber Wi-Fi',
        ssid: 'iVualt_Home_5G',
        protocol: 'WPA2',
        pass: 'Prism!Ocean:84',
        ip: '192.168.1.1',
        tags: 'บ้าน',
      }),
      entry(5, pMain, {
        title: 'Pro Studio License',
        email: 'arin@example.com',
        license: 'IVLT-2026-PRSM-9981',
        expiry: future(300),
        tags: 'ซอฟต์แวร์',
      }),
    ],
  };
}

let record,
  session,
  pin = '',
  pinMode = true,
  working = false,
  ready = false,
  lastActive = Date.now();
let profile = '',
  category = 'all',
  selected = '',
  filters = {},
  sort = 'used',
  draft = null,
  draftIsNew = false,
  values = [],
  generated = '',
  toastTimer,
  toastLeaveTimer,
  clipTimer,
  clipDisplay,
  usedTimer,
  lastTrashedId = '';
let epoch = 0,
  dialogVersion = 0,
  nativePromptOpen = false,
  fillingDefault = false,
  saveQueue = Promise.resolve();

const sheet = $('sheet');
const viewer = $('viewer');
const confirmDialog = $('confirmDialog');
const pref = (k) => localStorage.getItem(db.prefix + k);
const remember = (k, v) => localStorage.setItem(db.prefix + k, v);

// ==========================================================================
// Continuous Animated Dialog Engine (Open / In-Sheet Morph / Animated Close)
// ==========================================================================
const dialogTimers = new WeakMap();

function cancelDialogClose(el) {
  const pending = dialogTimers.get(el);
  if (pending) {
    clearTimeout(pending.id);
    dialogTimers.delete(el);
    el.classList.remove('closing');
    pending.resolve();
  }
}

function closeDialogAnimated(el, clearAfter = true) {
  if (!el || !el.open) return Promise.resolve();
  cancelDialogClose(el);
  if (document.documentElement.dataset.motion === 'off') {
    el.classList.remove('closing');
    el.close();
    if (clearAfter) el.replaceChildren();
    return Promise.resolve();
  }
  el.classList.add('closing');
  return new Promise((resolve) => {
    const id = setTimeout(() => {
      dialogTimers.delete(el);
      el.classList.remove('closing');
      if (el.open) el.close();
      if (clearAfter) el.replaceChildren();
      resolve();
    }, 235);
    dialogTimers.set(el, { id, resolve });
  });
}

function confirmSheet(title, message, okText = 'ยืนยัน', isDanger = false) {
  return new Promise((resolve) => {
    let settled = false;
    const finish = async (result) => {
      if (settled) return;
      settled = true;
      await closeDialogAnimated(confirmDialog, true);
      resolve(result);
    };
    cancelDialogClose(confirmDialog);
    confirmDialog.innerHTML = `
      <form autocomplete="off">
        <div class="row"><h2>${esc(title)}</h2>${ib('closeConfirm', 'close', 'ปิด', '', 'glass-icon-btn')}</div>
        <p>${esc(message)}</p>
        <div class="confirm-actions">
          <button type="button" class="glass-btn" id="confirmCancelBtn">ยกเลิก</button>
          <button type="submit" class="${isDanger ? 'danger-solid' : 'primary'}">${esc(okText)}</button>
        </div>
      </form>`;
    confirmDialog.querySelector('form').onsubmit = (e) => {
      e.preventDefault();
      finish(true);
    };
    confirmDialog.querySelector('#confirmCancelBtn').onclick = () => finish(false);
    confirmDialog.querySelector('[data-action="closeConfirm"]').onclick = () => finish(false);
    confirmDialog.oncancel = (e) => {
      e.preventDefault();
      finish(false);
    };
    confirmDialog.classList.remove('closing');
    if (!confirmDialog.open) confirmDialog.showModal();
  });
}

function hideToast() {
  const el = $('toast');
  if (el.hidden) return;
  if (document.documentElement.dataset.motion === 'off') {
    el.hidden = true;
    return;
  }
  el.classList.add('toast-leaving');
  clearTimeout(toastLeaveTimer);
  toastLeaveTimer = setTimeout(() => {
    el.classList.remove('toast-leaving');
    el.hidden = true;
  }, 240);
}

function toast(message, duration = 3400, undoAction = null) {
  clearTimeout(toastTimer);
  clearTimeout(toastLeaveTimer);
  clearInterval(clipDisplay);
  const el = $('toast');
  el.classList.remove('toast-leaving');
  el.replaceChildren();
  const span = document.createElement('span');
  span.textContent = message;
  el.append(span);
  if (undoAction) {
    const undoBtn = document.createElement('button');
    undoBtn.type = 'button';
    undoBtn.className = 'toast-undo';
    undoBtn.textContent = 'เลิกทำ';
    undoBtn.onclick = () => {
      clearTimeout(toastTimer);
      hideToast();
      undoAction();
    };
    el.append(undoBtn);
  }
  el.hidden = false;
  toastTimer = setTimeout(hideToast, duration);
}

function error(e) {
  if (e?.name === 'AbortError') return;
  toast(e?.name === 'OperationError' ? 'รหัสไม่ถูกต้องหรือไฟล์เสียหาย' : e?.message || 'ดำเนินการไม่สำเร็จ', 5000);
}

async function copy(value) {
  const token = epoch;
  try {
    await navigator.clipboard.writeText(value);
  } catch {
    return toast('คัดลอกไม่ได้ โปรดตรวจสิทธิ์คลิปบอร์ด');
  }
  if (!session || token !== epoch) {
    navigator.clipboard.writeText('').catch(() => {});
    return;
  }
  const seconds = session.data.settings.clipboard;
  clearTimeout(clipTimer);
  clearInterval(clipDisplay);
  const until = Date.now() + seconds * 1000;
  const msg = () => `คัดลอกแล้ว · ล้างคลิปบอร์ดใน ${Math.max(0, Math.ceil((until - Date.now()) / 1000))} วิ`;
  toast(msg(), seconds * 1000);
  clipDisplay = setInterval(() => {
    if (!session || token !== epoch) return clearInterval(clipDisplay);
    const span = $('toast').querySelector('span');
    if (span) span.textContent = msg();
  }, 500);
  clipTimer = setTimeout(async () => {
    clearInterval(clipDisplay);
    try {
      await navigator.clipboard.writeText('');
      if (session && token === epoch) toast('ล้างคลิปบอร์ดอัตโนมัติแล้ว');
    } catch {
      if (session && token === epoch) toast('Safari ปิดการล้างอัตโนมัติ โปรดคัดลอกข้อความอื่นทับ', 6000);
    }
  }, seconds * 1000);
}

function theme(mode) {
  document.documentElement.dataset.theme = mode;
  document.querySelectorAll('[data-action="theme"]').forEach((b) => (b.innerHTML = icon(mode === 'light' ? 'moon' : 'sun')));
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = mode === 'light' ? '#e7f0fa' : '#0A0B0F';
}

function updateMotionLabels() {
  const mode = getMotion();
  const lockBtn = $('lockMotionBtn');
  if (lockBtn) lockBtn.innerHTML = icon('spark') + esc(motionLabels[mode]);
  const sideBtn = $('sideMotionBtn');
  if (sideBtn) sideBtn.title = 'ระดับ 3D: ' + motionLabels[mode];
}

function updateLock() {
  $('letters').hidden = pinMode;
  $('dots').hidden = $('keys').hidden = !pinMode;
  $('switchMode').textContent = pinMode ? 'ใช้รหัสผ่านตัวอักษร' : 'สลับกลับไปใช้ PIN 6 หลัก';
  $('prompt').textContent = pinMode ? 'กรอก PIN 6 หลักเพื่อเข้าใช้งาน' : 'กรอกรหัสผ่านหลักเพื่อปลดล็อก';
  $('hint').hidden = !ready || (!!record && !record.initial);
  $('quick').hidden = !record?.quick || !window.PublicKeyCredential || location.protocol !== 'https:';
  $('dots').innerHTML = Array.from({ length: 6 }, (_, i) => `<i class="${i < pin.length ? 'lit' : ''}"></i>`).join('');
  feedback(pin.length);
  updateMotionLabels();
}

async function dismiss(instant = false) {
  dialogVersion++;
  draft = null;
  draftIsNew = false;
  generated = '';
  if (instant) {
    for (const d of [confirmDialog, viewer, sheet]) {
      cancelDialogClose(d);
      d.classList.remove('closing');
      if (d.open) d.close();
      d.replaceChildren();
    }
    return;
  }
  await Promise.all([
    closeDialogAnimated(confirmDialog, true),
    closeDialogAnimated(viewer, true),
    closeDialogAnimated(sheet, true),
  ]);
}

async function closeViewer() {
  generated = '';
  await closeDialogAnimated(viewer, true);
}

// Continuous Animated Lock Screen Transition
async function lock(instant = false) {
  shield(false);
  clearTimeout(usedTimer);
  clearInterval(clipDisplay);
  const wasUnlocked = !!session && !instant && document.documentElement.dataset.motion !== 'off';
  const myEpoch = ++epoch;
  session = null;
  pin = '';
  $('password').value = '';
  $('search').value = '';
  profile = selected = '';
  filters = {};
  category = 'all';
  values = [];

  if (wasUnlocked) {
    await dismiss(false);
    if (epoch !== myEpoch) return;
    $('vault').classList.add('scene-leave');
    await sleep(280);
    $('vault').classList.remove('scene-leave');
    if (epoch !== myEpoch) return;
  } else {
    await dismiss(true);
  }

  $('vault').hidden = true;
  $('vault').className = '';
  for (const id of ['detail', 'list', 'side', 'chips', 'quickChips', 'heading', 'kitInfo']) $(id).replaceChildren();

  pinMode = record?.pin ?? true;
  $('locked').classList.remove('scene-leave');
  $('locked').hidden = false;
  if (wasUnlocked) {
    $('locked').classList.add('scene-enter');
    setTimeout(() => $('locked').classList.remove('scene-enter'), 460);
  }
  updateLock();
}

function pendingFailures() {
  try {
    const pending = JSON.parse(pref('pending') || '[]');
    return Array.isArray(pending) ? pending.slice(-100) : [];
  } catch {
    return [];
  }
}

function logEvent(vault, event, at = Date.now()) {
  vault.log.unshift({ at, event });
  vault.log.length = Math.min(500, vault.log.length);
}

function guard(s) {
  if (!s || session !== s) throw new DOMException('Locked', 'AbortError');
}

function save(event, mutate, options = {}, key = null) {
  const s = session;
  const run = async () => {
    guard(s);
    const activeKey = key || s.key;
    const data = structuredClone(s.data);
    mutate(data);
    if (event) logEvent(data, event);
    record = await db.commit(record, activeKey, data, options);
    guard(s);
    s.data = data;
    s.key = activeKey;
  };
  const task = saveQueue.then(run, run);
  saveQueue = task.catch(() => {});
  return task;
}

function cooldown() {
  const remaining = Math.max(0, Math.ceil((Number(pref('until')) - Date.now()) / 1000));
  if (remaining) $('warning').textContent = `ลองใหม่อีกครั้งใน ${remaining} วินาที`;
  else if ($('warning').textContent.startsWith('ลองใหม่')) $('warning').textContent = '';
  return remaining;
}

async function unlock(quick = false) {
  if (working || !ready || session || cooldown()) return;
  working = true;
  const token = epoch;
  const password = pinMode ? pin : $('password').value;
  pin = '';
  $('password').value = '';
  try {
    record = await db.read();
    let key, data;
    if (quick) {
      nativePromptOpen = true;
      try {
        key = await security.quickKey(record.quick);
      } catch {
        updateLock();
        return toast('ใช้ Passkey ไม่ได้ กรุณากรอกรหัสหลัก');
      } finally {
        setTimeout(() => (nativePromptOpen = false), 350);
      }
    } else {
      key = await security.masterKey(password);
    }

    if (!record && password === '789837') {
      data = seed();
    } else {
      try {
        data = await security.decrypt(key, record?.box);
      } catch {
        if (quick) return toast('กรุณาปลดล็อกด้วยรหัสหลัก');
        const failures = Number(pref('failed')) + 1;
        remember('failed', failures);
        if (record?.auditPublic) {
          const sealed = await security.sealFailure(record.auditPublic).catch(() => null);
          if (sealed) remember('pending', JSON.stringify([...pendingFailures(), sealed].slice(-100)));
        }
        if (failures % 5 === 0)
          remember('until', Date.now() + Math.min(1800000, 30000 * 2 ** (failures / 5 - 1)));
        updateLock();
        feedback(0, 'error');
        if (!cooldown()) $('warning').textContent = 'รหัสผ่านไม่ถูกต้อง';
        return;
      }
    }

    if (epoch !== token) return;
    // Ensure migrated profiles have normalized emails[] (up to 5) & username
    for (const p of data.profiles || []) {
      p.emails = profileEmails(p);
      p.email = p.emails[0] || '';
      if (typeof p.username !== 'string') p.username = '';
    }

    const failures = Number(pref('failed'));
    let auditPublic = record?.auditPublic;
    if (!auditPublic || !data.auditPrivate) {
      const keys = await security.auditKeys();
      auditPublic = keys.publicKey;
      data.auditPrivate = keys.privateKey;
    }
    const times = failures ? await security.readFailures(data.auditPrivate, pendingFailures()) : [];
    if (failures > times.length) logEvent(data, `กรอกรหัสผิด ${failures - times.length} ครั้งก่อนปลดล็อก`);
    for (const at of times) logEvent(data, 'กรอกรหัสผิด', at);
    if (epoch !== token) return;
    logEvent(data, 'ปลดล็อกคลังสำเร็จ');

    record = await db.commit(
      record,
      key,
      data,
      record ? { auditPublic } : { initial: true, pin: true, auditPublic },
    );
    remember('failed', 0);
    remember('until', 0);
    remember('pending', '[]');
    if (epoch !== token) return;

    $('warning').textContent = '';
    const motionMode = data.settings?.motion || pref('motion') || 'full';
    remember('motion', motionMode);
    setMotion(motionMode);
    feedback(6, 'open');

    if (document.documentElement.dataset.motion !== 'off') {
      $('locked').classList.add('scene-leave');
      await sleep(360);
    }
    if (epoch !== token) return;

    session = { key, data };
    lastActive = Date.now();
    $('locked').hidden = true;
    $('locked').classList.remove('scene-leave');
    $('vault').hidden = false;
    $('vault').classList.add('scene-enter');
    setTimeout(() => $('vault').classList.remove('scene-enter'), 480);
    shield(document.hidden);
    render(true, true);

    const action = new URL(location.href).searchParams.get('action');
    if (action) history.replaceState(null, '', './');
    if (action === 'new') edit();
    if (action === 'gen') generator(false);
    if (action === 'search') $('search').focus();
  } catch (e) {
    error(e);
    updateLock();
  } finally {
    working = false;
  }
}

function digit(value) {
  if (working || !ready || cooldown() || !pinMode || session) return;
  $('warning').textContent = '';
  pin = value === 'clear' ? '' : value === 'erase' ? pin.slice(0, -1) : (pin + value).slice(0, 6);
  updateLock();
  if (pin.length === 6) unlock();
}

const current = () => session?.data.items.find((i) => i.id === selected);
const owner = (i) =>
  session.data.profiles.find((p) => p.id === i.profile) ||
  session.data.profiles[0] || { name: 'ส่วนตัว', email: '', username: '', color: '#80caef' };
const parseTags = (i) =>
  (i.tags || '')
    .split(/[,，]/)
    .map((t) => t.trim())
    .filter(Boolean);
const expiring = (i) => !!(i.expiry && Date.parse(i.expiry) <= Date.now() + 90 * 86400000);
const validOTP = (i) => {
  if (!i?.otp) return false;
  try {
    security.parseOTP(i.otp);
    return true;
  } catch {
    return false;
  }
};

const riskNames = {
  weak: 'รหัสผ่านอ่อนแอ',
  reuse: 'ใช้รหัสผ่านซ้ำ',
  old: 'เก่ากว่า 180 วัน',
  missing: 'ยังไม่มี 2FA',
  soon: 'ใกล้หรือเลยวันหมดอายุ',
  otp: 'เปิด 2FA แล้ว',
};

function risks() {
  const counts = new Map();
  for (const i of session.data.items)
    if (!i.deleted && i.pass) counts.set(i.pass, (counts.get(i.pass) || 0) + 1);
  return {
    weak: (i) => !!(i.pass && security.strength(i.pass).weak),
    reuse: (i) => !!(i.pass && counts.get(i.pass) > 1),
    old: (i) => !!(i.pass && Date.now() - i.changed > 180 * 86400000),
    missing: (i) => i.type === 0 && !validOTP(i),
    soon: expiring,
    otp: validOTP,
  };
}

function fuzzy(i, q) {
  if (!q) return true;
  const hay = [i.title, i.user, i.email, i.url, i.tags, i.note, i.ssid, i.thai, i.english, i.bank]
    .join(' ')
    .toLowerCase();
  if (hay.includes(q.toLowerCase())) return true;
  let pos = 0;
  for (const c of q.toLowerCase().replace(/\s/g, '')) {
    const idx = hay.indexOf(c, pos);
    if (idx < 0) return false;
    pos = idx + 1;
  }
  return true;
}

const scoped = () => session.data.items.filter((i) => !profile || i.profile === profile);

function matches() {
  const tests = risks();
  return scoped()
    .filter(
      (i) =>
        !!i.deleted === (category === 'trash') &&
        (category !== 'favorite' || i.favorite) &&
        (typeof category !== 'number' || category === i.type) &&
        (!filters.favorite || i.favorite) &&
        (!filters.risk || tests[filters.risk]?.(i)) &&
        (!filters.otp || validOTP(i)) &&
        (!filters.soon || expiring(i)) &&
        (!filters.tag || parseTags(i).includes(filters.tag)) &&
        fuzzy(i, $('search').value.trim()),
    )
    .sort((a, b) => (sort === 'title' ? a.title.localeCompare(b.title, 'th') : (b[sort] || 0) - (a[sort] || 0)));
}

const color = (v) => (/^#[a-f0-9]{6}$/i.test(v) ? v : '#80caef');
const logo = (i) => `<span class="logo t${i.type}">${icon(symbols[i.type])}</span>`;

function sidebar() {
  const items = scoped();
  const active = items.filter((i) => !i.deleted);
  const nav = (key, name, img, n) =>
    btn('category', icon(img) + esc(name) + `<small>${n}</small>`, key, category === key ? 'active' : '');
  const p = session.data.profiles.find((x) => x.id === profile);
  const themeIcon = document.documentElement.dataset.theme === 'light' ? 'moon' : 'sun';

  $('side').innerHTML = `
    <div class="row">
      <div class="brand"><img src="./icon.svg" alt="" /><strong class="chrome-text">iVualt</strong></div>
      <div class="side-tools">
        <button type="button" id="sideMotionBtn" class="glass-icon-btn icon-only" data-action="cycleMotion" aria-label="สลับระดับ 3D Motion" title="ระดับ 3D: ${esc(motionLabels[getMotion()])}">${icon('spark')}</button>
        ${ib('theme', themeIcon, 'สลับธีม', '', 'glass-icon-btn icon-only')}
      </div>
    </div>
    ${btn('profiles', `<span class="avatar" style="color:${color(p?.color)}">${esc(avatarChar(p))}</span><span class="profile-meta"><b>${esc(p?.name || 'ทุกโปรไฟล์')}</b><small>${esc(p ? profileEmailSummary(p) : `${active.length} รายการ`)}</small></span><small style="margin-left:auto">⌄</small>`, '', 'profile-btn')}
    <nav class="side-nav">
      <div class="nav-pill-bg"></div>
      ${nav('all', 'ทุกรายการ', 'all', active.length)}
      ${nav('favorite', 'รายการโปรด', 'star', active.filter((i) => i.favorite).length)}
      <h4>หมวดหมู่ข้อมูล</h4>
      ${types.map((t, k) => nav(k, t, symbols[k], active.filter((i) => i.type === k).length)).join('')}
      <hr />
      ${nav('trash', 'ถังขยะ', 'trash', items.length - active.length)}
      ${btn('standaloneGen', icon('wand') + 'สุ่มรหัสผ่าน')}
      ${btn('health', icon('shield') + 'ศูนย์ความปลอดภัย')}
      ${btn('audit', icon('log') + 'ประวัติกิจกรรม')}
    </nav>
    <div class="side-footer">
      ${btn('settings', icon('settings') + 'ตั้งค่าคลัง', '', 'settings-btn')}
      ${ib('lock', 'lock', 'ล็อกคลังทันที', '', 'primary icon-only')}
    </div>
  `;
  requestAnimationFrame(syncNavPill);
}

function render(animateDetail = false, staggerList = false) {
  if (!session) return;
  sidebar();
  $('initialBanner').hidden = !record?.initial;
  const q = $('search').value;
  $('clearSearch').hidden = !q;

  $('heading').textContent =
    types[category] || { all: 'ทุกรายการ', favorite: 'รายการโปรด', trash: 'ถังขยะ' }[category];

  $('quickChips').innerHTML =
    category === 'trash'
      ? ''
      : btn('toggleChip', 'มี 2FA', 'otp', 'chip-btn' + (filters.otp ? ' on' : '')) +
        btn('toggleChip', 'ใกล้หมดอายุ', 'soon', 'chip-btn' + (filters.soon ? ' on' : '')) +
        btn('toggleChip', '★ โปรด', 'favorite', 'chip-btn' + (filters.favorite ? ' on' : ''));

  const hasFilter = Object.values(filters).some(Boolean);
  $('chips').innerHTML =
    (filters.risk ? btn('reset', `${riskNames[filters.risk]} ×`, '', 'chip-btn on') : '') +
    (filters.tag ? btn('reset', `#${esc(filters.tag)} ×`, '', 'chip-btn on') : '') +
    (hasFilter ? btn('reset', 'ล้างตัวกรอง', '', 'chip-btn') : '') +
    (category === 'trash' ? btn('empty', 'ล้างถังขยะทั้งหมด', '', 'chip-btn danger') : '');

  const items = matches();
  if (!items.some((i) => i.id === selected)) selected = items[0]?.id || '';
  $('list').innerHTML =
    items
      .map((i, idx) => {
        const cls = (i.id === selected ? 'active ' : '') + (staggerList ? 'list-stagger' : '');
        return `<button type="button" class="${cls}" style="--idx:${Math.min(idx, 10)}" data-action="item" data-value="${esc(i.id)}">${logo(i)}<span><b>${esc(i.title)}</b><small>${esc(i.user || i.thai || i.bank || i.ssid || i.email || owner(i).name)}</small></span>${i.favorite ? '<em>★</em>' : ''}${expiring(i) ? '<em class="danger">!</em>' : ''}</button>`;
      })
      .join('') || '<p class="empty">ไม่พบรายการในหมวดหมู่นี้</p>';

  detail(animateDetail);
}

function navigate(to = 'all') {
  category = to;
  filters = {};
  selected = '';
  $('search').value = '';
  $('vault').classList.remove('drawer', 'reading');
  render(true, true);
}

function field(label, value, type = 'text') {
  if (!value) return '';
  const n = values.push(value) - 1;
  let show = esc(value);
  if (type === 'url') {
    try {
      const url = new URL(value);
      if (['https:', 'http:'].includes(url.protocol))
        show = `<a href="${esc(url.href)}" target="_blank" rel="noopener noreferrer">${show} ↗</a>`;
    } catch {}
  }
  const secret = type === 'secret';
  if (secret) show = btn('reveal', '••••••••••••', n, 'hiddenValue mono', 'แตะเพื่อเปิดหรือซ่อน');
  return `<div class="field"><div><small>${esc(label)}</small><div class="value ${type === 'area' ? 'mono' : ''}">${show}</div></div>
    ${secret ? ib('large', 'expand', 'ขยายตัวใหญ่', n, 'glass-icon-btn') : ''}
    ${ib('copy', 'copy', 'คัดลอก ' + label, n, 'glass-icon-btn')}</div>`;
}

function meter(pass) {
  const s = security.strength(pass);
  return `<div class="meter ${s.weak ? 'weak' : ''}"><div class="meter-bar"><div class="meter-fill" style="width:${s.score}%"></div></div><span>${s.label} · ≈ ${s.bits} bits</span></div>`;
}

function bankCard(i) {
  const num = (i.number || '').replace(/\D/g, '');
  const brand = /^4/.test(num)
    ? 'VISA'
    : /^(5[1-5]|2(?:2[2-9]|[3-6]\d|7[01]|720))/.test(num)
      ? 'Mastercard'
      : /^35/.test(num)
        ? 'JCB'
        : /^3[47]/.test(num)
          ? 'AMEX'
          : 'CARD';
  const cvvIdx = i.cvv ? values.push(i.cvv) - 1 : -1;
  const atmIdx = i.atm ? values.push(i.atm) - 1 : -1;
  const expText = i.expiry ? `${i.expiry.slice(5, 7)}/${i.expiry.slice(2, 4)}` : 'MM/YY';

  return `
    <div class="bank-wrap tilt">
      <div class="bank-card" data-flip-card="1" role="button" tabindex="0" aria-label="แตะเพื่อพลิกบัตร 3 มิติ">
        <div class="plastic front">
          <div class="row"><b>${esc(i.title)}</b><span class="chip"></span></div>
          <div class="mono" style="font-size:clamp(16px,2vw,22px);letter-spacing:0.1em">${esc(num.replace(/(.{4})(?=.)/g, '$1 ') || '•••• •••• •••• ••••')}</div>
          <div class="row">
            <div><small>ผู้ถือบัตร</small><div>${esc(i.holder || '—')}</div></div>
            <div><small>หมดอายุ</small><div>${esc(expText)}</div></div>
            <b style="font-size:18px;letter-spacing:0.06em">${brand}</b>
          </div>
          <div class="flip-hint">แตะที่บัตรเพื่อพลิกดูด้านหลัง (3D Flip)</div>
        </div>
        <div class="plastic rear">
          <div class="mag-stripe"></div>
          <div class="rear-secrets">
            <div class="rear-pill">
              <div><small>CVV</small><b class="mono">${esc(i.cvv || '—')}</b></div>
              ${cvvIdx >= 0 ? ib('copy', 'copy', 'คัดลอก CVV', cvvIdx) : ''}
            </div>
            <div class="rear-pill">
              <div><small>ATM PIN</small><b class="mono">${esc(i.atm || '—')}</b></div>
              ${atmIdx >= 0 ? ib('copy', 'copy', 'คัดลอก ATM PIN', atmIdx) : ''}
            </div>
          </div>
          <div class="flip-hint">แตะพื้นที่ว่างบนบัตรเพื่อพลิกกลับ</div>
        </div>
      </div>
    </div>`;
}

function extra(i) {
  if (i.type === 2) return bankCard(i);
  if (i.type === 1)
    return `<div class="holo tilt"><small>บัตรประจำตัว · PERSONAL IDENTITY</small><h2>${esc(i.thai || i.title)}</h2><div>${esc(i.english || '')}</div><p class="mono" style="font-size:19px;margin-top:6px">${esc(i.national || '—')}</p></div>`;
  if (i.type === 4)
    return `<div class="qr-card tilt"><canvas id="qr"></canvas><small id="qrText">สแกน QR เพื่อเชื่อมต่อ Wi-Fi ทันที (สร้างแบบออฟไลน์)</small>${btn('saveQR', icon('download') + 'บันทึกภาพ QR (PNG)', '', 'glass-btn')}</div>`;
  return '';
}

function otpCard() {
  return `<div class="field otp tilt"><div><small>รหัสยืนยันตัวตนสด · 2FA / TOTP</small><b id="code" class="mono">—</b></div><span id="ring">30</span>${ib('copyOTP', 'copy', 'คัดลอก 2FA', '', 'glass-icon-btn')}</div>`;
}

async function tick() {
  const el = $('code'),
    ring = $('ring'),
    i = current();
  if (!el || !ring || !i?.otp) return;
  try {
    const { code, left, period } = await security.totp(i.otp);
    if (el !== $('code')) return;
    el.textContent = code.length === 6 ? `${code.slice(0, 3)} ${code.slice(3)}` : code;
    el.dataset.raw = code;
    ring.style.setProperty('--percent', `${(left / period) * 360}deg`);
    ring.textContent = left;
  } catch {
    el.textContent = 'ตรวจสอบคีย์ 2FA';
    el.dataset.raw = '';
  }
}

function detail(animateEnter = false) {
  const i = current();
  values = [];
  const back = ib('back', 'back', 'กลับ', '', 'compact glass-icon-btn');
  if (!i) {
    $('detail').innerHTML = `<div class="toolbar">${back}<small>รายละเอียด</small></div><p class="empty">เลือกรายการทางซ้ายเพื่อดูรายละเอียด หรือแตะ <b>＋ เพิ่มรายการใหม่</b></p>`;
    return;
  }

  const actions = i.deleted
    ? btn('restore', 'กู้คืนรายการ', '', 'glass-btn') + btn('destroy', 'ลบถาวร', '', 'glass-btn danger')
    : ib('favorite', 'star', 'รายการโปรด', '', 'glass-icon-btn' + (i.favorite ? ' gold' : '')) +
      ib('edit', 'edit', 'แก้ไข', '', 'glass-icon-btn') +
      ib('trash', 'trash', 'ย้ายไปถังขยะ', '', 'glass-icon-btn');

  const history = i.history.length
    ? `<details><summary>ประวัติรหัสผ่านเดิม (${i.history.length} รายการ)</summary>${i.history
        .map((h, n) => field(formatDate(h.at), h.value, 'secret') + (!i.deleted ? btn('recover', 'กู้คืนรหัสนี้', n, 'glass-btn') : ''))
        .join('')}</details>`
    : '';

  const tagPills = parseTags(i).map((t) => `<span class="tag-pill">#${esc(t)}</span>`).join('');

  $('detail').innerHTML = `
    <div class="toolbar">
      ${back}
      <small>${esc(owner(i).name)} · ${types[i.type]}</small>
      ${actions}
      ${ib('lock', 'lock', 'ล็อกคลัง', '', 'compact primary icon-only')}
    </div>
    <div class="content ${animateEnter ? 'detail-enter' : ''}">
      <div class="hero tilt">
        ${logo(i)}
        <div>
          <h2>${esc(i.title)}</h2>
          ${tagPills ? `<div class="tag-row">${tagPills}</div>` : `<small>${types[i.type]}</small>`}
        </div>
      </div>
      ${expiring(i) ? '<p class="gold" style="margin-bottom:10px">⚠ วันหมดอายุอยู่ในช่วง 90 วันข้างหน้าหรือเลยกำหนดแล้ว</p>' : ''}
      ${extra(i)}
      <div class="frost">
        ${fields[i.type]
          .map(([k, l, t]) => {
            if (k === 'otp' && i.otp) return otpCard() + field('คีย์ลับ 2FA', i.otp, 'secret');
            if (k === 'codes' && i.codes)
              return (
                field('รหัสกู้คืนทั้งหมด', i.codes, 'secret') +
                i.codes
                  .split(/\r?\n/)
                  .filter((line) => line.trim())
                  .map((v, j) => field('รหัสบรรทัดที่ ' + (j + 1), v, 'secret'))
                  .join('')
              );
            return field(l, i[k], t) + (k === 'pass' && i.pass ? meter(i.pass) : '');
          })
          .join('')}
        ${i.fields.map((f) => field(f.name, f.value, f.kind)).join('')}
        ${field('หมายเหตุ', i.note)}
      </div>
      ${i.images.length ? `<div class="gallery">${i.images.map((src, j) => btn('image', photo(src), j)).join('')}</div>` : ''}
      ${history}
      <small style="margin-top:8px">แก้ไขล่าสุด · ${formatDate(i.updated)}</small>
    </div>`;

  if (i.type === 4) {
    try {
      security.wifiQR($('qr'), i.ssid || '', i.pass || '', i.protocol);
    } catch (e) {
      $('qrText').textContent = e.message;
      $('qr').hidden = true;
    }
  }
  tick();
}

const photo = (src) =>
  /^data:image\/jpeg;base64,[\w+/=]+$/.test(src) ? `<img alt="เอกสารแนบ" src="${src}">` : 'รูปไม่ถูกต้อง';

function openSheet(title, html, submit, ok = 'บันทึก', el = sheet) {
  dialogVersion++;
  cancelDialogClose(el);
  const wasOpen = el.open;
  el.classList.remove('closing');
  el.innerHTML = `<form autocomplete="off" class="${wasOpen ? 'sheet-morph' : ''}"><div class="row"><h2>${esc(title)}</h2>${ib('close', 'close', 'ปิด', '', 'glass-icon-btn')}</div>${html}${submit ? `<button type="submit" class="primary submit">${ok}</button>` : ''}</form>`;
  const form = el.querySelector('form');
  form.onsubmit = async (e) => {
    e.preventDefault();
    if (!submit || form.ariaBusy === 'true') return;
    form.ariaBusy = 'true';
    try {
      await submit();
    } catch (err) {
      error(err);
    } finally {
      form.ariaBusy = 'false';
    }
  };
  if (!wasOpen) el.showModal();
  el.scrollTop = 0;
}

function filterSheet() {
  const available = [...new Set(scoped().flatMap(parseTags))];
  openSheet(
    'ตัวกรองและการเรียงลำดับ',
    select('order', 'เรียงลำดับตาม', [['used', 'ใช้งานล่าสุด'], ['updated', 'แก้ไขล่าสุด'], ['title', 'ชื่อ ก–ฮ / A–Z']], sort) +
      select('tag', 'กรองตามแท็ก', [['', 'ทั้งหมด'], ...available.map((t) => [t, '#' + t])], filters.tag) +
      select('risk', 'สถานะความปลอดภัย', [['', 'ทั้งหมด'], ...Object.entries(riskNames)], filters.risk) +
      check('fav', 'เฉพาะรายการโปรด', filters.favorite) +
      check('soon', 'เฉพาะที่ใกล้หมดอายุ', filters.soon) +
      check('withOTP', 'เฉพาะที่มี 2FA', filters.otp),
    async () => {
      sort = $('order').value;
      filters = {
        tag: $('tag').value,
        risk: $('risk').value,
        favorite: $('fav').checked,
        soon: $('soon').checked,
        otp: $('withOTP').checked,
      };
      await dismiss();
      render(true, true);
    },
    'ใช้ตัวกรอง',
  );
}

function health() {
  const all = scoped().filter((i) => !i.deleted);
  const tests = risks();
  const issues = all.filter((i) => ['weak', 'reuse', 'old', 'missing', 'soon'].some((k) => tests[k](i)));
  const score = all.length ? Math.round(100 * (1 - issues.length / all.length)) : 100;
  openSheet(
    'ศูนย์ความปลอดภัย (Security Health)',
    `<div class="holo health-hero tilt">
       <div class="health-ring" style="--score-deg:${(score / 100) * 360}deg">${score}</div>
       <div>
         <small>คะแนนความปลอดภัยรวม · ${all.length} รายการ</small>
         <h2>${score >= 85 ? 'ความปลอดภัยดีเยี่ยม' : score >= 60 ? 'ควรปรับปรุงบางรายการ' : 'ควรตรวจสอบด่วน'}</h2>
         <small>พบ ${issues.length} รายการที่ควรตรวจสอบ · แตะการ์ดด้านล่างเพื่อกรองดู</small>
       </div>
     </div>
     <div class="kpis">
       ${Object.entries(tests).map(([k, test]) => btn('risk', `<b>${all.filter(test).length}</b><span>${riskNames[k]}</span>`, k, 'tilt')).join('')}
     </div>`,
  );
}

function profiles() {
  openSheet(
    'จัดการโปรไฟล์รายบุคคล',
    btn('profile', '<span class="avatar">◎</span><span class="profile-meta"><b>ทุกโปรไฟล์</b><small>แสดงรายการทั้งหมดในคลัง</small></span>', '', 'glass-btn profile-pick wide') +
      session.data.profiles
        .map(
          (p) =>
            `<div class="profile-row">${btn('profile', `<span class="avatar" style="color:${color(p.color)}">${esc(avatarChar(p))}</span><span class="profile-meta"><b>${esc(p.name)}</b><small>${esc(profileEmailSummary(p))}</small></span>`, p.id, 'glass-btn profile-pick')}${ib('profileEdit', 'edit', 'แก้ไข', p.id, 'glass-icon-btn')}${ib('profileRemove', 'trash', 'ลบ', p.id, 'glass-icon-btn')}</div>`,
        )
        .join('') +
      btn('profileEdit', '＋ สร้างโปรไฟล์ใหม่', '', 'primary wide'),
  );
}

function makeProfileEmailRow(value = '', index = 1) {
  const row = document.createElement('div');
  row.className = 'profile-email-row';
  row.innerHTML = `
    <span class="email-index">${index}</span>
    <input type="email" class="profile-email-input" value="${esc(value)}" maxlength="120" autocomplete="off" placeholder="${index === 1 ? 'อีเมลที่ 1 (หลัก) เช่น name@example.com' : `อีเมลที่ ${index} เช่น work@example.com`}" aria-label="อีเมลที่ ${index}">
    ${ib('removeProfileEmail', 'trash', 'ลบอีเมลนี้', '', 'glass-icon-btn')}
  `;
  return row;
}

function syncProfileEmailRows() {
  const list = $('profileEmailsList');
  if (!list) return;
  const rows = Array.from(list.children);
  rows.forEach((row, idx) => {
    const num = idx + 1;
    const badge = row.querySelector('.email-index');
    const inp = row.querySelector('input');
    if (badge) badge.textContent = String(num);
    if (inp) {
      inp.placeholder = num === 1 ? 'อีเมลที่ 1 (หลัก) เช่น name@example.com' : `อีเมลที่ ${num} เช่น work@example.com`;
      inp.setAttribute('aria-label', `อีเมลที่ ${num}`);
    }
  });
  const count = rows.length;
  const badgeEl = $('emailCountBadge');
  if (badgeEl) badgeEl.textContent = `${count} / ${MAX_PROFILE_EMAILS}`;
  const addBtn = $('addProfileEmailBtn');
  if (addBtn) {
    const full = count >= MAX_PROFILE_EMAILS;
    addBtn.disabled = full;
    addBtn.textContent = full
      ? `เพิ่มครบสูงสุด ${MAX_PROFILE_EMAILS} อีเมลแล้ว`
      : `＋ เพิ่มอีเมล (${count}/${MAX_PROFILE_EMAILS})`;
  }
}

// Profile Editor supporting up to 5 emails per profile + optional Username
function profileEdit(id) {
  const existingProfile = session.data.profiles.find((x) => x.id === id);
  const p = existingProfile || {
    id: uid(),
    name: '',
    email: '',
    emails: [],
    username: '',
    color: '#80caef',
  };
  const initialEmails = profileEmails(p);
  if (!initialEmails.length) initialEmails.push('');

  openSheet(
    id ? 'แก้ไขโปรไฟล์' : 'สร้างโปรไฟล์ใหม่',
    input('pName', 'ชื่อโปรไฟล์', p.name, 'text', 'required maxlength="60" placeholder="เช่น ส่วนตัว, ทำงาน, ครอบครัว"') +
      `<div class="email-section">
        <div class="email-section-head">
          <span>อีเมลประจำโปรไฟล์ (สูงสุด ${MAX_PROFILE_EMAILS} อีเมล)</span>
          <span class="email-count-pill" id="emailCountBadge">${initialEmails.length} / ${MAX_PROFILE_EMAILS}</span>
        </div>
        <div id="profileEmailsList" class="profile-emails-list"></div>
        <button type="button" id="addProfileEmailBtn" class="glass-btn wide" data-action="addProfileEmail">＋ เพิ่มอีเมล</button>
      </div>` +
      input('pUsername', 'ชื่อผู้ใช้ประจำโปรไฟล์ (Username · ไม่บังคับ)', p.username || '', 'text', 'maxlength="80" placeholder="เช่น username ที่ใช้บ่อย"') +
      input('pColor', 'สีประจำตัว', color(p.color), 'color') +
      '<small>ในหน้าเพิ่มรายการใหม่ คุณสามารถเลือกเติมหนึ่งใน 5 อีเมลของโปรไฟล์นี้ได้ทันทีในแตะเดียว</small>',
    async () => {
      const inputs = Array.from($('profileEmailsList').querySelectorAll('input.profile-email-input'));
      const seen = new Set();
      const cleanedEmails = [];
      for (const inp of inputs) {
        const val = inp.value.trim();
        if (!val) continue;
        const key = val.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          cleanedEmails.push(val);
        }
      }
      if (cleanedEmails.length > MAX_PROFILE_EMAILS) {
        throw Error(`เพิ่มอีเมลได้สูงสุด ${MAX_PROFILE_EMAILS} อีเมลต่อโปรไฟล์`);
      }
      const next = {
        ...p,
        name: $('pName').value.trim(),
        emails: cleanedEmails,
        email: cleanedEmails[0] || '',
        username: $('pUsername').value.trim(),
        color: $('pColor').value,
      };
      if (!next.name) throw Error('กรุณากรอกชื่อโปรไฟล์');
      await save(id ? 'แก้ไขโปรไฟล์' : 'สร้างโปรไฟล์ใหม่', (v) => {
        const existing = v.profiles.find((o) => o.id === p.id);
        if (existing) Object.assign(existing, next);
        else v.profiles.push(next);
      });
      await dismiss();
      profile = next.id;
      navigate();
      toast(`บันทึกโปรไฟล์แล้ว (${cleanedEmails.length} อีเมล)`);
    },
  );

  const listEl = $('profileEmailsList');
  initialEmails.forEach((em, idx) => listEl.append(makeProfileEmailRow(em, idx + 1)));
  syncProfileEmailRows();
}

function changePassword(item, value) {
  if (item.pass === value) return;
  if (item.pass) item.history.unshift({ value: item.pass, at: Date.now() });
  item.pass = value;
  item.changed = Date.now();
}

// Multi-Email Picker Box (1-5 emails of the selected profile + optional username + other profiles)
function buildCredSuggestions(targetInputId, ownerId, emailOnly = false, currentValue = '') {
  const activeProf = session.data.profiles.find((p) => p.id === ownerId) || session.data.profiles[0];
  const ownEmails = profileEmails(activeProf);
  const ownColor = color(activeProf?.color);
  const curNorm = String(currentValue || '').trim().toLowerCase();

  const ownPills = ownEmails.map((em, idx) => {
    const active = curNorm && em.toLowerCase() === curNorm;
    return `<button type="button" class="cred-pill primary-owner ${active ? 'active-pick' : ''}" data-action="fillCred" data-target="${esc(targetInputId)}" data-value="${esc(em)}"><span class="cred-num">${idx + 1}</span><span>${esc(em)}</span></button>`;
  });

  if (!emailOnly && activeProf?.username) {
    const u = activeProf.username;
    const active = curNorm && u.toLowerCase() === curNorm;
    ownPills.push(
      `<button type="button" class="cred-pill ${active ? 'active-pick' : ''}" data-action="fillCred" data-target="${esc(targetInputId)}" data-value="${esc(u)}"><span class="cred-dot" style="background:${ownColor}"></span><span>@${esc(u)}</span></button>`,
    );
  }

  // Gather emails from other profiles as secondary options
  const ownSet = new Set(ownEmails.map((e) => e.toLowerCase()));
  if (activeProf?.username) ownSet.add(activeProf.username.toLowerCase());
  const otherPills = [];
  for (const p of session.data.profiles) {
    if (p.id === activeProf?.id) continue;
    const c = color(p.color);
    for (const em of profileEmails(p)) {
      if (ownSet.has(em.toLowerCase())) continue;
      ownSet.add(em.toLowerCase());
      const active = curNorm && em.toLowerCase() === curNorm;
      otherPills.push(
        `<button type="button" class="cred-pill ${active ? 'active-pick' : ''}" data-action="fillCred" data-target="${esc(targetInputId)}" data-value="${esc(em)}"><span class="cred-dot" style="background:${c}"></span><span>${esc(em)}</span></button>`,
      );
    }
  }

  return `<div class="cred-picker-box" data-suggest-for="${esc(targetInputId)}">
    <div class="cred-picker-head">
      <span>เลือกเติมจากโปรไฟล์ <b>${esc(activeProf?.name || '')}</b></span>
      <span class="email-count-pill">${ownEmails.length} / ${MAX_PROFILE_EMAILS} อีเมล</span>
    </div>
    ${
      ownPills.length
        ? `<div class="cred-picker-pills">${ownPills.join('')}</div>`
        : `<small>ยังไม่ได้ตั้งอีเมลในโปรไฟล์นี้ (เพิ่มได้สูงสุด ${MAX_PROFILE_EMAILS} อีเมลในเมนูจัดการโปรไฟล์)</small>`
    }
    ${
      otherPills.length
        ? `<div class="cred-other-row"><span class="cred-suggest-label">โปรไฟล์อื่น:</span>${otherPills.join('')}</div>`
        : ''
    }
  </div>`;
}

function buildCredDatalist() {
  const vals = new Set();
  for (const p of session.data.profiles) {
    for (const em of profileEmails(p)) vals.add(em);
    if (p.username) vals.add(p.username);
  }
  return `<datalist id="profileCredList">${[...vals].map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>`;
}

function syncActiveCredPills(targetInputId) {
  const inp = $(targetInputId);
  const box = document.querySelector(`[data-suggest-for="${targetInputId}"]`);
  if (!inp || !box) return;
  const cur = inp.value.trim().toLowerCase();
  box.querySelectorAll('.cred-pill').forEach((pill) => {
    pill.classList.toggle('active-pick', !!cur && (pill.dataset.value || '').toLowerCase() === cur);
  });
}

function edit(item) {
  const isNew = !item;
  draftIsNew = isNew;
  const defaultProfileId = profile || session.data.profiles[0].id;
  draft = structuredClone(item || entry(typeof category === 'number' ? category : 0, defaultProfileId));

  // Auto-populate primary email (email #1) from the selected profile when creating a new item
  if (isNew) {
    const ownerProfile = session.data.profiles.find((p) => p.id === draft.profile);
    const ownerEmails = profileEmails(ownerProfile);
    if (ownerProfile) {
      if (!draft.user && (ownerEmails[0] || ownerProfile.username)) {
        draft.user = ownerEmails[0] || ownerProfile.username;
      }
      if (!draft.email && ownerEmails[0]) {
        draft.email = ownerEmails[0];
      }
    }
  }

  openSheet(
    isNew ? 'เพิ่มรายการใหม่' : 'แก้ไขรายการ',
    select('kind', 'ประเภทข้อมูล', types.map((t, k) => [k, t]), draft.type) +
      select(
        'owner',
        'โปรไฟล์เจ้าของ',
        session.data.profiles.map((p) => {
          const ems = profileEmails(p);
          const suffix = ems.length > 1 ? ` (${ems.length} อีเมล)` : ems[0] ? ` (${ems[0]})` : '';
          return [p.id, p.name + suffix];
        }),
        draft.profile,
      ) +
      input('title', 'ชื่อรายการ', draft.title, 'text', 'required') +
      buildCredDatalist() +
      '<div id="specific"></div>' +
      input('tags', 'แท็ก (คั่นด้วยจุลภาค ,)', draft.tags) +
      `<label>หมายเหตุ<textarea id="note">${esc(draft.note)}</textarea></label>` +
      check('favorite', 'ปักหมุดเป็นรายการโปรด', draft.favorite) +
      '<div id="custom"></div>' +
      btn('addField', '＋ เพิ่มฟิลด์กำหนดเอง', '', 'glass-btn wide') +
      '<label>แนบรูปภาพบัตร / เอกสาร (เข้ารหัสอัตโนมัติ)<input type="file" multiple accept="image/*" id="files"></label><div class="gallery" id="images"></div>',
    async () => {
      const nextItem = structuredClone(draft);
      nextItem.title = $('title').value.trim();
      if ($('files').disabled) throw Error('กำลังบีบอัดรูปภาพ กรุณารอสักครู่');
      if (!nextItem.title) throw Error('กรุณากรอกชื่อรายการ');
      nextItem.profile = $('owner').value;
      nextItem.tags = $('tags').value;
      nextItem.note = $('note').value;
      nextItem.favorite = $('favorite').checked;
      nextItem.updated = Date.now();
      for (const [name] of fields[nextItem.type]) {
        const value = $('f-' + name).value;
        if (name === 'otp' && value) security.parseOTP(value);
        if (name === 'pass') changePassword(nextItem, value);
        else nextItem[name] = value;
      }
      nextItem.fields = Array.from($('custom').children, (row) => {
        const [name, kind, value] = row.querySelectorAll('input,select');
        return { name: name.value.trim(), kind: kind.value, value: value.value };
      }).filter((f) => f.name);
      await save(isNew ? `เพิ่มรายการ: ${nextItem.title}` : `แก้ไขรายการ: ${nextItem.title}`, (v) => {
        if (isNew) v.items.unshift(nextItem);
        else {
          const idx = v.items.findIndex((i) => i.id === nextItem.id);
          if (idx >= 0) v.items[idx] = nextItem;
          else v.items.unshift(nextItem);
        }
      });
      await dismiss();
      selected = nextItem.id;
      if (profile) profile = nextItem.profile;
      category = 'all';
      filters = {};
      $('search').value = '';
      render(true, false);
      $('vault').classList.add('reading');
      toast(isNew ? 'เพิ่มรายการเรียบร้อยแล้ว' : 'บันทึกการแก้ไขแล้ว');
    },
  );

  $('kind').disabled = !isNew;
  $('kind').onchange = () => {
    for (const [name] of fields[draft.type]) {
      const el = $('f-' + name);
      if (el) draft[name] = el.value;
    }
    draft.type = Number($('kind').value);
    specific();
  };

  // Switching owner profile immediately updates the 1-5 email choices & draft defaults
  let prevOwnerId = draft.profile;
  $('owner').onchange = () => {
    const newOwnerId = $('owner').value;
    const prevProf = session.data.profiles.find((p) => p.id === prevOwnerId);
    const nextProf = session.data.profiles.find((p) => p.id === newOwnerId);
    const prevEmails = profileEmails(prevProf);
    const nextEmails = profileEmails(nextProf);
    draft.profile = newOwnerId;

    if (draftIsNew && nextProf) {
      const prevUserVals = [...prevEmails, prevProf?.username, ''].filter((x) => x !== undefined);
      const userEl = $('f-user');
      const curUser = (userEl ? userEl.value : draft.user || '').trim();
      if (prevUserVals.includes(curUser)) {
        const nextVal = nextEmails[0] || nextProf.username || '';
        draft.user = nextVal;
        if (userEl) userEl.value = nextVal;
      }

      const prevEmailVals = [...prevEmails, ''];
      const emailEl = $('f-email');
      const curEmail = (emailEl ? emailEl.value : draft.email || '').trim();
      if (prevEmailVals.includes(curEmail)) {
        const nextMail = nextEmails[0] || '';
        draft.email = nextMail;
        if (emailEl) emailEl.value = nextMail;
      }
    }
    prevOwnerId = newOwnerId;
    refreshCredSuggestions();
  };

  specific();
  draft.fields.forEach(custom);
  images();

  $('files').onclick = () => {
    nativePromptOpen = true;
    setTimeout(() => (nativePromptOpen = false), 1500);
  };
  $('files').onchange = async (e) => {
    nativePromptOpen = false;
    const d = draft,
      submit = sheet.querySelector('.submit'),
      picker = e.target;
    submit.disabled = picker.disabled = true;
    try {
      for (const file of Array.from(picker.files)) {
        const jpg = await db.compress(file);
        if (draft !== d) return;
        d.images.push(jpg);
        images();
      }
    } catch (err) {
      error(err);
    } finally {
      submit.disabled = picker.disabled = false;
      picker.value = '';
    }
  };
}

function refreshCredSuggestions() {
  const ownerId = $('owner')?.value || draft?.profile;
  for (const box of document.querySelectorAll('[data-suggest-for]')) {
    const targetId = box.dataset.suggestFor;
    const emailOnly = targetId === 'f-email';
    const curVal = $(targetId)?.value || '';
    box.outerHTML = buildCredSuggestions(targetId, ownerId, emailOnly, curVal);
  }
}

function specific() {
  const ownerId = $('owner')?.value || draft.profile;
  $('specific').innerHTML = fields[draft.type]
    .map(([key, label, type]) => {
      const id = 'f-' + key,
        v = draft[key] || '';
      if (type === 'area')
        return `<label>${label}<textarea id="${id}" class="mono">${esc(v)}</textarea></label>`;
      if (type === 'protocol')
        return select(id, label, [['WPA2', 'WPA2 / WPA'], ['WPA3', 'WPA3 (SAE)'], ['nopass', 'ไม่มีรหัสผ่าน']], v || 'WPA2');
      const extraAttrs = [
        key === 'ssid' ? 'required' : '',
        key === 'user' || key === 'email' ? 'list="profileCredList"' : '',
      ]
        .filter(Boolean)
        .join(' ');
      const html = input(id, label, v, type === 'secret' ? 'password' : type || 'text', extraAttrs);
      const credBar =
        key === 'user'
          ? buildCredSuggestions(id, ownerId, false, v)
          : key === 'email'
            ? buildCredSuggestions(id, ownerId, true, v)
            : '';
      const helpers =
        (type === 'secret' ? btn('showInput', 'แสดง / ซ่อน', id, 'glass-btn') : '') +
        (key === 'pass' ? btn('generator', icon('wand') + 'สุ่มรหัสผ่าน', '', 'glass-btn') : '');
      return (
        html +
        credBar +
        (helpers ? `<div class="row" style="justify-content:flex-start;margin-top:6px">${helpers}</div>` : '') +
        (key === 'pass' ? '<div id="strength" style="margin-top:8px"></div>' : '')
      );
    })
    .join('');

  if ($('f-pass')) {
    const el = $('f-pass');
    el.oninput = () => ($('strength').innerHTML = el.value ? meter(el.value) : '');
    el.oninput();
  }
  for (const cid of ['f-user', 'f-email']) {
    if ($(cid)) $(cid).oninput = () => syncActiveCredPills(cid);
  }
}

// Fixed 2-Row Custom Field Layout so iPadOS Date Picker NEVER overlaps Trash Icon!
function custom(f = {}) {
  const row = document.createElement('fieldset');
  row.className = 'custom-field';
  const kinds = [['text', 'ข้อความ'], ['secret', 'ข้อความลับ'], ['date', 'วันที่'], ['url', 'URL']];
  row.innerHTML = `
    <div class="cf-top">
      <input aria-label="ชื่อฟิลด์" placeholder="ชื่อฟิลด์" required value="${esc(f.name)}">
      <select aria-label="ชนิดฟิลด์">${options(kinds, f.kind)}</select>
    </div>
    <div class="cf-bottom">
      <input aria-label="ข้อมูล" placeholder="กรอกข้อมูล..." value="${esc(f.value)}">
      ${ib('removeField', 'trash', 'ลบฟิลด์', '', 'glass-icon-btn')}
    </div>`;
  const sel = row.querySelector('select');
  const valInput = row.querySelector('.cf-bottom input');
  sel.onchange = () => {
    valInput.type = sel.value === 'secret' ? 'password' : sel.value;
    valInput.placeholder = sel.value === 'url' ? 'https://...' : 'กรอกข้อมูล...';
  };
  sel.onchange();
  $('custom').append(row);
}

function images() {
  $('images').innerHTML = draft.images
    .map((src, j) => `<span class="img-thumb">${photo(src)}${ib('removeImage', 'trash', 'ลบรูปนี้', j, 'glass-icon-btn')}</span>`)
    .join('');
}

function generator(attachToForm = true) {
  openSheet(
    'เครื่องมือสุ่มรหัสผ่าน (Liquid Generator)',
    select('method', 'โหมดการสร้าง', [['random', 'รหัสผ่านแบบสุ่ม (อักขระ)'], ['phrase', 'Passphrase (คำอ่านง่าย)']], 'random') +
      '<div id="randomSettings">' +
      input('length', 'ความยาว: <b id="lenVal">20</b> ตัวอักษร', 20, 'range', 'min="8" max="64"') +
      '<div class="gen-checks">' +
      check('gUpper', 'A–Z ตัวพิมพ์ใหญ่', true) +
      check('gLower', 'a–z ตัวพิมพ์เล็ก', true) +
      check('gDigits', '0–9 ตัวเลข', true) +
      check('gSymbols', '!@#$ สัญลักษณ์', true) +
      '</div>' +
      check('clear', 'ตัดอักขระที่สับสน (O, 0, l, 1, I)', true) +
      '</div>' +
      '<div id="phraseSettings" hidden>' +
      input('wordCount', 'จำนวนคำ: <b id="wordVal">5</b> คำ', 5, 'range', 'min="4" max="10"') +
      input('sep', 'ตัวคั่นคำ', '-', 'text', 'maxlength="3"') +
      '</div>' +
      '<div id="generated" class="gen-output mono"></div>' +
      '<small id="bits" style="text-align:center;margin-bottom:12px"></small>' +
      `<div class="row">${btn('generate', icon('wand') + 'สุ่มใหม่', '', 'glass-btn wide')}${btn('copyGenerated', icon('copy') + 'คัดลอก', '', 'glass-btn wide')}</div>`,
    attachToForm
      ? async () => {
          if ($('f-pass')) {
            $('f-pass').value = generated;
            $('f-pass').oninput();
          }
          await closeViewer();
          toast('นำรหัสผ่านไปใส่ในช่องแล้ว');
        }
      : null,
    'ใช้รหัสนี้ในรายการ',
    viewer,
  );
  for (const id of ['method', 'length', 'gUpper', 'gLower', 'gDigits', 'gSymbols', 'clear', 'wordCount', 'sep']) {
    if ($(id)) $(id).oninput = runGenerate;
  }
  runGenerate();
}

function runGenerate() {
  const phrase = $('method').value === 'phrase';
  $('randomSettings').hidden = phrase;
  $('phraseSettings').hidden = !phrase;
  if ($('lenVal')) $('lenVal').textContent = $('length').value;
  if ($('wordVal')) $('wordVal').textContent = $('wordCount').value;

  const result = security.generate({
    phrase,
    length: +$('length').value,
    words: +$('wordCount').value,
    separator: $('sep').value || '-',
    upper: $('gUpper').checked,
    lower: $('gLower').checked,
    digits: $('gDigits').checked,
    symbols: $('gSymbols').checked,
    clear: $('clear').checked,
  });
  generated = result.value;
  $('generated').textContent = generated;
  $('bits').textContent = `${generated.length} อักขระ · ความปลอดภัย Entropy ${result.bits.toFixed(1)} bits`;
}

function large(value) {
  openSheet(
    'โหมดขยายตัวใหญ่ (Large-Type)',
    '<small style="margin-bottom:10px">ตัวอักษร = ขาว/ดำ · <span class="blue">ตัวเลข = ฟ้า</span> · <span class="gold">สัญลักษณ์ = ทอง</span></small>' +
      '<div class="large mono">' +
      Array.from(
        value,
        (c, j) => `<span class="${/\d/.test(c) ? 'blue' : /[a-z]/i.test(c) ? '' : 'gold'}">${esc(c)}<small>${j + 1}</small></span>`,
      ).join('') +
      '</div>',
    null,
    '',
    viewer,
  );
}

function settings() {
  const s = session.data.settings;
  openSheet(
    'ตั้งค่าคลังและระบบ',
    btn('master', 'เปลี่ยน PIN / รหัสผ่านหลัก', '', 'glass-btn wide') +
      btn('bio', record.quick ? 'ปิดการปลดล็อกด่วน (Passkey)' : 'ตั้งค่าปลดล็อกด่วนด้วย Face ID / Touch ID (Passkey)', '', 'glass-btn wide') +
      select('minutes', 'ล็อกคลังอัตโนมัติเมื่อไม่ได้ใช้งาน', [1, 5, 15, 30, 0].map((n) => [n, n ? n + ' นาที' : 'ปิด']), s.minutes) +
      check('privacy', 'เบลอหน้าจออัตโนมัติเมื่อสลับแอป (Privacy Blur)', s.privacy) +
      select('clipboard', 'ล้างคลิปบอร์ดอัตโนมัติหลังคัดลอก', [15, 30, 60].map((n) => [n, n + ' วินาที']), s.clipboard) +
      btn('clearClip', 'ล้างคลิปบอร์ดทันที', '', 'glass-btn wide') +
      select('motion', 'ระดับ 3D Interactive Motion', [['full', '3D เต็มรูปแบบ (Liquid Glass + Fluid Touch + 3D Tilt)'], ['soft', 'นุ่มนวล (ประหยัดแบต iPad)'], ['off', 'ปิดแอนิเมชัน']], s.motion) +
      '<hr><small id="usage">กำลังตรวจสอบพื้นที่จัดเก็บ...</small>' +
      btn('export', 'ส่งออกไฟล์สำรองเข้ารหัส (.ivualt.json)', '', 'glass-btn wide') +
      btn('import', 'นำเข้าข้อมูล (.ivualt.json หรือ CSV)', '', 'glass-btn wide') +
      btn('print', 'พิมพ์เอกสาร Emergency Recovery Kit', '', 'glass-btn wide'),
    async () => {
      const nextSettings = {
        minutes: +$('minutes').value,
        clipboard: +$('clipboard').value,
        privacy: $('privacy').checked,
        motion: $('motion').value,
      };
      await save('บันทึกการตั้งค่าระบบ', (v) => (v.settings = nextSettings));
      remember('motion', nextSettings.motion);
      setMotion(nextSettings.motion);
      updateMotionLabels();
      await dismiss();
      toast('บันทึกการตั้งค่าแล้ว');
    },
  );
  const label = $('usage');
  db.usage()
    .then((t) => (label.textContent = 'พื้นที่จัดเก็บใน iPad · ' + t))
    .catch(() => (label.textContent = 'ตรวจสอบพื้นที่ไม่ได้'));
}

function changeMaster() {
  const s = session;
  openSheet(
    'เปลี่ยน PIN / รหัสผ่านหลัก',
    (record.initial ? '<p class="gold">รหัสเริ่มต้นปัจจุบันคือ <b>789837</b> — แนะนำให้เปลี่ยนก่อนเก็บข้อมูลจริง</p>' : '') +
      input('old', 'รหัสหลักปัจจุบัน', '', 'password', 'required') +
      input('next', 'PIN ใหม่ 6 หลัก หรือรหัสผ่าน 12 ตัวขึ้นไป', '', 'password', 'required maxlength="1024"') +
      input('again', 'ยืนยันรหัสใหม่', '', 'password', 'required') +
      '<small>เมื่อเปลี่ยนรหัสหลัก คลังทั้งหมดจะถูกเข้ารหัสใหม่ทันที และหากเปิด Passkey ไว้จะต้องตั้งค่าใหม่</small>',
    async () => {
      const value = $('next').value,
        old = $('old').value,
        mode = /^\d{6}$/.test(value);
      if (value === $('again').value && value !== old && value !== '789837' && (mode || value.trim().length >= 12)) {
        const version = dialogVersion;
        await security.decrypt(await security.masterKey(old), record.box);
        const key = await security.masterKey(value);
        guard(s);
        if (version !== dialogVersion) return;
        await save('เปลี่ยนรหัสผ่านหลัก', () => {}, { pin: mode, initial: false, quick: null }, key);
        await dismiss();
        render();
        toast('เปลี่ยนรหัสหลักและเข้ารหัสคลังใหม่แล้ว');
      } else {
        throw Error('ต้องเป็น PIN 6 หลัก หรือรหัสผ่าน 12 ตัวขึ้นไป และห้ามซ้ำรหัสเดิมหรือ 789837');
      }
    },
  );
}

async function biometric() {
  if (record.quick) {
    await save('ปิด Passkey ปลดล็อกด่วน', () => {}, { quick: null });
    await dismiss();
    return toast('ปิดการปลดล็อกด่วนแล้ว');
  }
  const s = session;
  openSheet(
    'ตั้งค่า Face ID / Touch ID (Passkey)',
    '<p>ใช้ WebAuthn PRF เข้ารหัสรหัสหลักเก็บไว้ในเครื่องผ่าน HTTPS (ต้องใช้อุปกรณ์ที่รองรับ PRF)</p>' +
      input('confirmKey', 'ยืนยันรหัสหลักปัจจุบัน', '', 'password', 'required'),
    async () => {
      const version = dialogVersion,
        password = $('confirmKey').value;
      await security.decrypt(await security.masterKey(password), record.box);
      guard(s);
      if (version !== dialogVersion) return;
      nativePromptOpen = true;
      let quick;
      try {
        quick = await security.enroll(password);
      } finally {
        setTimeout(() => (nativePromptOpen = false), 350);
      }
      guard(s);
      if (version !== dialogVersion) return;
      await save('เปิดใช้งาน Passkey ปลดล็อกด่วน', () => {}, { quick });
      await dismiss();
      toast('เปิดใช้งาน Face ID / Passkey แล้ว');
    },
    'ตั้งค่า Passkey',
  );
}

function importSheet() {
  const s = session;
  openSheet(
    'นำเข้าข้อมูลเข้าคลัง',
    '<p>รองรับไฟล์สำรอง <code>.ivualt.json</code> และไฟล์ <code>.csv</code> จาก Safari, Chrome, Bitwarden, 1Password (แปลงข้อมูลในเครื่อง 100%)</p>' +
      '<label>เลือกไฟล์สำรองหรือ CSV<input id="source" type="file" accept=".csv,.json" required></label>' +
      input('backupKey', 'รหัสของไฟล์ .ivualt.json (เว้นว่างสำหรับ CSV)', '', 'password') +
      select('policy', 'วิธีนำเข้า', [['merge', 'ผสานข้อมูล (เก็บของเดิม + เพิ่มของใหม่)'], ['replace', 'แทนที่ข้อมูลทั้งหมดในคลัง']], 'merge'),
    async () => {
      const file = $('source').files[0],
        replace = $('policy').value === 'replace',
        version = dialogVersion;
      if (!file) throw Error('กรุณาเลือกไฟล์ก่อน');
      let incoming;
      if (/\.csv$/i.test(file.name)) {
        const rows = db.csv(await file.text());
        const id = profile || s.data.profiles[0].id;
        incoming = {
          profiles: replace ? s.data.profiles.filter((p) => p.id === id) : [],
          items: rows.map((r) => entry(0, id, r)),
          log: [],
          settings: s.data.settings,
        };
      } else {
        const pass = $('backupKey').value;
        if (!pass) throw Error('กรุณากรอกรหัสปลดล็อกของไฟล์สำรอง');
        incoming = await db.backupData(file, await security.masterKey(pass));
      }
      guard(s);
      if (version !== dialogVersion) return;
      const ok = await confirmSheet(
        'ยืนยันการนำเข้าข้อมูล',
        `นำเข้า ${incoming.items.length} รายการ${replace ? ' และลบข้อมูลเดิมทั้งหมดในคลังอย่างถาวร' : ' เข้าสู่คลังปัจจุบัน'}?`,
        'นำเข้าข้อมูล',
        replace,
      );
      if (!ok) return;
      await save(`นำเข้าข้อมูล ${incoming.items.length} รายการ`, (v) => {
        if (replace) {
          const keepAuditPrivate = v.auditPrivate;
          v.items = incoming.items;
          v.profiles = incoming.profiles;
          v.log = incoming.log;
          if (!v.auditPrivate && keepAuditPrivate) v.auditPrivate = keepAuditPrivate;
        } else db.merge(v, incoming);
      });
      await dismiss();
      profile = '';
      navigate();
      toast(`นำเข้า ${incoming.items.length} รายการเรียบร้อยแล้ว`);
    },
    'ตรวจสอบและนำเข้า',
  );
  $('source').onclick = () => {
    nativePromptOpen = true;
    setTimeout(() => (nativePromptOpen = false), 1500);
  };
}

async function act(button) {
  const { action, value, target } = button.dataset;

  if (action === 'theme') {
    const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    remember('theme', next);
    theme(next);
    return;
  }

  if (action === 'cycleMotion') {
    const next = motionOrder[(motionOrder.indexOf(getMotion()) + 1) % motionOrder.length];
    remember('motion', next);
    setMotion(next);
    updateMotionLabels();
    if (session) {
      session.data.settings.motion = next;
      save('', (v) => (v.settings.motion = next)).catch(() => {});
    }
    toast(`โหมดแอนิเมชัน: ${motionLabels[next]}`);
    return;
  }

  if (!session) {
    if (action === 'digit') digit(value);
    if (action === 'biometric') await unlock(true);
    if (action === 'fillDefault' && !fillingDefault && !working) {
      fillingDefault = true;
      try {
        if (!pinMode) {
          pinMode = true;
          updateLock();
        }
        pin = '';
        for (const d of '789837') {
          if (session || working) break;
          digit(d);
          await sleep(55);
        }
      } finally {
        fillingDefault = false;
      }
    }
    if (action === 'mode' && !working) {
      pinMode = !pinMode;
      pin = '';
      $('password').value = '';
      updateLock();
      if (!pinMode) $('password').focus();
    }
    return;
  }

  const s = session;
  const i = current();
  if (['settings', 'health', 'audit', 'profiles', 'standaloneGen'].includes(action))
    $('vault').classList.remove('drawer');

  const modify = async (event, fn) => {
    if (!i) return;
    await save(event, (v) => {
      const t = v.items.find((a) => a.id === i.id);
      if (t) fn(t);
    });
    render();
  };

  switch (action) {
    case 'lock':
      await lock(false);
      break;
    case 'close':
      if (confirmDialog.open) await closeDialogAnimated(confirmDialog, true);
      else if (viewer.open) await closeViewer();
      else await dismiss();
      break;
    case 'menu':
      $('vault').classList.toggle('drawer');
      requestAnimationFrame(syncNavPill);
      break;
    case 'back':
      $('vault').classList.remove('reading');
      break;
    case 'category':
      navigate(/^\d$/.test(value) ? +value : value);
      break;
    case 'toggleChip':
      filters[value] = !filters[value];
      render(false, true);
      break;
    case 'clearSearch':
      $('search').value = '';
      render();
      $('search').focus();
      break;
    case 'fillCred': {
      const inp = $(target);
      if (inp) {
        inp.value = value;
        if (draft && target?.startsWith('f-')) draft[target.slice(2)] = value;
        inp.focus();
        inp.classList.remove('input-flash');
        void inp.offsetWidth;
        inp.classList.add('input-flash');
        syncActiveCredPills(target);
      }
      break;
    }
    case 'addProfileEmail': {
      const list = $('profileEmailsList');
      if (!list) break;
      if (list.children.length >= MAX_PROFILE_EMAILS) {
        toast(`เพิ่มอีเมลได้สูงสุด ${MAX_PROFILE_EMAILS} อีเมลต่อโปรไฟล์`);
        break;
      }
      const row = makeProfileEmailRow('', list.children.length + 1);
      list.append(row);
      syncProfileEmailRows();
      row.querySelector('input')?.focus();
      break;
    }
    case 'removeProfileEmail': {
      const list = $('profileEmailsList');
      const row = button.closest('.profile-email-row');
      if (!list || !row) break;
      if (list.children.length <= 1) {
        const inp = row.querySelector('input');
        if (inp) {
          inp.value = '';
          inp.focus();
        }
      } else {
        row.remove();
        syncProfileEmailRows();
      }
      break;
    }
    case 'item': {
      selected = value;
      detail(true);
      $('detail').scrollTop = 0;
      $('vault').classList.add('reading');
      $('list').querySelectorAll('button').forEach((b) => b.classList.toggle('active', b === button));
      const now = Date.now();
      const localItem = s.data.items.find((a) => a.id === value);
      if (localItem) localItem.used = now;
      if (sort === 'used' && selected === value && button.isConnected) $('list').prepend(button);
      clearTimeout(usedTimer);
      usedTimer = setTimeout(() => {
        if (!session || session !== s) return;
        save('', (v) => {
          const t = v.items.find((a) => a.id === value);
          if (t) t.used = now;
        }).catch(() => {});
      }, 1200);
      break;
    }
    case 'filter':
      filterSheet();
      break;
    case 'reset':
      filters = {};
      render(true, true);
      break;
    case 'profiles':
      profiles();
      break;
    case 'profile':
      profile = value;
      await dismiss();
      navigate();
      break;
    case 'profileEdit':
      profileEdit(value);
      break;
    case 'profileRemove': {
      if (s.data.profiles.length === 1) return toast('ต้องมีอย่างน้อย 1 โปรไฟล์');
      if (s.data.items.some((a) => a.profile === value))
        return toast('กรุณาย้ายรายการและล้างถังขยะของโปรไฟล์นี้ก่อนลบ');
      const ok = await confirmSheet('ลบโปรไฟล์ว่างนี้?', 'โปรไฟล์ที่เลือกไม่มีรายการใดอยู่ด้านใน ยืนยันการลบหรือไม่?', 'ลบโปรไฟล์', true);
      if (ok) {
        await save('ลบโปรไฟล์', (v) => (v.profiles = v.profiles.filter((p) => p.id !== value)));
        await dismiss();
        profile = '';
        navigate();
        toast('ลบโปรไฟล์แล้ว');
      }
      break;
    }
    case 'new':
      edit();
      break;
    case 'edit':
      if (i) edit(i);
      break;
    case 'favorite':
      await modify(i.favorite ? 'นำออกจากรายการโปรด' : 'เพิ่มเป็นรายการโปรด', (a) => (a.favorite = !a.favorite));
      break;
    case 'trash':
      if (!i) break;
      lastTrashedId = i.id;
      await modify(`ย้ายไปถังขยะ: ${i.title}`, (a) => (a.deleted = Date.now()));
      $('vault').classList.remove('reading');
      toast('ย้ายรายการไปถังขยะแล้ว', 5500, async () => {
        const restoreId = lastTrashedId;
        await save('กู้คืนรายการ (เลิกทำ)', (v) => {
          const t = v.items.find((a) => a.id === restoreId);
          if (t) delete t.deleted;
        });
        selected = restoreId;
        render(true);
        toast('กู้คืนรายการเรียบร้อยแล้ว');
      });
      break;
    case 'restore':
      await modify(`กู้คืนรายการ: ${i.title}`, (a) => delete a.deleted);
      $('vault').classList.remove('reading');
      toast('กู้คืนรายการแล้ว');
      break;
    case 'destroy': {
      if (!i) break;
      const ok = await confirmSheet('ลบรายการถาวร?', `ต้องการลบ "${i.title}" ออกจากเครื่องถาวรใช่หรือไม่? การกระทำนี้ไม่สามารถย้อนกลับได้`, 'ลบถาวร', true);
      if (ok) {
        await save(`ลบถาวร: ${i.title}`, (v) => (v.items = v.items.filter((a) => a.id !== i.id)));
        render(true);
        $('vault').classList.remove('reading');
        toast('ลบรายการถาวรแล้ว');
      }
      break;
    }
    case 'empty': {
      const ok = await confirmSheet('ล้างถังขยะทั้งหมด?', 'ทุกรายการในถังขยะของโปรไฟล์ที่เลือกจะถูกลบถาวร', 'ล้างถังขยะ', true);
      if (ok) {
        await save('ล้างถังขยะ', (v) => (v.items = v.items.filter((a) => !a.deleted || (profile && a.profile !== profile))));
        render(true);
        toast('ล้างถังขยะเรียบร้อยแล้ว');
      }
      break;
    }
    case 'addField':
      custom();
      break;
    case 'removeField':
      button.closest('fieldset')?.remove();
      break;
    case 'removeImage':
      if (draft) {
        draft.images.splice(+value, 1);
        images();
      }
      break;
    case 'image':
      if (!i?.images?.[+value]) break;
      openSheet(
        'ดูรูปภาพเอกสารแนบ',
        input('zoom', 'ระดับการขยาย', 100, 'range', 'min="100" max="400"') +
          `<div class="lightbox">${photo(i.images[+value])}</div>`,
        null,
        '',
        viewer,
      );
      $('zoom').oninput = () => {
        const img = viewer.querySelector('img');
        if (img) img.style.width = $('zoom').value + '%';
      };
      break;
    case 'recover': {
      if (!i) break;
      const ok = await confirmSheet('กู้คืนรหัสผ่านเดิม?', 'นำรหัสผ่านเก่านี้กลับมาตั้งเป็นรหัสผ่านปัจจุบันในคลังใช่หรือไม่?', 'กู้คืนรหัสนี้', false);
      if (ok) {
        await modify('กู้คืนรหัสผ่านจากประวัติ', (a) => {
          if (a.history[+value]) {
            changePassword(a, a.history[+value].value);
            a.updated = Date.now();
          }
        });
        toast('กู้คืนรหัสผ่านเดิมแล้ว');
      }
      break;
    }
    case 'showInput': {
      const inp = $(value);
      if (inp) inp.type = inp.type === 'password' ? 'text' : 'password';
      break;
    }
    case 'reveal': {
      const revealed = button.classList.toggle('revealed');
      button.textContent = revealed ? values[+value] : '••••••••••••';
      if (document.documentElement.dataset.motion !== 'off')
        button.animate(
          [
            { transform: 'perspective(520px) rotateX(-85deg)', opacity: 0.4 },
            { transform: 'perspective(520px) rotateX(0deg)', opacity: 1 },
          ],
          { duration: 320, easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        );
      break;
    }
    case 'copy':
      if (values[+value] !== undefined) await copy(values[+value]);
      break;
    case 'copyOTP': {
      const raw = $('code')?.dataset.raw;
      if (i && validOTP(i) && raw) await copy(raw);
      break;
    }
    case 'saveQR': {
      const c = $('qr');
      if (!c) break;
      const a = document.createElement('a');
      a.href = c.toDataURL('image/png');
      a.download = `wifi-qr-${(i?.ssid || 'network').replace(/[^a-zA-Z0-9_-]/g, '_')}.png`;
      document.body.append(a);
      a.click();
      a.remove();
      toast('บันทึกภาพ QR Wi-Fi แล้ว');
      break;
    }
    case 'large':
      if (values[+value] !== undefined) large(values[+value]);
      break;
    case 'generator':
      generator(true);
      break;
    case 'standaloneGen':
      generator(false);
      break;
    case 'generate':
      runGenerate();
      break;
    case 'copyGenerated':
      await copy(generated);
      break;
    case 'health':
      health();
      break;
    case 'risk':
      await dismiss();
      navigate();
      filters.risk = value;
      render(true, true);
      break;
    case 'audit':
      openSheet(
        'ประวัติกิจกรรม (Encrypted Audit Log)',
        (s.data.log.length
          ? s.data.log.map((a) => `<div class="audit-row"><span>${esc(a.event)}</span><small>${formatDate(a.at)}</small></div>`).join('')
          : '<p class="empty">ยังไม่มีประวัติกิจกรรม</p>') +
          (s.data.log.length ? btn('clearAudit', 'ล้างประวัติกิจกรรมทั้งหมด', '', 'glass-btn danger wide') : ''),
      );
      break;
    case 'clearAudit': {
      const ok = await confirmSheet('ล้างประวัติกิจกรรม?', 'ต้องการล้างบันทึกกิจกรรมทั้งหมดที่เก็บในเครื่องใช่หรือไม่?', 'ล้างประวัติ', true);
      if (ok) {
        await save('', (v) => (v.log = [{ at: Date.now(), event: 'ล้างประวัติกิจกรรม' }]));
        await dismiss();
        toast('ล้างประวัติกิจกรรมแล้ว');
      }
      break;
    }
    case 'settings':
      settings();
      break;
    case 'master':
      changeMaster();
      break;
    case 'bio':
      await biometric();
      break;
    case 'clearClip':
      clearTimeout(clipTimer);
      clearInterval(clipDisplay);
      try {
        await navigator.clipboard.writeText('');
        toast('ล้างคลิปบอร์ดเรียบร้อยแล้ว');
      } catch {
        toast('ล้างคลิปบอร์ดไม่ได้ โปรดคัดลอกข้อความอื่นทับ', 5000);
      }
      break;
    case 'export':
      await save('ส่งออกไฟล์สำรองเข้ารหัส', () => {});
      nativePromptOpen = true;
      db.download(record.box);
      setTimeout(() => (nativePromptOpen = false), 1500);
      toast('ดาวน์โหลดไฟล์สำรอง .ivualt.json แล้ว');
      break;
    case 'import':
      importSheet();
      break;
    case 'print':
      $('kitInfo').textContent = `สร้างเมื่อ ${formatDate(Date.now())} · ${location.origin}${location.pathname}`;
      await dismiss();
      nativePromptOpen = true;
      window.print();
      setTimeout(() => (nativePromptOpen = false), 1000);
      break;
  }
}

// Global Click Delegate
document.addEventListener('click', (e) => {
  const button = e.target.closest('button[data-action]');
  if (button) {
    if (button.dataset.action === 'closeConfirm') return;
    e.stopPropagation();
    act(button).catch(error);
    return;
  }
  const flipCard = e.target.closest('[data-flip-card]');
  if (flipCard) {
    flipCard.classList.toggle('flipped');
  }
});

// Tap on backdrop to smoothly close sheet/viewer
for (const el of [sheet, viewer]) {
  el.addEventListener('click', (e) => {
    if (e.target === el) {
      if (el === viewer) closeViewer();
      else dismiss();
    }
  });
  el.oncancel = (e) => {
    e.preventDefault();
    if (el === viewer) closeViewer();
    else dismiss();
  };
}

// Render 3D Glass PIN Keypad
$('keys').innerHTML = [1, 2, 3, 4, 5, 6, 7, 8, 9, 'clear', 0, 'erase']
  .map((v) =>
    btn(
      'digit',
      v === 'clear' ? 'ล้าง' : v === 'erase' ? icon('erase') : v,
      v,
      typeof v === 'string' ? 'utility' : '',
      v === 'erase' ? 'ลบหนึ่งหลัก' : '',
    ),
  )
  .join('');

$('unlock').onsubmit = (e) => {
  e.preventDefault();
  if (!pinMode) unlock();
};

$('search').oninput = () => render();
$('clearSearch').innerHTML = icon('close');
$('lockIcon').innerHTML = icon('lock');
$('secure').innerHTML = icon('shield') + ' AES-256-GCM · Local Vault';
$('magnifier').innerHTML = icon('search');
for (const name of ['lock', 'menu', 'filter']) {
  const el = document.querySelector(`button[data-action="${name}"]`);
  if (el) el.innerHTML = icon(name);
}

function checkIdle() {
  if (session?.data.settings.minutes && Date.now() - lastActive >= session.data.settings.minutes * 60000) lock(true);
}

for (const ev of ['pointerdown', 'keydown', 'scroll', 'input']) {
  document.addEventListener(
    ev,
    () => {
      checkIdle();
      lastActive = Date.now();
    },
    { capture: true, passive: true },
  );
}

document.addEventListener('keydown', (e) => {
  if (!session) {
    if (pinMode && !e.metaKey && !e.ctrlKey && /^(?:\d|Backspace|Escape)$/.test(e.key)) {
      e.preventDefault();
      digit(e.key === 'Backspace' ? 'erase' : e.key === 'Escape' ? 'clear' : e.key);
    }
    return;
  }
  if ((e.key === 'Enter' || e.key === ' ') && e.target?.matches?.('[data-flip-card]')) {
    e.preventDefault();
    e.target.classList.toggle('flipped');
    return;
  }
  if (e.key === 'Escape' && !sheet.open && !viewer.open && !confirmDialog.open) $('vault').classList.remove('drawer', 'reading');
  if (!e.metaKey && !e.ctrlKey) return;
  const k = e.key.toLowerCase();
  if (!['k', 'n', 'l'].includes(k)) return;
  e.preventDefault();
  if (k === 'l') lock(false);
  else if (!sheet.open && !viewer.open && !confirmDialog.open) {
    if (k === 'n') edit();
    else {
      $('vault').classList.remove('drawer', 'reading');
      $('search').focus();
    }
  }
});

function shield(on) {
  const blur = !!(session?.data.settings.privacy && on);
  $('shield').hidden = !blur;
  document.body.classList.toggle('blur', blur);
}

$('shield').addEventListener('pointerdown', () => {
  if (!document.hidden) {
    checkIdle();
    shield(false);
  }
});

document.addEventListener('visibilitychange', () => {
  checkIdle();
  shield(document.hidden);
});
window.addEventListener('blur', () => {
  if (!nativePromptOpen) shield(true);
});
window.addEventListener('focus', () => {
  checkIdle();
  shield(false);
});
window.addEventListener('pagehide', () => shield(true));
window.addEventListener('resize', () => {
  if (session) requestAnimationFrame(syncNavPill);
});

setInterval(() => {
  if (session) {
    checkIdle();
    if (session && !document.hidden) tick();
  } else {
    cooldown();
  }
}, 1000);

async function init() {
  if (!crypto.subtle || !crypto.randomUUID) throw Error('กรุณาเปิดผ่าน HTTPS บน Safari / เบราว์เซอร์รุ่นใหม่');
  theme(pref('theme') || 'dark');
  setMotion(pref('motion') || 'full');
  updateMotionLabels();
  record = await db.connect();
  ready = true;
  await lock(true);
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker
      .register('./sw.js')
      .then(() => navigator.serviceWorker.ready)
      .then(() => ($('connection').textContent = 'พร้อมใช้งานออฟไลน์ 100%'))
      .catch(() => ($('connection').textContent = 'จัดเก็บในเครื่อง (HTTPS)'));
  }
}

init().catch((e) => ($('warning').textContent = e.message));

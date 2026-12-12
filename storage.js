import { encrypt, decrypt } from './crypto.js';

const directory = new URL('./', location.href).pathname;
export const prefix = 'iVualt-v2:' + directory + ':';
let database = null;

async function ensureDB() {
  if (database) return database;
  database = await new Promise((resolve, reject) => {
    const request = indexedDB.open(prefix + 'encrypted', 1);
    request.onupgradeneeded = () => {
      if (!request.result.objectStoreNames.contains('vault')) {
        request.result.createObjectStore('vault');
      }
    };
    request.onsuccess = () => {
      const db = request.result;
      db.onclose = () => {
        if (database === db) database = null;
      };
      db.onversionchange = () => {
        db.close();
        if (database === db) database = null;
      };
      resolve(db);
    };
    request.onerror = () => reject(request.error);
  });
  return database;
}

export async function connect() {
  await ensureDB();
  navigator.storage?.persist?.().catch(() => {});
  return read();
}

export async function read() {
  const db = await ensureDB();
  return new Promise((resolve, reject) => {
    const req = db.transaction('vault').objectStore('vault').get('state');
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function usage() {
  const space = await navigator.storage?.estimate?.();
  const persistent = await navigator.storage?.persisted?.();
  const known = typeof space?.usage === 'number' && typeof space?.quota === 'number';
  return (
    (known
      ? `${(space.usage / 1048576).toFixed(2)} / ${Math.round(space.quota / 1048576)} MB`
      : 'ไม่ทราบขนาด') + (persistent ? ' · เก็บถาวร' : ' · ระบบอาจล้างพื้นที่เมื่อความจุเต็ม')
  );
}

export async function commit(previous, key, data, options = {}) {
  const box = await encrypt(key, data);
  const next = { ...previous, ...options, box, revision: crypto.randomUUID() };
  const db = await ensureDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('vault', 'readwrite');
    const store = transaction.objectStore('vault');
    let conflict = false;
    const req = store.get('state');
    req.onsuccess = () => {
      if (req.result?.revision !== previous?.revision) {
        conflict = true;
        transaction.abort();
        return;
      }
      store.put(next, 'state');
    };
    transaction.oncomplete = () => resolve(next);
    transaction.onabort = () =>
      reject(Error(conflict ? 'คลังเปลี่ยนในอีกแท็บ กรุณารีโหลดหน้าเว็บ' : 'บันทึกไม่ได้ ตรวจสอบพื้นที่ว่างในเครื่อง'));
  });
}

export function download(box) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(box)], { type: 'application/json' }));
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `ivualt-backup-${new Date().toISOString().slice(0, 10)}.ivualt.json`;
  anchor.style.display = 'none';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

export async function backupData(file, key) {
  const vault = await decrypt(key, JSON.parse(await file.text()));
  if (
    !Array.isArray(vault?.profiles) ||
    !vault.profiles.length ||
    !Array.isArray(vault.items) ||
    !Array.isArray(vault.log) ||
    !vault.settings
  )
    throw Error('โครงสร้างไฟล์สำรองไม่ครบถ้วน');

  const profiles = new Set(),
    items = new Set();
  const isStr = (v) => typeof v === 'string';
  const optStr = (v) => v === undefined || typeof v === 'string';
  const check = (ok) => {
    if (!ok) throw Error('ข้อมูลสำรองไม่สมบูรณ์');
  };

  for (const p of vault.profiles) {
    check(
      p &&
        isStr(p.id) &&
        p.id &&
        !profiles.has(p.id) &&
        isStr(p.name) &&
        isStr(p.color) &&
        optStr(p.email) &&
        optStr(p.username) &&
        optStr(p.symbol) &&
        (p.emails === undefined || (Array.isArray(p.emails) && p.emails.every(isStr))),
    );
    const list = Array.isArray(p.emails) ? p.emails : p.email ? [p.email] : [];
    p.emails = [...new Set(list.map((e) => e.trim()).filter(Boolean))].slice(0, 5);
    p.email = p.emails[0] || '';
    p.username = p.username || '';
    profiles.add(p.id);
  }
  for (const ev of vault.log) check(ev && Number.isFinite(ev.at) && isStr(ev.event));
  for (const item of vault.items) {
    check(item && Number.isInteger(item.type) && item.type >= 0 && item.type < 6 && profiles.has(item.profile));
    check(isStr(item.id) && item.id && !items.has(item.id) && isStr(item.title) && isStr(item.tags) && isStr(item.note));
    check(Number.isFinite(item.created) && Number.isFinite(item.updated) && Number.isFinite(item.changed));
    check(
      Array.isArray(item.fields) &&
        item.fields.every((f) => f && isStr(f.name) && isStr(f.value) && ['text', 'secret', 'url', 'date'].includes(f.kind)),
    );
    check(
      Array.isArray(item.images) &&
        item.images.every((src) => isStr(src) && /^data:image\/jpeg;base64,[a-zA-Z0-9+/=]+$/.test(src)),
    );
    check(Array.isArray(item.history) && item.history.every((h) => h && isStr(h.value) && Number.isFinite(h.at)));
    items.add(item.id);
  }
  return vault;
}

export function merge(target, source) {
  for (const p of source.profiles) {
    const existing = target.profiles.find((x) => x.id === p.id);
    if (!existing) {
      target.profiles.push(structuredClone(p));
    } else {
      const mergedEmails = [
        ...(Array.isArray(existing.emails) ? existing.emails : existing.email ? [existing.email] : []),
        ...(Array.isArray(p.emails) ? p.emails : p.email ? [p.email] : []),
      ]
        .map((e) => e.trim())
        .filter(Boolean);
      existing.emails = [...new Set(mergedEmails)].slice(0, 5);
      existing.email = existing.emails[0] || '';
      if (!existing.username && p.username) existing.username = p.username;
    }
  }
  for (const item of source.items) {
    const found = target.items.find((i) => i.id === item.id);
    if (!found) target.items.push(structuredClone(item));
    else if (JSON.stringify(found) !== JSON.stringify(item))
      target.items.push({ ...structuredClone(item), id: crypto.randomUUID(), title: item.title + ' (สำเนา)' });
  }
}

export function csv(text) {
  const rows = [];
  let row = [],
    field = '',
    quoted = false;
  text = text.replace(/^\uFEFF/, '');
  const header = text.split(/\r?\n/)[0] || '';
  const separator = header.includes(',') ? ',' : header.includes(';') ? ';' : '\t';
  for (let i = 0; i <= text.length; i++) {
    const c = text[i] ?? '\n';
    if (c === '"') {
      if (quoted && text[i + 1] === '"') {
        field += '"';
        i++;
      } else quoted = !quoted;
    } else if (!quoted && (c === separator || c === '\n' || c === '\r')) {
      row.push(field);
      field = '';
      if (c === '\r' && text[i + 1] === '\n') i++;
      if (c !== separator) {
        if (row.some((cell) => cell.trim() !== '')) rows.push(row);
        row = [];
      }
    } else field += c;
  }
  if (quoted || rows.length < 2) throw Error('รูปแบบไฟล์ CSV ไม่สมบูรณ์');
  const keys = rows.shift().map((k) => k.toLowerCase().replace(/[\s_-]/g, ''));
  if (!keys.some((k) => ['password', 'loginpassword', 'รหัสผ่าน'].includes(k)))
    throw Error('ไม่พบคอลัมน์รหัสผ่านในไฟล์ CSV');
  return rows.map((values) => {
    const get = (...names) => {
      for (const n of names) {
        const idx = keys.indexOf(n);
        if (idx >= 0 && values[idx]) return values[idx].trim();
      }
      return '';
    };
    const url = get('url', 'website', 'loginuri', 'uri', 'ที่อยู่เว็บไซต์');
    const user = get('username', 'loginusername', 'email', 'login', 'ชื่อผู้ใช้');
    return {
      title: get('name', 'title', 'ชื่อ') || url || user || 'รายการจาก CSV',
      url,
      user,
      pass: get('password', 'loginpassword', 'รหัสผ่าน'),
      otp: get('otpauth', 'logintotp', 'totp', 'onetimepassword', 'otp'),
      note: get('notes', 'note', 'หมายเหตุ'),
      tags: get('tags', 'folder'),
    };
  });
}

export async function compress(file) {
  const validType = /^image\/(jpeg|jpg|png|webp|heic|heif)$/i.test(file.type);
  const validExt = /\.(jpe?g|png|webp|heic|heif)$/i.test(file.name || '');
  if (!validType && !(file.type === '' && validExt)) throw Error('กรุณาเลือกรูปภาพที่รองรับ (JPG, PNG, WebP, HEIC)');
  const image = new Image();
  const url = URL.createObjectURL(file);
  try {
    image.src = url;
    await image.decode();
    const scale = Math.min(1, 1800 / Math.max(image.width, image.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.83);
  } finally {
    URL.revokeObjectURL(url);
  }
}

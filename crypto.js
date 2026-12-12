const encoder = new TextEncoder();
const decoder = new TextDecoder('utf-8', { fatal: true });
const subtle = crypto.subtle;
const random = (n) => crypto.getRandomValues(new Uint8Array(n));

const b64 = (buffer) => {
  const bytes = new Uint8Array(buffer);
  let text = '';
  for (let i = 0; i < bytes.length; i += 16384)
    text += String.fromCharCode(...bytes.subarray(i, i + 16384));
  return btoa(text);
};
const decode = (value) => Uint8Array.from(atob(value), (c) => c.charCodeAt(0));

export const masterKey = (password) =>
  subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveKey']);

function derive(key, salt) {
  return subtle.deriveKey(
    { name: 'PBKDF2', salt, hash: 'SHA-256', iterations: 150000 },
    key,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

async function seal(key, bytes, context) {
  const iv = random(12);
  const data = await subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(context) },
    key,
    bytes,
  );
  return { iv: b64(iv), data: b64(data) };
}

function open(key, box, context) {
  return subtle.decrypt(
    { name: 'AES-GCM', iv: decode(box.iv), additionalData: encoder.encode(context) },
    key,
    decode(box.data),
  );
}

export async function encrypt(key, vault) {
  const salt = random(16);
  return {
    version: 1,
    salt: b64(salt),
    ...(await seal(await derive(key, salt), encoder.encode(JSON.stringify(vault)), 'iVualt:1')),
  };
}

export async function decrypt(key, box) {
  if (
    box?.version !== 1 ||
    typeof box.salt !== 'string' ||
    typeof box.iv !== 'string' ||
    typeof box.data !== 'string' ||
    decode(box.salt).length !== 16 ||
    decode(box.iv).length !== 12
  )
    throw Error('รูปแบบไฟล์ไม่ถูกต้อง');
  const raw = await open(await derive(key, decode(box.salt)), box, 'iVualt:1');
  return JSON.parse(decoder.decode(raw));
}

export function parseOTP(input) {
  if (typeof input !== 'string' || !input.trim()) throw Error('ตรวจสอบ Base32 หรือ URI ของ 2FA');
  let secret = input.trim(),
    digits = 6,
    period = 30;
  if (/^otpauth:/i.test(secret)) {
    const url = new URL(secret),
      q = url.searchParams;
    if (
      url.hostname.toLowerCase() !== 'totp' ||
      (q.get('algorithm') || 'SHA1').toUpperCase() !== 'SHA1'
    )
      throw Error('รองรับ TOTP แบบ SHA1');
    digits = Number(q.get('digits') || 6);
    period = Number(q.get('period') || 30);
    secret = q.get('secret') || '';
  }
  secret = secret.toUpperCase().replace(/[\s-]/g, '').replace(/=+$/, '');
  if (
    !/^[A-Z2-7]+$/.test(secret) ||
    ![0, 2, 4, 5, 7].includes(secret.length % 8) ||
    ![6, 8].includes(digits) ||
    !Number.isSafeInteger(period) ||
    period < 1
  )
    throw Error('ตรวจสอบ Base32 หรือ URI ของ 2FA');
  let bits = 0,
    acc = 0;
  const data = [];
  for (const c of secret) {
    acc = (acc << 5) | 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'.indexOf(c);
    bits += 5;
    if (bits >= 8) {
      bits -= 8;
      data.push((acc >> bits) & 255);
    }
  }
  if (!data.length) throw Error('ตรวจสอบ Base32 หรือ URI ของ 2FA');
  return { bytes: new Uint8Array(data), digits, period };
}

export async function totp(input, seconds = Math.floor(Date.now() / 1000)) {
  const { bytes, digits, period } = parseOTP(input);
  const msg = new ArrayBuffer(8);
  new DataView(msg).setBigUint64(0, BigInt(Math.floor(seconds / period)));
  const key = await subtle.importKey('raw', bytes, { name: 'HMAC', hash: 'SHA-1' }, false, ['sign']);
  const mac = new Uint8Array(await subtle.sign('HMAC', key, msg));
  const value = new DataView(mac.buffer).getUint32(mac[19] & 15) & 0x7fffffff;
  return {
    code: String(value % 10 ** digits).padStart(digits, '0'),
    left: period - (seconds % period),
    period,
  };
}

function choose(pool) {
  const limit = 256 - (256 % pool.length);
  let i;
  do {
    i = random(1)[0];
  } while (i >= limit);
  return pool[i % pool.length];
}

export function generate(opts = {}) {
  const {
    phrase = false,
    length = 20,
    words = 5,
    separator = '-',
    upper = true,
    lower = true,
    digits = true,
    symbols = true,
    clear = true,
  } = typeof opts === 'boolean' ? { phrase: opts } : opts;

  if (phrase) {
    const first =
      'amber aqua ash autumn blue bright calm cedar clear coral dawn deep dusk fern gold green ice ivory jade lake lunar mint mist nova ocean pearl pine prism rain red silk soft sun'.split(
        ' ',
      );
    const last =
      'bay bird bloom brook cloud comet crystal deer dune echo falcon field flame forest fox garden glass hill island leaf lily moon otter peak river rose sky snow star stone tide tree wave wolf'.split(
        ' ',
      );
    const count = Math.min(10, Math.max(4, words));
    return {
      value: Array.from({ length: count }, () => choose(first) + choose(last)).join(separator || '-'),
      bits: count * Math.log2(first.length * last.length),
    };
  }

  let pool = '';
  if (lower) pool += 'abcdefghijklmnopqrstuvwxyz';
  if (upper) pool += 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
  if (digits) pool += '0123456789';
  if (symbols) pool += '~!@#$%^&*_-+=?';
  if (!pool) pool = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  if (clear) pool = pool.replace(/[O0l1I]/g, '');
  const len = Math.min(64, Math.max(8, length));
  return {
    value: Array.from({ length: len }, () => choose(pool)).join(''),
    bits: len * Math.log2(pool.length),
  };
}

export function strength(value) {
  if (!value) return { bits: 0, weak: true, score: 0, label: 'อ่อนแอ' };
  const size = [
    [/[a-z]/, 26],
    [/[A-Z]/, 26],
    [/\d/, 10],
    [/[^a-zA-Z0-9]/, 32],
  ].reduce((n, [re, k]) => n + (re.test(value) ? k : 0), 0);
  const bits = Math.floor(Math.min(value.length, new Set(value).size * 2) * Math.log2(size || 1));
  const weak =
    value.length < 10 ||
    bits < 55 ||
    /password|qwerty|123456|letmein|admin|abcd/i.test(value) ||
    /^(.{1,32})\1+$/.test(value);
  const score = weak ? Math.min(40, bits) : Math.min(100, bits);
  return { bits, score, weak, label: weak ? 'อ่อนแอ' : bits < 80 ? 'ปานกลาง' : 'แข็งแรงมาก' };
}

async function prf(record) {
  const assertion = await navigator.credentials.get({
    publicKey: {
      challenge: random(32),
      userVerification: 'required',
      timeout: 60000,
      allowCredentials: [{ id: decode(record.id), type: 'public-key', transports: ['internal'] }],
      extensions: { prf: { eval: { first: decode(record.salt) } } },
    },
  });
  const result = assertion?.getClientExtensionResults().prf?.results?.first;
  if (!result) throw Error('อุปกรณ์ไม่รองรับ WebAuthn PRF');
  return subtle.importKey('raw', result, 'AES-GCM', false, ['encrypt', 'decrypt']);
}

export async function enroll(password) {
  if (location.protocol !== 'https:' || !window.PublicKeyCredential)
    throw Error('ต้องเปิดผ่าน HTTPS และอุปกรณ์รองรับ Passkey');
  const saltBytes = random(32);
  const credential = await navigator.credentials.create({
    publicKey: {
      rp: { name: 'iVualt' },
      user: { id: random(32), name: 'iVualt', displayName: 'iVualt Quick Unlock' },
      challenge: random(32),
      pubKeyCredParams: [
        { alg: -7, type: 'public-key' },
        { alg: -257, type: 'public-key' },
      ],
      authenticatorSelection: {
        authenticatorAttachment: 'platform',
        userVerification: 'required',
        residentKey: 'required',
      },
      extensions: { prf: { eval: { first: saltBytes } } },
      timeout: 60000,
    },
  });
  const ext = credential?.getClientExtensionResults().prf;
  if (!ext?.enabled && !ext?.results?.first) throw Error('อุปกรณ์หรือ Safari รุ่นนี้ไม่รองรับ WebAuthn PRF');
  const record = { id: b64(credential.rawId), salt: b64(saltBytes) };
  const wrapKey = ext.results?.first
    ? await subtle.importKey('raw', ext.results.first, 'AES-GCM', false, ['encrypt', 'decrypt'])
    : await prf(record);
  return {
    ...record,
    ...(await seal(wrapKey, encoder.encode(password), 'quick:' + record.id)),
  };
}

export async function quickKey(record) {
  return masterKey(decoder.decode(await open(await prf(record), record, 'quick:' + record.id)));
}

// Pure JS QR Code Version 10-L (UTF-8 Byte Mode, 4 Reed-Solomon blocks, Mask 0)
export function wifiQR(canvas, ssid, pass, security) {
  const escape = (s) => s.replace(/([\\;,":])/g, '\\$1');
  const payload = encoder.encode(
    `WIFI:T:${security === 'WPA3' ? 'SAE' : security === 'nopass' ? 'nopass' : 'WPA'};S:${escape(ssid)};P:${escape(pass)};;`,
  );
  if (payload.length > 271) throw Error('ข้อความยาวเกินขนาด QR');
  const bits = [];
  function push(value, count) {
    for (let i = count - 1; i >= 0; i--) bits.push((value >>> i) & 1);
  }
  push(4, 4);
  push(payload.length, 16);
  for (const byte of payload) push(byte, 8);
  push(0, 4);
  const bytes = [];
  while (bits.length) bytes.push(bits.splice(0, 8).reduce((x, b) => x * 2 + b, 0));
  for (let i = 0; bytes.length < 274; i++) bytes.push(i % 2 ? 17 : 236);
  function multiply(a, b) {
    let out = 0;
    while (b) {
      if (b & 1) out ^= a;
      b >>= 1;
      a = (a << 1) ^ (a & 128 ? 285 : 0);
    }
    return out;
  }
  let polynomial = [1],
    root = 1;
  for (let i = 0; i < 18; i++) {
    const next = [...polynomial, 0];
    polynomial.forEach((x, j) => (next[j + 1] ^= multiply(x, root)));
    polynomial = next;
    root = multiply(root, 2);
  }
  const blocks = [68, 68, 69, 69].map((n) => bytes.splice(0, n));
  const parity = blocks.map((block) => {
    const work = block.concat(Array(18).fill(0));
    for (let i = 0; i < block.length; i++) {
      const factor = work[i];
      polynomial.forEach((x, j) => (work[i + j] ^= multiply(x, factor)));
    }
    return work.slice(-18);
  });
  for (const group of [blocks, parity]) {
    for (let i = 0; i < group[3].length; i++)
      for (const block of group) if (i < block.length) push(block[i], 8);
  }
  const size = 57;
  const grid = Array.from({ length: size }, () => Array(size).fill(null));
  function square(x, y, r, finder) {
    for (let j = -r; j <= r; j++)
      for (let i = -r; i <= r; i++) {
        const distance = Math.max(Math.abs(i), Math.abs(j));
        if (grid[y + j] && x + i >= 0 && x + i < size)
          grid[y + j][x + i] = finder ? distance !== 4 && distance !== 2 : distance !== 1;
      }
  }
  for (let i = 0; i < size; i++) grid[6][i] = grid[i][6] = i % 2 === 0;
  square(3, 3, 4, true);
  square(53, 3, 4, true);
  square(3, 53, 4, true);
  for (const x of [6, 28, 50])
    for (const y of [6, 28, 50]) {
      if (x === 28 || y === 28 || (x === 50 && y === 50)) square(x, y, 2, false);
    }
  for (let i = 0; i < 18; i++) {
    const a = 46 + (i % 3),
      b = Math.floor(i / 3);
    grid[a][b] = grid[b][a] = (0xa4d3 >> i) & 1;
  }
  for (let i = 0; i < 15; i++) {
    const v = (0x77c4 >> i) & 1;
    if (i < 8) grid[i < 6 ? i : i + 1][8] = v;
    else grid[8][i === 8 ? 7 : 14 - i] = v;
    if (i < 8) grid[8][56 - i] = v;
    else grid[42 + i][8] = v;
  }
  grid[49][8] = true;
  let index = 0,
    up = true;
  for (let x = 56; x > 0; x -= 2) {
    if (x === 6) x--;
    for (let row = 0; row < size; row++) {
      const y = up ? 56 - row : row;
      for (let col = x; col >= x - 1; col--)
        if (grid[y][col] === null) grid[y][col] = bits[index++] ^ ((col + y) % 2 === 0);
    }
    up = !up;
  }
  canvas.width = canvas.height = 520;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 520, 520);
  ctx.fillStyle = '#0a0b0f';
  grid.forEach((row, y) =>
    row.forEach((black, x) => {
      if (black) ctx.fillRect((x + 4) * 8, (y + 4) * 8, 8, 8);
    }),
  );
}

const auditAlgorithm = { name: 'RSA-OAEP', hash: 'SHA-256' };
export async function auditKeys() {
  const keys = await subtle.generateKey(
    { ...auditAlgorithm, modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) },
    true,
    ['encrypt', 'decrypt'],
  );
  return {
    publicKey: b64(await subtle.exportKey('spki', keys.publicKey)),
    privateKey: b64(await subtle.exportKey('pkcs8', keys.privateKey)),
  };
}
export async function sealFailure(publicKey) {
  const key = await subtle.importKey('spki', decode(publicKey), auditAlgorithm, false, ['encrypt']);
  return b64(await subtle.encrypt('RSA-OAEP', key, encoder.encode(String(Date.now()))));
}
export async function readFailures(privateKey, messages) {
  const key = await subtle.importKey('pkcs8', decode(privateKey), auditAlgorithm, false, ['decrypt']);
  const times = [];
  for (const message of messages.slice(-100)) {
    try {
      const value = Number(decoder.decode(await subtle.decrypt('RSA-OAEP', key, decode(message))));
      if (Number.isSafeInteger(value) && value > 0 && value <= Date.now()) times.push(value);
    } catch {
      continue;
    }
  }
  return times;
}

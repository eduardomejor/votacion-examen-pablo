const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const ROOT_DIR = __dirname;

// Load local .env file if present (without overriding existing environment variables)
function loadDotEnv() {
  const envPath = path.join(ROOT_DIR, '.env');
  if (!fs.existsSync(envPath)) return;
  try {
    const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line || line.startsWith('#')) continue;
      const eqIdx = line.indexOf('=');
      if (eqIdx === -1) continue;
      const key = line.slice(0, eqIdx).trim();
      let val = line.slice(eqIdx + 1).trim();
      if (
        (val.startsWith('"') && val.endsWith('"')) ||
        (val.startsWith("'") && val.endsWith("'"))
      ) {
        val = val.slice(1, -1);
      }
      if (key && process.env[key] === undefined) {
        process.env[key] = val;
      }
    }
  } catch (err) {
    console.error('Aviso: no se pudo leer .env:', err.message);
  }
}

loadDotEnv();

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || undefined;
const DISCORD_WEBHOOK_URL = (process.env.DISCORD_WEBHOOK_URL || '').trim();
const ADMIN_PASSWORD = (process.env.ADMIN_PASSWORD || '').trim();

const PUBLIC_DIR = path.join(ROOT_DIR, 'public');
const RESPONSES_DIR = process.env.DATA_DIR
  ? path.resolve(process.env.DATA_DIR)
  : path.join(ROOT_DIR, 'respuestas');
const INDIVIDUAL_DIR = path.join(RESPONSES_DIR, 'individuales');
const VOTES_JSON_PATH = path.join(RESPONSES_DIR, 'votos.json');
const SEED_VOTES_PATH = path.join(ROOT_DIR, 'seed_votes.json');
const VOTES_TXT_PATH = path.join(RESPONSES_DIR, 'RESUMEN_VOTOS.txt');
const VOTES_CSV_PATH = path.join(RESPONSES_DIR, 'votos.csv');
const ROSTER_PATH = path.join(ROOT_DIR, 'lista_clase.txt');
const SECRET_PATH = path.join(RESPONSES_DIR, '.server_secret');

const COOKIE_NAME = 'votacion_pablo_dev';
const ADMIN_COOKIE_NAME = 'votacion_pablo_admin';

const OPTIONS = [
  { id: 'viernes-18', label: 'Viernes 18 de diciembre', shortLabel: 'Viernes 18 dic' },
  { id: 'lunes-21', label: 'Lunes 21 de diciembre', shortLabel: 'Lunes 21 dic' },
];

const OPTION_MAP = new Map(OPTIONS.map((o) => [o.id, o]));

// Common Spanish/European particles allowed as short words inside real names
const NAME_PARTICLES = new Set([
  'de', 'del', 'la', 'las', 'los', 'el', 'y', 'i', 'e', 'da', 'do', 'dos', 'das', 'van', 'von', 'san', 'mc', 'al',
]);

// Clearly fake / troll / placeholder words and phrases (normalized without accents, lowercase)
const BLOCKED_WORDS = new Set([
  'anonimo', 'anonymous', 'prueba', 'test', 'testing', 'usuario', 'user', 'nadie', 'ninguno', 'ninguna',
  'fulano', 'fulanito', 'fulanita', 'mengano', 'menganito', 'zutano', 'zutanito', 'perengano',
  'fake', 'falso', 'falsa', 'mentira', 'troll', 'bot', 'admin', 'administrador', 'root', 'null', 'undefined',
  'desconocido', 'desconocida', 'incognito', 'secreto', 'secreta', 'nose', 'hola', 'adios', 'chau',
  'jaja', 'jajaja', 'jajajaja', 'jeje', 'jiji', 'xd', 'xdd', 'lol', 'lmao', 'lmfao', 'wtf', 'omg',
  'siuu', 'siuuu', 'skibidi', 'sigma', 'gyatt', 'bicho', 'crack', 'maquina', 'fiera', 'mastodonte',
  'puto', 'puta', 'gilipollas', 'idiota', 'tonto', 'tonta', 'imbecil', 'cabron', 'mierda', 'polla',
  'coño', 'cono', 'verga', 'pene', 'culo', 'tetas', 'zorra', 'subnormal', 'capullo', 'joder', 'hostia',
  'examen', 'viernes', 'lunes', 'diciembre', 'voto', 'votante', 'encuesta', 'clase', 'alumno',
  'nombre', 'apellido', 'apellidos', 'ejemplo', 'tu', 'yo', 'mi', 'su', 'algo', 'alguien', 'persona',
  'asdf', 'asdfg', 'asdfgh', 'qwer', 'qwert', 'qwerty', 'zxcv', 'zxcvb', 'hjkl', 'uiop', 'fghj', 'wasd',
  'abc', 'abcd', 'abcde', 'xyz', 'aaa', 'bbb', 'ccc', 'xxx', 'zzz',
  'maxibom', 'maxibon', 'colacao', 'nesquik', 'nutella', 'nocilla', 'doritos', 'cheetos', 'pringles',
  'kebab', 'croqueta', 'cerveza', 'vodka', 'porro', 'batman', 'superman', 'spiderman', 'goku',
  'vegeta', 'naruto', 'luffy', 'pikachu', 'shrek', 'calamardo', 'minecraft', 'fortnite', 'roblox',
  'valorant', 'noob', 'hacker', 'amogus', 'amongus', 'sus', 'chad', 'gigachad', 'uwu', 'owo', 'bruh',
  'bro', 'colega', 'pana', 'wey', 'guey', 'chaval', 'pibe',
]);

const BLOCKED_PHRASES = new Set([
  'examen pablo', 'pablo examen', 'examen de pablo',
  'pepito grillo', 'pepito perez', 'perico palotes', 'perico de los palotes',
  'juan nadie', 'john doe', 'jane doe', 'tu madre', 'tu padre', 'tu vieja', 'tu hermana',
  'mi madre', 'mi padre', 'el bicho', 'el pepe', 'ete sech', 'no se', 'yo mismo', 'yo misma',
  'un alumno', 'una alumna', 'nombre apellido', 'nombre apellidos', 'mi nombre', 'tu nombre',
  'papa noel', 'santa claus', 'harry potter', 'lionel messi', 'cristiano ronaldo', 'elon musk',
  'donald trump', 'pedro sanchez', 'benito camelas', 'elba jinon', 'elena nito', 'armando bronca',
  'dolores fuertes', 'rosa melano', 'ana lisa', 'elver galarga', 'alan brito', 'aquiles bailo',
  'susana horia', 'aitor tilla', 'kepa jamon',
]);

function ensureDirectories() {
  fs.mkdirSync(RESPONSES_DIR, { recursive: true });
  fs.mkdirSync(INDIVIDUAL_DIR, { recursive: true });
}

function getOrCreateSecret() {
  if (process.env.SERVER_SECRET && process.env.SERVER_SECRET.trim().length >= 16) {
    return process.env.SERVER_SECRET.trim();
  }
  ensureDirectories();
  if (fs.existsSync(SECRET_PATH)) {
    const existing = fs.readFileSync(SECRET_PATH, 'utf8').trim();
    if (existing.length >= 32) return existing;
  }
  const secret = crypto.randomBytes(32).toString('hex');
  fs.writeFileSync(SECRET_PATH, secret, 'utf8');
  return secret;
}

const SERVER_SECRET = getOrCreateSecret();

function defaultState() {
  return {
    pollTitle: 'Elegir el día del examen de Pablo',
    settings: {
      strictDeviceFingerprint: true,
      blockSameIp: false,
      showVoterNamesPublicly: true,
    },
    votes: [],
  };
}

function loadState() {
  ensureDirectories();
  if (!fs.existsSync(VOTES_JSON_PATH)) {
    let initial = defaultState();
    if (fs.existsSync(SEED_VOTES_PATH)) {
      try {
        const seeded = JSON.parse(fs.readFileSync(SEED_VOTES_PATH, 'utf8'));
        if (seeded && Array.isArray(seeded.votes)) {
          initial = {
            pollTitle: seeded.pollTitle || initial.pollTitle,
            settings: {
              strictDeviceFingerprint:
                seeded.settings && typeof seeded.settings.strictDeviceFingerprint === 'boolean'
                  ? seeded.settings.strictDeviceFingerprint
                  : true,
              blockSameIp:
                seeded.settings && typeof seeded.settings.blockSameIp === 'boolean'
                  ? seeded.settings.blockSameIp
                  : false,
              showVoterNamesPublicly:
                seeded.settings && typeof seeded.settings.showVoterNamesPublicly === 'boolean'
                  ? seeded.settings.showVoterNamesPublicly
                  : true,
            },
            votes: seeded.votes,
          };
        }
      } catch (err) {
        console.error('Error leyendo seed_votes.json:', err.message);
      }
    }
    saveAllOutputs(initial);
    return initial;
  }
  try {
    const parsed = JSON.parse(fs.readFileSync(VOTES_JSON_PATH, 'utf8'));
    if (!parsed || !Array.isArray(parsed.votes)) {
      return defaultState();
    }
    return {
      pollTitle: parsed.pollTitle || 'Elegir el día del examen de Pablo',
      settings: {
        strictDeviceFingerprint:
          parsed.settings && typeof parsed.settings.strictDeviceFingerprint === 'boolean'
            ? parsed.settings.strictDeviceFingerprint
            : true,
        blockSameIp:
          parsed.settings && typeof parsed.settings.blockSameIp === 'boolean'
            ? parsed.settings.blockSameIp
            : false,
        showVoterNamesPublicly:
          parsed.settings && typeof parsed.settings.showVoterNamesPublicly === 'boolean'
            ? parsed.settings.showVoterNamesPublicly
            : true,
      },
      votes: parsed.votes,
    };
  } catch (err) {
    console.error('Error leyendo votos.json, usando estado vacío:', err.message);
    return defaultState();
  }
}

let state = loadState();

function atomicWriteFile(filePath, content) {
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, content, 'utf8');
  fs.renameSync(tmpPath, filePath);
}

function formatDateES(isoString) {
  const d = new Date(isoString);
  return new Intl.DateTimeFormat('es-ES', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).format(d);
}

function slugifyFilename(name) {
  return name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 50) || 'votante';
}

function csvEscape(value) {
  const str = String(value ?? '');
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function computeSummary(currentState) {
  const total = currentState.votes.length;
  const counts = {};
  for (const opt of OPTIONS) counts[opt.id] = 0;
  for (const v of currentState.votes) {
    if (counts[v.optionId] !== undefined) counts[v.optionId] += 1;
  }
  return {
    total,
    options: OPTIONS.map((opt) => ({
      id: opt.id,
      label: opt.label,
      shortLabel: opt.shortLabel,
      count: counts[opt.id] || 0,
      percentage: total > 0 ? Math.round(((counts[opt.id] || 0) / total) * 100) : 0,
    })),
  };
}

function saveAllOutputs(currentState) {
  ensureDirectories();

  // 1. JSON database
  atomicWriteFile(VOTES_JSON_PATH, JSON.stringify(currentState, null, 2));

  // 2. Human-readable TXT summary
  const summary = computeSummary(currentState);
  const lines = [
    '================================================================',
    '  VOTACIÓN: ELEGIR EL DÍA DEL EXAMEN DE PABLO',
    '================================================================',
    `Última actualización: ${formatDateES(new Date().toISOString())}`,
    `Total de votos registrados: ${summary.total}`,
    '',
    'RESUMEN DE RESULTADOS:',
  ];

  for (const opt of summary.options) {
    lines.push(`  - ${opt.label}: ${opt.count} voto(s) (${opt.percentage}%)`);
  }

  lines.push('');
  lines.push('LISTADO DE VOTOS (Nombre -> Día elegido):');
  lines.push('----------------------------------------------------------------');
  if (currentState.votes.length === 0) {
    lines.push('  (Todavía no hay votos registrados)');
  } else {
    currentState.votes.forEach((v, idx) => {
      const num = String(idx + 1).padStart(2, '0');
      lines.push(`  ${num}. [${formatDateES(v.timestamp)}] ${v.name}  --->  ${v.optionLabel}`);
    });
  }
  lines.push('================================================================');
  lines.push('');
  atomicWriteFile(VOTES_TXT_PATH, lines.join('\r\n'));

  // 3. Excel-compatible CSV (UTF-8 with BOM)
  const csvRows = ['Numero,Fecha_Hora,Nombre_Completo,Dia_Elegido,ID_Voto,ID_Dispositivo,Dispositivo,IP'];
  currentState.votes.forEach((v, idx) => {
    csvRows.push(
      [
        idx + 1,
        csvEscape(formatDateES(v.timestamp)),
        csvEscape(v.name),
        csvEscape(v.optionLabel),
        csvEscape(v.id),
        csvEscape(v.deviceId || formatDeviceId(v.hwFingerprint || v.fingerprint)),
        csvEscape(v.deviceLabel || ''),
        csvEscape(v.ip || ''),
      ].join(',')
    );
  });
  atomicWriteFile(VOTES_CSV_PATH, '\uFEFF' + csvRows.join('\r\n') + '\r\n');

  // 4. Sync individual files in respuestas/individuales/
  const existingFiles = new Set(fs.readdirSync(INDIVIDUAL_DIR));
  const expectedFiles = new Set();

  currentState.votes.forEach((v, idx) => {
    const num = String(idx + 1).padStart(3, '0');
    const filename = `${num}_${slugifyFilename(v.name)}.txt`;
    expectedFiles.add(filename);
    const filePath = path.join(INDIVIDUAL_DIR, filename);
    const content = [
      '================================================',
      '  RESPUESTA DE VOTACIÓN - EXAMEN DE PABLO',
      '================================================',
      `Número de voto : #${num}`,
      `Nombre         : ${v.name}`,
      `Votó por       : ${v.optionLabel}`,
      `Fecha y hora   : ${formatDateES(v.timestamp)}`,
      `ID interno     : ${v.id}`,
      '================================================',
      '',
    ].join('\r\n');
    atomicWriteFile(filePath, content);
  });

  // Remove orphaned individual files (e.g., if admin deleted a vote)
  for (const file of existingFiles) {
    if (file.endsWith('.txt') && !expectedFiles.has(file)) {
      try {
        fs.unlinkSync(path.join(INDIVIDUAL_DIR, file));
      } catch (_) {}
    }
  }
}

function normalizeText(str) {
  return String(str || '')
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function toSpanishTitleCase(str) {
  const words = str.trim().replace(/\s+/g, ' ').split(' ');
  return words
    .map((word, index) => {
      const lower = word.toLocaleLowerCase('es-ES');
      if (index > 0 && NAME_PARTICLES.has(lower)) {
        return lower;
      }
      return lower
        .split('-')
        .map((part) => (part ? part[0].toLocaleUpperCase('es-ES') + part.slice(1) : ''))
        .join('-');
    })
    .join(' ');
}

function loadOptionalRoster() {
  if (!fs.existsSync(ROSTER_PATH)) return null;
  try {
    const lines = fs
      .readFileSync(ROSTER_PATH, 'utf8')
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0 && !l.startsWith('#'));
    if (lines.length === 0) return null;
    return lines.map((line) => ({
      original: line,
      normalized: normalizeText(line),
    }));
  } catch (_) {
    return null;
  }
}

function hasVowel(word) {
  return /[aeiouáéíóúüàèìòùäëïöüy]/i.test(word);
}

function hasKeyboardMash(normalizedWord) {
  const patterns = [
    'asdf', 'sdfg', 'dfgh', 'fghj', 'ghjk', 'hjkl',
    'qwer', 'wert', 'erty', 'rtyu', 'tyui', 'yuio', 'uiop',
    'zxcv', 'xcvb', 'cvbn', 'vbnm',
    'abcd', 'bcde', 'cdef', 'wxyz', 'qaz', 'wsx', 'edc',
  ];
  return patterns.some((p) => normalizedWord.includes(p));
}

function validateRealName(rawName) {
  if (typeof rawName !== 'string') {
    return { ok: false, error: 'Debes escribir tu nombre y apellidos reales.' };
  }

  const cleaned = rawName.trim().replace(/\s+/g, ' ');
  if (cleaned.length < 5) {
    return { ok: false, error: 'Escribe tu nombre y al menos un apellido (mínimo 5 caracteres).' };
  }
  if (cleaned.length > 70) {
    return { ok: false, error: 'El nombre es demasiado largo (máximo 70 caracteres).' };
  }

  // Only Unicode letters, spaces, hyphens, and apostrophes
  if (!/^[\p{L}\s'-]+$/u.test(cleaned)) {
    return {
      ok: false,
      error: 'El nombre solo puede contener letras y espacios (sin números, emojis ni símbolos).',
    };
  }

  const words = cleaned.split(' ').filter(Boolean);
  if (words.length < 2) {
    return {
      ok: false,
      error: 'Debes poner tu nombre y al menos un apellido real (ejemplo: Laura García).',
    };
  }
  if (words.length > 6) {
    return { ok: false, error: 'Introduce solo tu nombre y apellidos (máximo 6 palabras).' };
  }

  const normalizedFull = normalizeText(cleaned);
  if (BLOCKED_PHRASES.has(normalizedFull)) {
    return { ok: false, error: 'Ese nombre no parece real. Por favor, escribe tu nombre y apellidos verdaderos.' };
  }

  const normalizedWords = words.map((w) => normalizeText(w));
  const substantiveWords = [];

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const nw = normalizedWords[i];

    if (/^[-']|[-']$/.test(w) || /--/.test(w) || /''/.test(w)) {
      return { ok: false, error: 'Formato de nombre no válido. Revísalo y vuelve a intentarlo.' };
    }

    if (BLOCKED_WORDS.has(nw)) {
      return {
        ok: false,
        error: `La palabra "${w}" no parece un nombre real. Escribe tu nombre y apellidos reales.`,
      };
    }

    if (/(.)\1\1/.test(nw)) {
      return { ok: false, error: 'No se permiten letras repetidas sin sentido. Escribe tu nombre real.' };
    }

    if (hasKeyboardMash(nw)) {
      return { ok: false, error: 'El texto introducido no parece un nombre real. Escribe tu nombre y apellidos.' };
    }

    const isParticle = i > 0 && NAME_PARTICLES.has(nw);
    if (!isParticle) {
      if (nw.length < 2) {
        return {
          ok: false,
          error: 'No pongas iniciales sueltas: escribe tu nombre y apellido completos.',
        };
      }
      if (!hasVowel(w)) {
        return {
          ok: false,
          error: `"${w}" no parece un nombre o apellido real. Escribe tu nombre completo.`,
        };
      }
      if (nw.length >= 6 && new Set(nw.split('')).size <= 2) {
        return {
          ok: false,
          error: 'El nombre introducido no parece real. Escribe tu nombre y apellidos verdaderos.',
        };
      }
      substantiveWords.push(nw);
    }
  }

  if (substantiveWords.length < 2) {
    return {
      ok: false,
      error: 'Debes escribir tu nombre y al menos un apellido completo.',
    };
  }

  // Prevent repeated identical words like "Pedro Pedro"
  if (substantiveWords.length === 2 && substantiveWords[0] === substantiveWords[1]) {
    return {
      ok: false,
      error: 'Has repetido la misma palabra. Escribe tu nombre y tu apellido real.',
    };
  }

  // Optional strict class roster check if lista_clase.txt has entries
  const roster = loadOptionalRoster();
  if (roster) {
    const match = roster.find((r) => r.normalized === normalizedFull);
    if (!match) {
      return {
        ok: false,
        error: 'Tu nombre no coincide con la lista oficial de la clase. Escríbelo tal como aparece en lista.',
      };
    }
    return {
      ok: true,
      displayName: match.original,
      normalizedName: match.normalized,
    };
  }

  return {
    ok: true,
    displayName: toSpanishTitleCase(cleaned),
    normalizedName: normalizedFull,
  };
}

// Signed device cookie helpers
function signToken(token) {
  const sig = crypto.createHmac('sha256', SERVER_SECRET).update(token).digest('hex').slice(0, 24);
  return `${token}.${sig}`;
}

function verifySignedToken(signedValue) {
  if (!signedValue || typeof signedValue !== 'string') return null;
  const parts = signedValue.split('.');
  if (parts.length !== 2) return null;
  const [token, sig] = parts;
  if (!/^[a-f0-9]{24,64}$/.test(token)) return null;
  const expected = crypto.createHmac('sha256', SERVER_SECRET).update(token).digest('hex').slice(0, 24);
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expBuf)) return null;
  return token;
}

function parseCookies(req) {
  const header = req.headers.cookie || '';
  const cookies = {};
  header.split(';').forEach((pair) => {
    const idx = pair.indexOf('=');
    if (idx === -1) return;
    const key = pair.slice(0, idx).trim();
    const val = pair.slice(idx + 1).trim();
    if (key) {
      try {
        cookies[key] = decodeURIComponent(val);
      } catch (_) {
        cookies[key] = val;
      }
    }
  });
  return cookies;
}

function ensureDeviceCookie(req, res) {
  const cookies = parseCookies(req);
  const existing = verifySignedToken(cookies[COOKIE_NAME]);
  if (existing) {
    return existing;
  }
  const freshToken = crypto.randomBytes(16).toString('hex');
  const signed = signToken(freshToken);
  const isHttps =
    req.headers['x-forwarded-proto'] === 'https' ||
    Boolean(req.socket && req.socket.encrypted);
  const parts = [
    `${COOKIE_NAME}=${encodeURIComponent(signed)}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    'Max-Age=2592000', // 30 days
  ];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
  return freshToken;
}

function getClientIp(req) {
  const cfIp = req.headers['cf-connecting-ip'];
  if (typeof cfIp === 'string' && cfIp.trim()) return cfIp.trim();
  const xff = req.headers['x-forwarded-for'];
  if (typeof xff === 'string' && xff.trim()) {
    return xff.split(',')[0].trim();
  }
  const xReal = req.headers['x-real-ip'];
  if (typeof xReal === 'string' && xReal.trim()) return xReal.trim();
  return (req.socket && req.socket.remoteAddress) || 'unknown';
}

function isLocalAdminRequest(req) {
  // Never allow admin if request came through a reverse proxy / public tunnel
  if (
    req.headers['x-forwarded-for'] ||
    req.headers['x-forwarded-host'] ||
    req.headers['cf-connecting-ip'] ||
    req.headers['x-real-ip']
  ) {
    return false;
  }
  const remote = (req.socket && req.socket.remoteAddress) || '';
  return remote === '127.0.0.1' || remote === '::1' || remote === '::ffff:127.0.0.1';
}

function safeEqualStrings(a, b) {
  const bufA = Buffer.from(String(a), 'utf8');
  const bufB = Buffer.from(String(b), 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

function getExpectedAdminCookieValue() {
  return crypto
    .createHmac('sha256', SERVER_SECRET)
    .update(`admin:${ADMIN_PASSWORD}`)
    .digest('hex');
}

function isAuthorizedAdmin(req) {
  if (isLocalAdminRequest(req)) {
    return true;
  }
  if (!ADMIN_PASSWORD) {
    return false;
  }
  const cookies = parseCookies(req);
  const adminCookie = cookies[ADMIN_COOKIE_NAME];
  if (adminCookie && safeEqualStrings(adminCookie, getExpectedAdminCookieValue())) {
    return true;
  }
  const headerPass = req.headers['x-admin-password'];
  if (typeof headerPass === 'string' && safeEqualStrings(headerPass, ADMIN_PASSWORD)) {
    return true;
  }
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (safeEqualStrings(token, ADMIN_PASSWORD)) {
      return true;
    }
  }
  return false;
}

function setAdminSessionCookie(req, res, clear = false) {
  const isHttps =
    req.headers['x-forwarded-proto'] === 'https' ||
    Boolean(req.socket && req.socket.encrypted);
  const parts = [
    `${ADMIN_COOKIE_NAME}=${clear ? '' : getExpectedAdminCookieValue()}`,
    'Path=/',
    'HttpOnly',
    'SameSite=Lax',
    clear ? 'Max-Age=0' : 'Max-Age=604800', // 7 days
  ];
  if (isHttps) parts.push('Secure');
  res.setHeader('Set-Cookie', parts.join('; '));
}

async function postToDiscordWebhook(payload) {
  if (!DISCORD_WEBHOOK_URL) {
    return { sent: false, reason: 'not_configured' };
  }
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 6000);
  try {
    const response = await fetch(DISCORD_WEBHOOK_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      console.error(`[DISCORD] Error ${response.status}: ${errText.slice(0, 200)}`);
      return { sent: false, status: response.status, error: errText.slice(0, 200) };
    }
    return { sent: true };
  } catch (err) {
    console.error('[DISCORD] No se pudo enviar notificación:', err.message);
    return { sent: false, error: err.message };
  } finally {
    clearTimeout(timeout);
  }
}

function formatTallyLines(summary) {
  return [
    ...summary.options.map((opt) => `• **${opt.label}**: **${opt.count}** voto(s) (${opt.percentage}%)`),
    `• **Total**: **${summary.total}** voto(s)`,
  ].join('\n');
}

async function notifyDiscordNewVote(voteRecord, currentState, alerts = []) {
  const summary = computeSummary(currentState);
  const color = alerts.length > 0 ? 0xf59e0b : (voteRecord.optionId === 'viernes-18' ? 0x2563eb : 0x059669);
  const devId = voteRecord.deviceId || formatDeviceId(voteRecord.hwFingerprint || voteRecord.fingerprint);
  const devSummary = voteRecord.deviceLabel
    ? `\`${devId}\` • ${voteRecord.deviceLabel}`
    : `\`${devId}\``;
  const fields = [
    { name: '👤 Alumno', value: voteRecord.name, inline: true },
    { name: '📅 Día elegido', value: `**${voteRecord.optionLabel}**`, inline: true },
    { name: '📱 Dispositivo', value: devSummary, inline: false },
    { name: '📊 Recuento actualizado', value: formatTallyLines(summary), inline: false },
  ];
  if (alerts.length > 0) {
    fields.push({ name: '⚠️ Posible duplicado', value: alerts.join('\n'), inline: false });
  }
  const payload = {
    username: 'Votación Examen de Pablo',
    embeds: [
      {
        title: `🗳️ Nuevo voto registrado (#${summary.total})`,
        color,
        fields,
        footer: { text: `ID: ${voteRecord.id} • IP: ${voteRecord.ip || '—'} • ${formatDateES(voteRecord.timestamp)}` },
        timestamp: voteRecord.timestamp,
      },
    ],
  };
  return postToDiscordWebhook(payload);
}

async function notifyDiscordSummary(currentState) {
  const summary = computeSummary(currentState);
  const voterLines = currentState.votes.map(
    (v, idx) => `${idx + 1}. **${v.name}** → ${v.optionLabel}`
  );
  let votersText = voterLines.length > 0 ? voterLines.join('\n') : '*(Todavía no hay votos registrados)*';
  if (votersText.length > 3200) {
    votersText = `${votersText.slice(0, 3150)}\n… *(lista recortada por límite de Discord)*`;
  }
  const payload = {
    username: 'Votación Examen de Pablo',
    embeds: [
      {
        title: '📋 Resumen completo · Examen de Pablo',
        description: `${formatTallyLines(summary)}\n\n**Listado de votos:**\n${votersText}`,
        color: 0x4f46e5,
        footer: { text: `Actualizado: ${formatDateES(new Date().toISOString())}` },
        timestamp: new Date().toISOString(),
      },
    ],
  };
  return postToDiscordWebhook(payload);
}

function formatDeviceId(hash) {
  if (!hash || typeof hash !== 'string') return 'DEV-DESCONOCIDO';
  return `DEV-${hash.slice(0, 8).toUpperCase()}`;
}

function findExistingDeviceVote({ deviceToken, fingerprint, hwFingerprint, ip, storedVoteId }) {
  // 1. Exact HttpOnly cookie match (strongest, 100% same browser/device)
  if (deviceToken) {
    const byCookie = state.votes.find((v) => v.deviceToken && v.deviceToken === deviceToken);
    if (byCookie) return { vote: byCookie, reason: 'cookie' };
  }

  // 2. Stored vote ID from localStorage / Cache API / IndexedDB still present in active votes
  if (storedVoteId && typeof storedVoteId === 'string') {
    const byId = state.votes.find((v) => v.id === storedVoteId);
    if (byId) return { vote: byId, reason: 'local_storage' };
  }

  // 3. Exact device fingerprint match (catches Incognito, clearing cookies, AND Wi-Fi <-> 4G IP switch)
  if (state.settings.strictDeviceFingerprint && fingerprint && typeof fingerprint === 'string' && fingerprint.length >= 16) {
    const byFp = state.votes.find((v) => v.fingerprint && v.fingerprint === fingerprint);
    if (byFp) return { vote: byFp, reason: 'fingerprint' };
  }

  // 4. High-entropy hardware fingerprint match (Audio DSP + GPU + Phone Model + Screen — catches switching browsers even across IP changes)
  if (
    state.settings.strictDeviceFingerprint &&
    hwFingerprint &&
    typeof hwFingerprint === 'string' &&
    hwFingerprint.length >= 16
  ) {
    const byHw = state.votes.find((v) => v.hwFingerprint && v.hwFingerprint === hwFingerprint);
    if (byHw) return { vote: byHw, reason: 'hardware' };
  }

  // 5. Optional strict IP lock (useful when voting from home, off by default for shared school Wi-Fi)
  if (state.settings.blockSameIp && ip && ip !== 'unknown' && ip !== 'previo') {
    const byIp = state.votes.find((v) => v.ip && v.ip === ip);
    if (byIp) return { vote: byIp, reason: 'ip' };
  }

  return null;
}

function readJsonBody(req, maxBytes = 16 * 1024) {
  return new Promise((resolve, reject) => {
    let total = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('BODY_TOO_LARGE'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      const raw = Buffer.concat(chunks).toString('utf8');
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch (_) {
        reject(new Error('INVALID_JSON'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  const body = Buffer.from(JSON.stringify(payload), 'utf8');
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
};

function serveStaticFile(res, filePath) {
  if (!fs.existsSync(filePath)) {
    const msg = Buffer.from('Archivo no encontrado', 'utf8');
    res.writeHead(404, {
      'Content-Type': 'text/plain; charset=utf-8',
      'Content-Length': msg.length,
    });
    res.end(msg);
    return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';
  const content = fs.readFileSync(filePath);
  res.writeHead(200, {
    'Content-Type': mime,
    'Content-Length': content.length,
    'Cache-Control': 'no-cache',
  });
  res.end(content);
}

function buildPublicPollPayload(existingMatch) {
  const summary = computeSummary(state);
  const roster = loadOptionalRoster();
  return {
    pollTitle: state.pollTitle,
    options: summary.options,
    totalVotes: summary.total,
    rosterActive: Boolean(roster),
    alreadyVoted: Boolean(existingMatch),
    myVote: existingMatch
      ? {
          id: existingMatch.vote.id,
          name: existingMatch.vote.name,
          optionId: existingMatch.vote.optionId,
          optionLabel: existingMatch.vote.optionLabel,
          timestamp: existingMatch.vote.timestamp,
        }
      : null,
    voters: state.settings.showVoterNamesPublicly
      ? state.votes.map((v) => ({
          id: v.id,
          name: v.name,
          optionId: v.optionId,
          optionLabel: v.optionLabel,
          timestamp: v.timestamp,
        }))
      : [],
  };
}

async function handleRequest(req, res) {
  const url = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = url.pathname;
  const method = req.method;

  // Basic security headers + Client Hints for better device model identification
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'same-origin');
  res.setHeader('Accept-CH', 'Sec-CH-UA-Model, Sec-CH-UA-Platform, Sec-CH-UA-Platform-Version, Sec-CH-UA-Arch');

  try {
    // Public poll API: status & results
    if (pathname === '/api/status' && method === 'GET') {
      const deviceToken = ensureDeviceCookie(req, res);
      const fingerprint = url.searchParams.get('fp') || '';
      const hwFingerprint = url.searchParams.get('hw') || '';
      const storedVoteId = url.searchParams.get('vid') || '';
      const ip = getClientIp(req);
      const existing = findExistingDeviceVote({ deviceToken, fingerprint, hwFingerprint, ip, storedVoteId });
      const payload = buildPublicPollPayload(existing);
      if (storedVoteId && !existing) {
        payload.clearLocalReceipt = true;
      }
      return sendJson(res, 200, payload);
    }

    // Public poll API: cast vote
    if (pathname === '/api/vote' && method === 'POST') {
      const deviceToken = ensureDeviceCookie(req, res);
      const ip = getClientIp(req);
      const body = await readJsonBody(req);

      const fingerprint = typeof body.fingerprint === 'string' ? body.fingerprint.trim().slice(0, 128) : '';
      const hwFingerprint = typeof body.hwFingerprint === 'string' ? body.hwFingerprint.trim().slice(0, 128) : '';
      const clientDeviceLabel = typeof body.deviceLabel === 'string' ? body.deviceLabel.trim().slice(0, 120) : '';
      const headerModel = String(req.headers['sec-ch-ua-model'] || '').replace(/^"|"$/g, '').trim();
      const deviceLabel = clientDeviceLabel || headerModel || '';
      const storedVoteId = typeof body.storedVoteId === 'string' ? body.storedVoteId.trim().slice(0, 64) : '';
      const optionId = typeof body.optionId === 'string' ? body.optionId.trim() : '';
      const rawName = typeof body.name === 'string' ? body.name : '';

      // 1. Check if this device already voted
      const existingDevice = findExistingDeviceVote({ deviceToken, fingerprint, hwFingerprint, ip, storedVoteId });
      if (existingDevice) {
        return sendJson(res, 409, {
          ok: false,
          code: 'ALREADY_VOTED_DEVICE',
          error: 'Este dispositivo ya ha registrado un voto y no puede volver a votar.',
          myVote: {
            id: existingDevice.vote.id,
            name: existingDevice.vote.name,
            optionId: existingDevice.vote.optionId,
            optionLabel: existingDevice.vote.optionLabel,
            timestamp: existingDevice.vote.timestamp,
          },
        });
      }

      // 2. Validate option
      const option = OPTION_MAP.get(optionId);
      if (!option) {
        return sendJson(res, 400, {
          ok: false,
          code: 'INVALID_OPTION',
          error: 'Debes elegir una de las dos opciones válidas.',
        });
      }

      // 3. Validate real name
      const nameCheck = validateRealName(rawName);
      if (!nameCheck.ok) {
        return sendJson(res, 400, {
          ok: false,
          code: 'INVALID_NAME',
          error: nameCheck.error,
        });
      }

      // 4. Check duplicate person name
      const duplicateName = state.votes.find((v) => v.normalizedName === nameCheck.normalizedName);
      if (duplicateName) {
        return sendJson(res, 409, {
          ok: false,
          code: 'ALREADY_VOTED_NAME',
          error: `Ya existe un voto registrado a nombre de "${duplicateName.name}". Cada alumno solo puede votar una vez.`,
        });
      }

      // 4b. Block same IP + same first name (catches someone voting again from another browser with a fake surname like "Julio Maxibom")
      const newFirstName = nameCheck.normalizedName.split(' ')[0];
      if (ip && ip !== 'unknown' && ip !== 'previo') {
        const sameIpAndFirst = state.votes.find(
          (v) => v.ip === ip && v.normalizedName && v.normalizedName.split(' ')[0] === newFirstName
        );
        if (sameIpAndFirst) {
          return sendJson(res, 409, {
            ok: false,
            code: 'ALREADY_VOTED_DEVICE',
            error: `Ya hay un voto desde tu conexión a nombre de "${sameIpAndFirst.name}". No puedes votar dos veces cambiando el apellido.`,
          });
        }
      }

      // Compute soft duplicate alerts for Discord audit
      const discordAlerts = [];
      const sameIpVote =
        ip && ip !== 'unknown' && ip !== 'previo'
          ? state.votes.find((v) => v.ip === ip)
          : null;
      if (sameIpVote) {
        discordAlerts.push(`Misma IP que **${sameIpVote.name}** (${ip})`);
      }
      const sameFirstVote = state.votes.find(
        (v) => v.normalizedName && v.normalizedName.split(' ')[0] === newFirstName
      );
      if (sameFirstVote) {
        discordAlerts.push(`Mismo nombre de pila que **${sameFirstVote.name}**`);
      }

      // 5. Save vote immediately to memory + respuestas/ folder
      const voteRecord = {
        id: crypto.randomBytes(6).toString('hex'),
        name: nameCheck.displayName,
        normalizedName: nameCheck.normalizedName,
        optionId: option.id,
        optionLabel: option.label,
        timestamp: new Date().toISOString(),
        deviceToken,
        deviceId: formatDeviceId(hwFingerprint || fingerprint),
        deviceLabel: deviceLabel || null,
        fingerprint: fingerprint || null,
        hwFingerprint: hwFingerprint || null,
        ip,
        userAgent: String(req.headers['user-agent'] || '').slice(0, 220),
      };

      state.votes.push(voteRecord);
      saveAllOutputs(state);

      console.log(
        `[NUEVO VOTO] ${formatDateES(voteRecord.timestamp)} | ${voteRecord.name} -> ${voteRecord.optionLabel}`
      );

      // Notify Discord without blocking or failing the vote if Discord has a hiccup
      notifyDiscordNewVote(voteRecord, state, discordAlerts).catch((err) => {
        console.error('[DISCORD] Error inesperado:', err.message);
      });

      return sendJson(res, 201, {
        ok: true,
        message: '¡Voto registrado correctamente!',
        ...buildPublicPollPayload({ vote: voteRecord, reason: 'new' }),
      });
    }

    // Health check endpoint for cloud hosting
    if (pathname === '/health' && method === 'GET') {
      return sendJson(res, 200, { ok: true, totalVotes: state.votes.length });
    }

    // Admin login / logout endpoints
    if (pathname === '/api/admin/login' && method === 'POST') {
      if (isLocalAdminRequest(req)) {
        return sendJson(res, 200, { ok: true, mode: 'local' });
      }
      if (!ADMIN_PASSWORD) {
        return sendJson(res, 403, {
          ok: false,
          error: 'El acceso remoto al panel no está activado (falta configurar ADMIN_PASSWORD en el servidor).',
        });
      }
      const body = await readJsonBody(req);
      const password = typeof body.password === 'string' ? body.password : '';
      if (!safeEqualStrings(password, ADMIN_PASSWORD)) {
        return sendJson(res, 401, { ok: false, error: 'Contraseña incorrecta.' });
      }
      setAdminSessionCookie(req, res, false);
      return sendJson(res, 200, { ok: true });
    }

    if (pathname === '/api/admin/logout' && method === 'POST') {
      setAdminSessionCookie(req, res, true);
      return sendJson(res, 200, { ok: true });
    }

    // Admin Panel (local automatically, or password-protected when hosted online)
    if (pathname === '/admin' && method === 'GET') {
      if (!isLocalAdminRequest(req) && !ADMIN_PASSWORD) {
        res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end('Acceso denegado. El panel de administración solo está disponible desde localhost o configurando ADMIN_PASSWORD.');
        return;
      }
      return serveStaticFile(res, path.join(PUBLIC_DIR, 'admin.html'));
    }

    if (pathname.startsWith('/api/admin/')) {
      if (!isAuthorizedAdmin(req)) {
        return sendJson(res, 401, {
          ok: false,
          authRequired: true,
          error: 'Necesitas iniciar sesión como administrador.',
        });
      }

      if (pathname === '/api/admin/data' && method === 'GET') {
        const summary = computeSummary(state);
        const roster = loadOptionalRoster();
        return sendJson(res, 200, {
          pollTitle: state.pollTitle,
          responsesFolder: RESPONSES_DIR,
          rosterActive: Boolean(roster),
          rosterNames: roster ? roster.map((r) => r.original) : [],
          discordConfigured: Boolean(DISCORD_WEBHOOK_URL),
          isRemoteAdmin: !isLocalAdminRequest(req),
          settings: state.settings,
          summary,
          votes: state.votes,
        });
      }

      if (pathname === '/api/admin/roster' && method === 'POST') {
        const body = await readJsonBody(req, 64 * 1024);
        const rawText = typeof body.text === 'string' ? body.text : '';
        const cleanedLines = rawText
          .split(/\r?\n/)
          .map((l) => l.trim().replace(/\s+/g, ' '))
          .filter((l) => l.length > 0 && !l.startsWith('#'));
        const content = cleanedLines.length > 0
          ? '# Lista oficial de clase (editada desde /admin)\n' + cleanedLines.join('\n') + '\n'
          : '# Lista vacía (puede votar cualquier nombre real)\n';
        atomicWriteFile(ROSTER_PATH, content);
        return sendJson(res, 200, {
          ok: true,
          rosterActive: cleanedLines.length > 0,
          count: cleanedLines.length,
        });
      }

      if (pathname === '/api/admin/discord-summary' && method === 'POST') {
        if (!DISCORD_WEBHOOK_URL) {
          return sendJson(res, 400, {
            ok: false,
            error: 'No hay ningún webhook de Discord configurado (DISCORD_WEBHOOK_URL).',
          });
        }
        const result = await notifyDiscordSummary(state);
        if (!result.sent) {
          return sendJson(res, 502, {
            ok: false,
            error: `No se pudo enviar el resumen a Discord: ${result.error || result.status || 'error de red'}`,
          });
        }
        return sendJson(res, 200, { ok: true, message: 'Resumen enviado a Discord correctamente.' });
      }

      if (pathname === '/api/admin/settings' && method === 'POST') {
        const body = await readJsonBody(req);
        if (typeof body.strictDeviceFingerprint === 'boolean') {
          state.settings.strictDeviceFingerprint = body.strictDeviceFingerprint;
        }
        if (typeof body.blockSameIp === 'boolean') {
          state.settings.blockSameIp = body.blockSameIp;
        }
        if (typeof body.showVoterNamesPublicly === 'boolean') {
          state.settings.showVoterNamesPublicly = body.showVoterNamesPublicly;
        }
        saveAllOutputs(state);
        return sendJson(res, 200, { ok: true, settings: state.settings });
      }

      if (pathname.startsWith('/api/admin/votes/') && method === 'DELETE') {
        const voteId = pathname.slice('/api/admin/votes/'.length).trim();
        const removed = state.votes.find((v) => v.id === voteId);
        if (!removed) {
          return sendJson(res, 404, { ok: false, error: 'Voto no encontrado.' });
        }
        state.votes = state.votes.filter((v) => v.id !== voteId);
        saveAllOutputs(state);
        console.log(`[ADMIN] Voto eliminado: ${voteId} (${removed.name})`);
        return sendJson(res, 200, { ok: true });
      }

      if (pathname === '/api/admin/export/csv' && method === 'GET') {
        saveAllOutputs(state);
        const csv = fs.readFileSync(VOTES_CSV_PATH);
        res.writeHead(200, {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': 'attachment; filename="votos_examen_pablo.csv"',
        });
        return res.end(csv);
      }

      return sendJson(res, 404, { ok: false, error: 'Ruta de administración no encontrada.' });
    }

    // Static public pages
    if (pathname === '/' && method === 'GET') {
      ensureDeviceCookie(req, res);
      return serveStaticFile(res, path.join(PUBLIC_DIR, 'index.html'));
    }

    if (method === 'GET') {
      const safePath = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
      const fullPath = path.join(PUBLIC_DIR, safePath);
      if (fullPath.startsWith(PUBLIC_DIR) && fs.existsSync(fullPath) && fs.statSync(fullPath).isFile()) {
        // Prevent serving admin.html via direct static path
        if (path.basename(fullPath) === 'admin.html') {
          res.writeHead(403, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Acceso denegado');
          return;
        }
        return serveStaticFile(res, fullPath);
      }
    }

    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Página no encontrada');
  } catch (err) {
    if (err.message === 'INVALID_JSON') {
      return sendJson(res, 400, { ok: false, error: 'Datos inválidos.' });
    }
    if (err.message === 'BODY_TOO_LARGE') {
      return sendJson(res, 413, { ok: false, error: 'Petición demasiado grande.' });
    }
    console.error('Error en servidor:', err);
    return sendJson(res, 500, { ok: false, error: 'Error interno del servidor.' });
  }
}

const server = http.createServer(handleRequest);

if (require.main === module) {
  const onListen = () => {
    saveAllOutputs(state);
    console.log('');
    console.log('===============================================================');
    console.log('  SERVIDOR DE VOTACIÓN ACTIVO - EXAMEN DE PABLO');
    console.log('===============================================================');
    console.log(`  Página de votación (local) : http://localhost:${PORT}`);
    console.log(`  Panel de control (solo tú) : http://localhost:${PORT}/admin`);
    console.log(`  Carpeta de respuestas      : ${RESPONSES_DIR}`);
    console.log(`  Webhook de Discord         : ${DISCORD_WEBHOOK_URL ? 'ACTIVO' : 'No configurado'}`);
    console.log(`  Admin remoto (contraseña)  : ${ADMIN_PASSWORD ? 'ACTIVO' : 'Solo localhost'}`);
    console.log('===============================================================');
    console.log('  Pulsa Ctrl + C para detener el servidor cuando termine.');
    console.log('');
  };
  if (HOST) {
    server.listen(PORT, HOST, onListen);
  } else {
    server.listen(PORT, onListen);
  }
}

module.exports = { handleRequest, validateRealName };

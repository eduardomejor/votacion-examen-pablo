(() => {
  const STORAGE_KEY = 'votacion_examen_pablo_receipt_v1';
  const IDB_NAME = 'VotacionExamenPabloDB';
  const IDB_STORE = 'receipts';
  const CACHE_NAME = 'votacion-examen-pablo-cache-v1';
  const CACHE_KEY = '/__votacion_receipt__';

  const OPTION_LABELS = {
    'viernes-18': 'Viernes 18 de diciembre',
    'lunes-21': 'Lunes 21 de diciembre',
  };

  const els = {
    loadingCard: document.getElementById('loadingCard'),
    voteCard: document.getElementById('voteCard'),
    votedCard: document.getElementById('votedCard'),
    resultsCard: document.getElementById('resultsCard'),
    voteForm: document.getElementById('voteForm'),
    voterName: document.getElementById('voterName'),
    rosterNotice: document.getElementById('rosterNotice'),
    formError: document.getElementById('formError'),
    submitBtn: document.getElementById('submitBtn'),
    receiptName: document.getElementById('receiptName'),
    receiptOption: document.getElementById('receiptOption'),
    receiptTime: document.getElementById('receiptTime'),
    totalVotesText: document.getElementById('totalVotesText'),
    barsContainer: document.getElementById('barsContainer'),
    votersSection: document.getElementById('votersSection'),
    votersList: document.getElementById('votersList'),
    emptyVoters: document.getElementById('emptyVoters'),
    refreshBtn: document.getElementById('refreshBtn'),
    confirmModal: document.getElementById('confirmModal'),
    confirmName: document.getElementById('confirmName'),
    confirmOption: document.getElementById('confirmOption'),
    cancelConfirmBtn: document.getElementById('cancelConfirmBtn'),
    acceptConfirmBtn: document.getElementById('acceptConfirmBtn'),
  };

  let deviceFingerprint = '';
  let hardwareFingerprint = '';
  let deviceLabel = '';
  let pendingSubmission = null;
  let refreshTimer = null;

  // IndexedDB helpers (secondary persistence layer alongside localStorage + HttpOnly cookie)
  function openIdb() {
    return new Promise((resolve) => {
      if (!window.indexedDB) return resolve(null);
      try {
        const req = indexedDB.open(IDB_NAME, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(IDB_STORE)) {
            db.createObjectStore(IDB_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch (_) {
        resolve(null);
      }
    });
  }

  async function saveLocalReceipt(receipt) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(receipt));
    } catch (_) {}

    if (window.caches) {
      try {
        const cache = await caches.open(CACHE_NAME);
        await cache.put(
          CACHE_KEY,
          new Response(JSON.stringify(receipt), {
            headers: { 'Content-Type': 'application/json' },
          })
        );
      } catch (_) {}
    }

    const db = await openIdb();
    if (!db) return;
    try {
      await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).put(receipt, STORAGE_KEY);
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    } catch (_) {}
  }

  async function clearLocalReceipt() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch (_) {}

    if (window.caches) {
      try {
        await caches.delete(CACHE_NAME);
      } catch (_) {}
    }

    const db = await openIdb();
    if (!db) return;
    try {
      await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readwrite');
        tx.objectStore(IDB_STORE).delete(STORAGE_KEY);
        tx.oncomplete = resolve;
        tx.onerror = resolve;
      });
    } catch (_) {}
  }

  async function loadLocalReceipt() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.id) return parsed;
      }
    } catch (_) {}

    if (window.caches) {
      try {
        const cache = await caches.open(CACHE_NAME);
        const res = await cache.match(CACHE_KEY);
        if (res) {
          const parsed = await res.json();
          if (parsed && parsed.id) return parsed;
        }
      } catch (_) {}
    }

    const db = await openIdb();
    if (!db) return null;
    try {
      return await new Promise((resolve) => {
        const tx = db.transaction(IDB_STORE, 'readonly');
        const req = tx.objectStore(IDB_STORE).get(STORAGE_KEY);
        req.onsuccess = () => resolve(req.result && req.result.id ? req.result : null);
        req.onerror = () => resolve(null);
      });
    } catch (_) {
      return null;
    }
  }

  // Lightweight browser fingerprint (hashed via SHA-256 or fallback FNV-1a)
  function getCanvasSignature() {
    try {
      const canvas = document.createElement('canvas');
      canvas.width = 220;
      canvas.height = 44;
      const ctx = canvas.getContext('2d');
      if (!ctx) return 'no-canvas';
      ctx.textBaseline = 'top';
      ctx.font = '15px Arial, sans-serif';
      ctx.fillStyle = '#f60';
      ctx.fillRect(10, 4, 80, 18);
      ctx.fillStyle = '#069';
      ctx.fillText('ExamenPablo-2026!', 4, 14);
      ctx.fillStyle = 'rgba(102, 204, 0, 0.7)';
      ctx.fillText('VotacionClase', 12, 24);
      return canvas.toDataURL().slice(-120);
    } catch (_) {
      return 'err-canvas';
    }
  }

  function getWebglDetails() {
    try {
      const canvas = document.createElement('canvas');
      const gl = canvas.getContext('webgl') || canvas.getContext('experimental-webgl');
      if (!gl) return { renderer: 'no-webgl', extended: 'no-webgl', shortGpu: '' };
      const dbg = gl.getExtension('WEBGL_debug_renderer_info');
      const vendor = dbg ? String(gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) || '') : '';
      const renderer = dbg ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '') : 'webgl-basic';
      const maxTex = gl.getParameter(gl.MAX_TEXTURE_SIZE) || 0;
      const maxRb = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) || 0;
      const maxAttr = gl.getParameter(gl.MAX_VERTEX_ATTRIBS) || 0;
      const extCount = (gl.getSupportedExtensions() || []).length;
      const cleanGpu = renderer
        .replace(/^ANGLE\s*\([^,]+,\s*/i, '')
        .replace(/,\s*OpenGL.*$/i, '')
        .replace(/\)$/, '')
        .trim()
        .slice(0, 42);
      return {
        renderer: dbg ? `${vendor}|${renderer}` : 'webgl-basic',
        extended: `${vendor}|${renderer}|${maxTex}|${maxRb}|${maxAttr}|${extCount}`,
        shortGpu: cleanGpu,
      };
    } catch (_) {
      return { renderer: 'err-webgl', extended: 'err-webgl', shortGpu: '' };
    }
  }

  function getWebglRenderer() {
    return getWebglDetails().renderer;
  }

  async function getAudioFingerprint() {
    try {
      const AudioCtx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      if (!AudioCtx) return 'no-audio';
      const ctx = new AudioCtx(1, 4410, 44100);
      const osc = ctx.createOscillator();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(10000, ctx.currentTime);
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.setValueAtTime(-50, ctx.currentTime);
      comp.knee.setValueAtTime(40, ctx.currentTime);
      comp.ratio.setValueAtTime(12, ctx.currentTime);
      comp.attack.setValueAtTime(0, ctx.currentTime);
      comp.release.setValueAtTime(0.25, ctx.currentTime);
      osc.connect(comp);
      comp.connect(ctx.destination);
      osc.start(0);
      const rendered = await Promise.race([
        ctx.startRendering(),
        new Promise((resolve) => setTimeout(() => resolve(null), 800)),
      ]);
      if (!rendered) return 'audio-timeout';
      const data = rendered.getChannelData(0);
      let sum = 0;
      for (let i = 450; i < Math.min(data.length, 4400); i++) {
        sum += Math.abs(data[i]);
      }
      return sum.toFixed(6);
    } catch (_) {
      return 'err-audio';
    }
  }

  async function getHighEntropyDeviceInfo() {
    let model = '';
    let platform = '';
    let platformVersion = '';
    let architecture = '';
    try {
      if (navigator.userAgentData && typeof navigator.userAgentData.getHighEntropyValues === 'function') {
        const hints = await navigator.userAgentData.getHighEntropyValues([
          'model',
          'platform',
          'platformVersion',
          'architecture',
        ]);
        model = String(hints.model || '').trim();
        platform = String(hints.platform || '').trim();
        platformVersion = String(hints.platformVersion || '').trim();
        architecture = String(hints.architecture || '').trim();
      }
    } catch (_) {}

    const ua = navigator.userAgent || '';
    if (!platform) {
      if (/iPhone/i.test(ua)) platform = 'iPhone';
      else if (/iPad/i.test(ua)) platform = 'iPad';
      else if (/Android/i.test(ua)) platform = 'Android';
      else if (/Windows/i.test(ua)) platform = 'Windows';
      else if (/Mac OS X/i.test(ua)) platform = 'macOS';
      else if (/Linux/i.test(ua)) platform = 'Linux';
      else platform = navigator.platform || 'Desconocido';
    }
    if (!model && /iPhone/i.test(ua)) {
      model = 'iPhone';
    } else if (!model && /iPad/i.test(ua)) {
      model = 'iPad';
    } else if (!model) {
      const m = ua.match(/Android\s[\d.]+;\s*([^;)]+)/i);
      if (m && m[1] && m[1].trim() !== 'K') {
        model = m[1].replace(/\s*Build\/.*$/i, '').trim();
      }
    }

    const gl = getWebglDetails();
    const minDim = Math.min(screen.width || 0, screen.height || 0);
    const maxDim = Math.max(screen.width || 0, screen.height || 0);

    const labelParts = [];
    if (model && model.toLowerCase() !== platform.toLowerCase()) {
      labelParts.push(model);
    }
    labelParts.push(platformVersion ? `${platform} ${platformVersion.split('.')[0]}` : platform);
    labelParts.push(`${minDim}x${maxDim}`);
    if (gl.shortGpu && gl.shortGpu !== 'webgl-basic' && gl.shortGpu !== 'no-webgl') {
      labelParts.push(gl.shortGpu);
    }

    return {
      model,
      platform,
      platformVersion,
      architecture,
      webglExtended: gl.extended,
      label: labelParts.filter(Boolean).join(' · ').slice(0, 120),
    };
  }

  async function hashString(input) {
    if (window.crypto && window.crypto.subtle) {
      try {
        const buf = new TextEncoder().encode(input);
        const digest = await crypto.subtle.digest('SHA-256', buf);
        return Array.from(new Uint8Array(digest))
          .map((b) => b.toString(16).padStart(2, '0'))
          .join('');
      } catch (_) {}
    }
    // Fallback hash for non-HTTPS local IP access
    let h1 = 0xdeadbeef;
    let h2 = 0x41c6ce57;
    for (let i = 0; i < input.length; i++) {
      const ch = input.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761);
      h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (
      (h2 >>> 0).toString(16).padStart(8, '0') +
      (h1 >>> 0).toString(16).padStart(8, '0') +
      input.length.toString(16).padStart(8, '0')
    );
  }

  async function computeFingerprint() {
    const tz = (() => {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      } catch (_) {
        return '';
      }
    })();

    const parts = [
      navigator.userAgent || '',
      navigator.platform || '',
      navigator.language || '',
      (navigator.languages || []).join(','),
      String(navigator.hardwareConcurrency || ''),
      String(navigator.deviceMemory || ''),
      String(navigator.maxTouchPoints || ''),
      `${screen.width}x${screen.height}x${screen.colorDepth}@${window.devicePixelRatio || 1}`,
      tz,
      getWebglRenderer(),
      getCanvasSignature(),
    ];

    return hashString(parts.join('||'));
  }

  // Browser-independent high-entropy hardware fingerprint (Audio DSP + WebGL + Phone Model + Screen + Timezone)
  async function computeHardwareFingerprint(devInfo, audioSig) {
    const tz = (() => {
      try {
        return Intl.DateTimeFormat().resolvedOptions().timeZone || '';
      } catch (_) {
        return '';
      }
    })();

    const minDim = Math.min(screen.width || 0, screen.height || 0);
    const maxDim = Math.max(screen.width || 0, screen.height || 0);

    const parts = [
      devInfo.model || '',
      devInfo.platform || navigator.platform || '',
      devInfo.platformVersion || '',
      devInfo.architecture || '',
      String(navigator.hardwareConcurrency || ''),
      String(navigator.maxTouchPoints || ''),
      `${minDim}x${maxDim}x${screen.colorDepth}@${window.devicePixelRatio || 1}`,
      tz,
      devInfo.webglExtended,
      audioSig,
    ];

    return hashString(parts.join('||'));
  }

  function formatDateTime(iso) {
    if (!iso) return '—';
    try {
      return new Intl.DateTimeFormat('es-ES', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(iso));
    } catch (_) {
      return iso;
    }
  }

  function showError(msg) {
    els.formError.textContent = msg;
    els.formError.classList.remove('hidden');
  }

  function hideError() {
    els.formError.textContent = '';
    els.formError.classList.add('hidden');
    els.voterName.classList.remove('input-error');
  }

  function clientQuickValidateName(raw) {
    const cleaned = raw.trim().replace(/\s+/g, ' ');
    if (cleaned.length < 5) {
      return 'Escribe tu nombre y al menos un apellido real (ej: Laura García).';
    }
    if (!/^[\p{L}\s'-]+$/u.test(cleaned)) {
      return 'Solo se permiten letras y espacios (sin números ni símbolos).';
    }
    const words = cleaned.split(' ').filter(Boolean);
    if (words.length < 2) {
      return 'Debes poner tu nombre y al menos un apellido real.';
    }
    return null;
  }

  function renderReceipt(myVote) {
    els.receiptName.textContent = myVote.name;
    els.receiptOption.textContent = myVote.optionLabel;
    els.receiptOption.className = `receipt-value receipt-pill ${
      myVote.optionId === 'viernes-18' ? 'pill-viernes' : 'pill-lunes'
    }`;
    els.receiptTime.textContent = formatDateTime(myVote.timestamp);
  }

  function renderResults(data) {
    els.resultsCard.classList.remove('hidden');
    const total = data.totalVotes || 0;
    els.totalVotesText.textContent =
      total === 1 ? '1 voto registrado' : `${total} votos registrados`;

    // Progress bars
    els.barsContainer.innerHTML = '';
    (data.options || []).forEach((opt) => {
      const item = document.createElement('div');
      item.className = 'bar-item';

      const top = document.createElement('div');
      top.className = 'bar-top';

      const label = document.createElement('span');
      label.className = 'bar-label';
      label.textContent = opt.label;

      const stats = document.createElement('span');
      stats.className = 'bar-stats';
      const voteWord = opt.count === 1 ? 'voto' : 'votos';
      stats.textContent = `${opt.count} ${voteWord} (${opt.percentage}%)`;

      top.appendChild(label);
      top.appendChild(stats);

      const track = document.createElement('div');
      track.className = 'bar-track';

      const fill = document.createElement('div');
      fill.className = `bar-fill ${opt.id === 'viernes-18' ? 'bar-fill-viernes' : 'bar-fill-lunes'}`;
      fill.style.width = `${opt.percentage}%`;

      track.appendChild(fill);
      item.appendChild(top);
      item.appendChild(track);
      els.barsContainer.appendChild(item);
    });

    // Public list of voters
    const voters = Array.isArray(data.voters) ? data.voters : [];
    els.votersList.innerHTML = '';

    if (voters.length === 0) {
      els.emptyVoters.classList.remove('hidden');
    } else {
      els.emptyVoters.classList.add('hidden');
      // Show most recent first
      [...voters].reverse().forEach((v) => {
        const li = document.createElement('li');
        li.className = 'voter-item';

        const nameSpan = document.createElement('span');
        nameSpan.className = 'voter-name';
        nameSpan.textContent = v.name;

        const choiceSpan = document.createElement('span');
        choiceSpan.className = `voter-choice ${
          v.optionId === 'viernes-18' ? 'pill-viernes' : 'pill-lunes'
        }`;
        choiceSpan.textContent = v.optionLabel;

        li.appendChild(nameSpan);
        li.appendChild(choiceSpan);
        els.votersList.appendChild(li);
      });
    }
  }

  function applyPollState(data) {
    els.loadingCard.classList.add('hidden');

    if (data.rosterActive) {
      els.rosterNotice.classList.remove('hidden');
    } else {
      els.rosterNotice.classList.add('hidden');
    }

    if (data.alreadyVoted && data.myVote) {
      saveLocalReceipt(data.myVote);
      els.voteCard.classList.add('hidden');
      els.votedCard.classList.remove('hidden');
      renderReceipt(data.myVote);
    } else {
      els.votedCard.classList.add('hidden');
      els.voteCard.classList.remove('hidden');
    }

    renderResults(data);
  }

  async function fetchStatus() {
    const localReceipt = await loadLocalReceipt();
    const params = new URLSearchParams();
    if (deviceFingerprint) params.set('fp', deviceFingerprint);
    if (hardwareFingerprint) params.set('hw', hardwareFingerprint);
    if (localReceipt && localReceipt.id) params.set('vid', localReceipt.id);

    const res = await fetch(`/api/status?${params.toString()}`, {
      credentials: 'same-origin',
      cache: 'no-store',
    });
    if (!res.ok) throw new Error('No se pudo conectar con el servidor de votación.');
    const data = await res.json();

    if (data.clearLocalReceipt) {
      await clearLocalReceipt();
    }

    applyPollState(data);
  }

  function openConfirmModal(name, optionId) {
    pendingSubmission = { name, optionId };
    els.confirmName.textContent = name.trim().replace(/\s+/g, ' ');
    els.confirmOption.textContent = OPTION_LABELS[optionId] || optionId;
    els.confirmModal.classList.remove('hidden');
    els.acceptConfirmBtn.focus();
  }

  function closeConfirmModal() {
    els.confirmModal.classList.add('hidden');
    pendingSubmission = null;
  }

  async function submitConfirmedVote() {
    if (!pendingSubmission) return;
    const { name, optionId } = pendingSubmission;

    els.acceptConfirmBtn.disabled = true;
    els.acceptConfirmBtn.textContent = 'Enviando…';

    try {
      const localReceipt = await loadLocalReceipt();
      const res = await fetch('/api/vote', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name,
          optionId,
          fingerprint: deviceFingerprint,
          hwFingerprint: hardwareFingerprint,
          deviceLabel,
          storedVoteId: localReceipt && localReceipt.id ? localReceipt.id : '',
        }),
      });

      const data = await res.json();
      closeConfirmModal();

      if (res.ok && data.ok) {
        hideError();
        if (data.myVote) {
          await saveLocalReceipt(data.myVote);
        }
        applyPollState(data);
        return;
      }

      if (data.code === 'ALREADY_VOTED_DEVICE' && data.myVote) {
        await saveLocalReceipt(data.myVote);
        await fetchStatus();
        return;
      }

      if (data.code === 'INVALID_NAME' || data.code === 'ALREADY_VOTED_NAME') {
        els.voterName.classList.add('input-error');
        els.voterName.focus();
      }
      showError(data.error || 'No se pudo registrar el voto.');
    } catch (_) {
      closeConfirmModal();
      showError('Error de conexión con el servidor. Comprueba que la votación sigue activa.');
    } finally {
      els.acceptConfirmBtn.disabled = false;
      els.acceptConfirmBtn.textContent = 'Confirmar voto';
    }
  }

  els.voteForm.addEventListener('submit', (e) => {
    e.preventDefault();
    hideError();

    const name = els.voterName.value || '';
    const selectedRadio = els.voteForm.querySelector('input[name="optionId"]:checked');

    const nameError = clientQuickValidateName(name);
    if (nameError) {
      els.voterName.classList.add('input-error');
      els.voterName.focus();
      showError(nameError);
      return;
    }

    if (!selectedRadio) {
      showError('Por favor, elige una de las dos fechas para el examen.');
      return;
    }

    openConfirmModal(name, selectedRadio.value);
  });

  els.voterName.addEventListener('input', () => {
    if (!els.formError.classList.contains('hidden')) {
      hideError();
    }
  });

  els.cancelConfirmBtn.addEventListener('click', closeConfirmModal);
  els.acceptConfirmBtn.addEventListener('click', submitConfirmedVote);
  els.confirmModal.addEventListener('click', (e) => {
    if (e.target === els.confirmModal) closeConfirmModal();
  });

  els.refreshBtn.addEventListener('click', async () => {
    els.refreshBtn.disabled = true;
    els.refreshBtn.textContent = 'Actualizando…';
    try {
      await fetchStatus();
    } catch (_) {
    } finally {
      els.refreshBtn.disabled = false;
      els.refreshBtn.textContent = 'Actualizar';
    }
  });

  async function init() {
    const [fp, devInfo, audioSig] = await Promise.all([
      computeFingerprint(),
      getHighEntropyDeviceInfo(),
      getAudioFingerprint(),
    ]);
    deviceFingerprint = fp;
    deviceLabel = devInfo.label || '';
    hardwareFingerprint = await computeHardwareFingerprint(devInfo, audioSig);
    try {
      await fetchStatus();
    } catch (err) {
      els.loadingCard.innerHTML = `<p style="color:#991b1b;font-weight:600;">${err.message}</p>`;
    }

    // Periodic live refresh every 12 seconds
    refreshTimer = setInterval(() => {
      if (document.visibilityState === 'visible') {
        fetchStatus().catch(() => {});
      }
    }, 12000);
  }

  window.addEventListener('beforeunload', () => {
    if (refreshTimer) clearInterval(refreshTimer);
  });

  init();
})();

(function () {
  'use strict';

  let MODELS = [];

  const PRESETS = {
    video: [
      { label: 'Misty Forest Drone', prompt: 'Slow cinematic aerial glide over a quiet misty pine forest at dawn, warm golden light filtering through fog, smooth camera movement' },
      { label: 'Calm Ocean Waves', prompt: 'Macro slow-motion shot of gentle turquoise ocean waves rolling across pale sand at sunset, soft golden reflections, 35mm film grain' },
      { label: 'Animate Portrait', prompt: 'Subtle natural breeze moving hair and soft warm window light shifting slowly across the scene, steady tripod shot' }
    ],
    image: [
      { label: 'Minimalist Poster', prompt: 'Calm editorial poster on warm linen paper reading "ROGAISTUDIO" in refined serif typography, soft sage botanical shadows, studio lighting' },
      { label: 'Architectural Light', prompt: 'Serene minimalist concrete and oak courtyard bathed in afternoon sunlight, quiet reflecting pool, soft shadows, architectural photography' },
      { label: 'Edit Background', prompt: 'Replace the background with a calm sunlit stone terrace overlooking misty hills, preserving natural lighting on the subject' }
    ]
  };

  const state = {
    authenticated: false,
    oauthConfigured: false,
    user: null,
    recentRuns: [],
    section: 'chat',
    mode: 't2v',
    modelId: 'rog-flash-t2v',
    refFile: null,
    refImageName: '',
    isGenerating: false,
    lenis: null,
    showcaseFilter: 'all',
    showcaseQuery: '',
    dropdownQuery: '',
    zeroGpuPaused: false
  };

  let toastTimer = null;

  function escapeHtml(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove('show'), 3000);
  }

  function copyToClipboard(text) {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).catch(() => {});
    }
  }

  // Client-side binary magic-byte validation matching server rules (PNG, JPEG, WebP only; max 10 MB)
  async function validateSelectedImage(file) {
    if (!file) return { ok: false, error: 'No file selected.' };
    if (file.size > 10 * 1024 * 1024) return { ok: false, error: 'Image exceeds the 10 MB limit.' };
    const buf = await file.slice(0, 12).arrayBuffer();
    const b = new Uint8Array(buf);
    const isPng = b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47;
    const isJpg = b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff;
    const isWebp = b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45 && b[10] === 0x42 && b[11] === 0x50;
    if (!isPng && !isJpg && !isWebp) {
      return { ok: false, error: 'Only PNG, JPEG, and WebP images are permitted (SVG/HTML blocked).' };
    }
    return { ok: true };
  }

  async function apiJson(url, options = {}) {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(data.error || 'Request failed (HTTP ' + res.status + ').');
      err.status = res.status;
      throw err;
    }
    return data;
  }

  function isModelVisible(m) {
    if (state.zeroGpuPaused && m.provider === 'hf') return false;
    return true;
  }

  function getModelsForCurrentSelection() {
    return MODELS.filter((m) => isModelVisible(m) && m.section === state.section && m.mode === state.mode);
  }

  function getActiveModel() {
    const list = getModelsForCurrentSelection();
    return list.find((m) => m.id === state.modelId) || list[0] || MODELS[0] || null;
  }

  function scrollToStudio() {
    const target = document.getElementById('studio');
    if (!target) return;
    if (state.lenis && typeof state.lenis.scrollTo === 'function') {
      state.lenis.scrollTo(target, { offset: -70, duration: 1.15 });
    } else {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    setTimeout(() => {
      const input = document.getElementById('promptInput');
      if (input) input.focus({ preventScroll: true });
    }, 650);
  }

  function openModal(id) {
    const el = document.getElementById(id);
    if (!el) return;
    el.classList.add('open');
    if (id === 'creditsModal') renderCreditsModal();
    if (id === 'adminModal') loadAdminDashboard();
  }

  function closeModal(id) {
    const el = document.getElementById(id);
    if (el) el.classList.remove('open');
  }

  function renderAccountUI() {
    const u = state.user;
    const headerCreditsText = document.getElementById('headerCreditsText');
    const headerAdminBtn = document.getElementById('headerAdminBtn');
    const studioCreditsLabel = document.getElementById('studioCreditsLabel');
    const studioAuthLabel = document.getElementById('studioAuthLabel');
    const lockedHeading = document.getElementById('lockedHeading');
    const lockedSubtext = document.getElementById('lockedSubtext');
    const lockedAuthBtn = document.getElementById('lockedAuthBtn');

    if (state.authenticated && u) {
      headerCreditsText.textContent = u.isOwner ? 'Owner • ' + u.creditBalance + ' cr' : u.creditBalance + ' Credits';
      headerAdminBtn.style.display = u.isOwner ? 'inline-flex' : 'none';
      studioCreditsLabel.textContent = u.isOwner ? 'Owner • Unlimited' : u.creditBalance + ' Credits';
      studioAuthLabel.textContent = u.displayName || u.email;
      lockedHeading.textContent = u.isOwner ? 'Owner Studio Ready' : 'Ready to generate';
      lockedSubtext.textContent = 'Signed in as ' + u.email + '. Enter your prompt above and press Generate.';
      lockedAuthBtn.style.display = 'none';
    } else {
      headerCreditsText.textContent = 'Sign in • 200 Free';
      headerAdminBtn.style.display = 'none';
      studioCreditsLabel.textContent = 'Sign in • 200 Free';
      studioAuthLabel.textContent = 'Sign in with Google';
      lockedHeading.textContent = 'Sign in with Google to start generating';
      lockedSubtext.textContent = 'First-time Google accounts receive 200 free starter credits once. Enter your prompt above and click Generate.';
      lockedAuthBtn.style.display = 'inline-flex';
    }
    renderHistory();
  }

  function renderCreditsModal() {
    const u = state.user;
    const accountLine = document.getElementById('creditsAccountLine');
    const balanceEl = document.getElementById('modalCreditBalance');
    const signOutBtn = document.getElementById('signOutBtn');
    const signOutAllBtn = document.getElementById('signOutAllBtn');
    const msgEl = document.getElementById('promoFormMsg');
    msgEl.className = 'form-msg';
    msgEl.textContent = '';

    if (state.authenticated && u) {
      accountLine.textContent = 'Verified Google account: ' + u.displayName + ' (' + u.email + ')';
      balanceEl.textContent = u.isOwner ? 'Owner (' + u.creditBalance + ' cr)' : u.creditBalance + ' Credits';
      signOutBtn.style.display = 'inline-flex';
      signOutAllBtn.style.display = 'inline-flex';
    } else {
      accountLine.textContent = 'Sign in with Google first to view your server-managed credit balance and redeem promo codes.';
      balanceEl.textContent = '0 Credits';
      signOutBtn.style.display = 'none';
      signOutAllBtn.style.display = 'none';
    }
  }

  function renderHistory() {
    const wrap = document.getElementById('sessionHistory');
    const list = document.getElementById('historyList');
    list.innerHTML = '';
    if (!state.authenticated || !state.recentRuns.length) {
      wrap.classList.remove('has-items');
      return;
    }
    wrap.classList.add('has-items');
    state.recentRuns.slice(0, 8).forEach((item) => {
      const pill = document.createElement('div');
      pill.className = 'history-pill';
      pill.textContent = item.model_id + ' (' + item.status + ' • -' + item.credits_charged + ' cr)';
      list.appendChild(pill);
    });
  }

  function renderShowcaseCards() {
    const grid = document.getElementById('showcaseGrid');
    const q = state.showcaseQuery.trim().toLowerCase();
    const items = MODELS.filter((m) => {
      if (!isModelVisible(m)) return false;
      const catOk = state.showcaseFilter === 'all' || m.mode === state.showcaseFilter;
      const qOk = !q || m.name.toLowerCase().includes(q) || m.summary.toLowerCase().includes(q) || (m.license || '').toLowerCase().includes(q);
      return catOk && qOk;
    });
    grid.innerHTML = '';
    if (!items.length) {
      grid.innerHTML = '<div style="grid-column:1/-1;padding:28px;text-align:center;color:#9db5b0;">No models match your search.</div>';
      return;
    }

    items.forEach((m) => {
      const card = document.createElement('article');
      card.className = 'model-showcase-card';
      const badgeClass = m.section === 'video' ? 'badge-video' : 'badge-image';
      card.innerHTML = `
        <div>
          <div class="card-badges">
            <span class="badge ${badgeClass}">${escapeHtml(m.mode.toUpperCase())} • ${escapeHtml(m.tier)}</span>
            <span class="badge badge-license">${escapeHtml(m.license)}</span>
          </div>
          <h3 class="card-title">${escapeHtml(m.name)}</h3>
          <p class="card-text">${escapeHtml(m.summary)}</p>
        </div>
        <div class="card-footer">
          <span class="credit-price">${m.credits} Credits</span>
          <button type="button" class="btn btn-secondary btn-sm launch-model-btn">Use in Studio &rarr;</button>
        </div>
      `;
      card.querySelector('.launch-model-btn').addEventListener('click', () => {
        state.section = m.section;
        state.mode = m.mode;
        state.modelId = m.id;
        renderStudio();
        scrollToStudio();
      });
      grid.appendChild(card);
    });
  }

  function renderDropdownOptions(dropdown, availableModels, activeId) {
    const container = dropdown.querySelector('#dropdownOptionsList');
    if (!container) return;
    container.innerHTML = '';
    const q = state.dropdownQuery.trim().toLowerCase();
    const sourceList = q
      ? MODELS.filter((m) => isModelVisible(m) && (m.name.toLowerCase().includes(q) || (m.tier || '').toLowerCase().includes(q) || m.mode.includes(q)))
      : availableModels;

    if (!sourceList.length) {
      const empty = document.createElement('div');
      empty.style.cssText = 'padding:16px;text-align:center;font-size:0.8rem;color:#9db5b0;';
      empty.textContent = 'No models found.';
      container.appendChild(empty);
      return;
    }

    sourceList.forEach((m) => {
      const opt = document.createElement('button');
      opt.type = 'button';
      opt.className = 'model-option' + (m.id === activeId ? ' selected' : '');
      opt.innerHTML = `
        <div>
          <div class="model-opt-name">${escapeHtml(m.name)}</div>
          <div class="model-opt-meta">${escapeHtml(m.mode.toUpperCase())} • ${escapeHtml(m.tier)} • ${escapeHtml(m.license)}</div>
        </div>
        <span class="model-cost-tag">${m.credits} cr</span>
      `;
      opt.addEventListener('click', () => {
        state.section = m.section;
        state.mode = m.mode;
        state.modelId = m.id;
        state.dropdownQuery = '';
        dropdown.classList.remove('open');
        document.getElementById('modelPickerBtn').setAttribute('aria-expanded', 'false');
        renderStudio();
      });
      container.appendChild(opt);
    });
  }

  function renderZeroGpuBanner() {
    let banner = document.getElementById('zeroGpuPausedBanner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'zeroGpuPausedBanner';
      banner.style.cssText = 'display:none;padding:12px 16px;border-radius:14px;background:rgba(217,179,140,0.14);border:1px solid rgba(217,179,140,0.35);color:#f3dfc8;font-size:0.82rem;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;';
      const studioBody = document.querySelector('.studio-body');
      if (studioBody) studioBody.prepend(banner);
    }
    if (state.zeroGpuPaused) {
      const availCount = MODELS.filter(isModelVisible).length;
      banner.style.display = 'flex';
      banner.innerHTML = '<span><strong>Daily ZeroGPU quota reached:</strong> Hugging Face ZeroGPU models are hidden for now so you won\'t hit errors. Showing <strong>' + availCount + ' available models</strong> (ROG Flash 15s Video &amp; Cloudflare Workers AI).</span><button type="button" id="restoreZeroGpuBtn" class="studio-chip" style="padding:5px 12px;font-size:0.74rem;">Show ZeroGPU Again</button>';
      const btn = document.getElementById('restoreZeroGpuBtn');
      if (btn) {
        btn.addEventListener('click', () => {
          state.zeroGpuPaused = false;
          renderShowcaseCards();
          renderStudio();
          showToast('ZeroGPU models restored');
        });
      }
    } else {
      banner.style.display = 'none';
    }
  }

  function renderStudio() {
    const isChat = state.section === 'chat';
    const tabChat = document.getElementById('tabChat');
    const tabVideo = document.getElementById('tabVideo');
    const tabImage = document.getElementById('tabImage');
    if (tabChat) { tabChat.classList.toggle('active', isChat); tabChat.setAttribute('aria-selected', isChat ? 'true' : 'false'); }
    if (tabVideo) { tabVideo.classList.toggle('active', state.section === 'video'); tabVideo.setAttribute('aria-selected', state.section === 'video' ? 'true' : 'false'); }
    if (tabImage) { tabImage.classList.toggle('active', state.section === 'image'); tabImage.setAttribute('aria-selected', state.section === 'image' ? 'true' : 'false'); }
    const chatBody = document.getElementById('chatStudioBody');
    const mediaBody = document.getElementById('mediaStudioBody');
    if (chatBody) chatBody.style.display = isChat ? 'flex' : 'none';
    if (mediaBody) mediaBody.style.display = isChat ? 'none' : '';
    if (isChat || !MODELS.length) return;
    renderZeroGpuBanner();

    const modePills = document.getElementById('modePills');
    const modes = state.section === 'video'
      ? [{ id: 't2v', label: 'Text to Video' }, { id: 'i2v', label: 'Image to Video' }]
      : [{ id: 't2i', label: 'Text to Image' }, { id: 'i2i', label: 'Image to Image' }];
    if (!modes.some((m) => m.id === state.mode)) state.mode = modes[0].id;

    modePills.innerHTML = '';
    modes.forEach((m) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mode-pill' + (state.mode === m.id ? ' active' : '');
      btn.textContent = m.label;
      btn.addEventListener('click', () => {
        state.mode = m.id;
        const avail = getModelsForCurrentSelection();
        if (avail.length && !avail.some((x) => x.id === state.modelId)) state.modelId = avail[0].id;
        renderStudio();
      });
      modePills.appendChild(btn);
    });

    document.getElementById('refUploadBox').classList.toggle('visible', state.mode === 'i2v' || state.mode === 'i2i');

    const availableModels = getModelsForCurrentSelection();
    const activeModel = getActiveModel();
    if (!activeModel) return;
    state.modelId = activeModel.id;

    const ownerMode = Boolean(state.user && state.user.isOwner);
    document.getElementById('selectedModelName').textContent = activeModel.name;
    document.getElementById('selectedModelCost').textContent = activeModel.provider === 'hub' ? 'Free Hub' : (ownerMode ? 'Owner Free' : activeModel.credits + ' credits');
    document.getElementById('generateBtnText').textContent = activeModel.provider === 'hub'
      ? 'Launch on Hub / Colab • 0 credits'
      : (ownerMode ? 'Generate • Owner' : 'Generate • ' + activeModel.credits + ' credits');
    document.getElementById('openSpaceDirectLink').href = activeModel.spaceUrl;

    const dropdown = document.getElementById('modelDropdown');
    dropdown.innerHTML = '';
    const searchWrap = document.createElement('div');
    searchWrap.className = 'dropdown-search-wrap';
    const searchInput = document.createElement('input');
    searchInput.type = 'search';
    searchInput.className = 'dropdown-search-input';
    searchInput.placeholder = 'Type model name to search...';
    searchInput.value = state.dropdownQuery;
    searchInput.addEventListener('click', (e) => e.stopPropagation());
    searchInput.addEventListener('input', (e) => {
      state.dropdownQuery = e.target.value;
      renderDropdownOptions(dropdown, availableModels, activeModel.id);
    });
    searchWrap.appendChild(searchInput);
    dropdown.appendChild(searchWrap);

    const listContainer = document.createElement('div');
    listContainer.id = 'dropdownOptionsList';
    dropdown.appendChild(listContainer);
    renderDropdownOptions(dropdown, availableModels, activeModel.id);

    const chipsWrap = document.getElementById('presetChips');
    chipsWrap.innerHTML = '';
    (PRESETS[state.section] || []).forEach((p) => {
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'preset-chip';
      chip.textContent = p.label;
      chip.addEventListener('click', () => {
        document.getElementById('promptInput').value = p.prompt;
        showToast('Filled "' + p.label + '" prompt');
      });
      chipsWrap.appendChild(chip);
    });
  }

  // External Provider Runners (only invoked AFTER server-side /api/generate authorizes & reserves credits)
  function resolveGradioMediaUrl(base, obj) {
    if (!obj) return null;
    if (typeof obj === 'string') return obj.startsWith('http') ? obj : base + (obj.startsWith('/') ? obj : '/gradio_api/file=' + obj);
    if (Array.isArray(obj)) {
      for (const item of obj) {
        const found = resolveGradioMediaUrl(base, item);
        if (found) return found;
      }
      return null;
    }
    if (typeof obj === 'object') {
      if (obj.video) return resolveGradioMediaUrl(base, obj.video);
      if (obj.image) return resolveGradioMediaUrl(base, obj.image);
      if (obj.url) return obj.url.startsWith('http') ? obj.url : base + obj.url;
      if (obj.path) return obj.path.startsWith('http') ? obj.path : base + '/gradio_api/file=' + obj.path;
    }
    return null;
  }

  async function runGradioDirect(model, promptText, refFile, onStatus) {
    const base = model.embedUrl;
    onStatus('Connecting to Hugging Face ZeroGPU (' + model.name + ')...');
    const infoRes = await fetch(base + '/gradio_api/info');
    if (!infoRes.ok) throw new Error('Engine unavailable (HTTP ' + infoRes.status + ').');
    const info = await infoRes.json();
    const endpoints = info.named_endpoints || {};
    let epKey = model.apiEndpoint;
    if (!epKey || epKey === 'AUTO' || !endpoints[epKey]) {
      epKey = Object.keys(endpoints).find((k) => /infer|gen|predict|video|image|edit|enhance|run/i.test(k)) || Object.keys(endpoints)[0];
    }
    const epMeta = epKey ? endpoints[epKey] : null;
    if (!epMeta) throw new Error('No compatible API endpoint found on this Space.');

    let uploadedFileData = null;
    if (refFile && (model.mode === 'i2v' || model.mode === 'i2i')) {
      onStatus('Uploading image to Hugging Face...');
      const fd = new FormData();
      fd.append('files', refFile);
      const upRes = await fetch(base + '/gradio_api/upload', { method: 'POST', body: fd });
      if (!upRes.ok) throw new Error('Image upload failed.');
      const paths = await upRes.json();
      uploadedFileData = { path: Array.isArray(paths) ? paths[0] : paths, orig_name: refFile.name, mime_type: refFile.type || 'image/png', meta: { _type: 'gradio.FileData' } };
    }

    let promptUsed = false;
    let imageUsed = false;
    const payload = (epMeta.parameters || []).map((p) => {
      const pname = String(p.parameter_name || p.label || '').toLowerCase();
      const comp = String(p.component || '').toLowerCase();
      const defVal = p.parameter_default !== undefined ? p.parameter_default : null;
      if ((comp === 'image' || comp === 'imageeditor') && !imageUsed) {
        if (uploadedFileData) { imageUsed = true; return uploadedFileData; }
        return null;
      }
      if (comp === 'gallery') {
        if (uploadedFileData && !imageUsed) { imageUsed = true; return [{ image: uploadedFileData, caption: null }]; }
        return [];
      }
      if (comp === 'textbox' && !promptUsed && !pname.includes('negative') && !pname.includes('log_dir') && !pname.includes('filepath')) {
        promptUsed = true;
        return promptText;
      }
      if (pname === 'mode' || pname === 'generation_mode') {
        if (model.mode === 't2v') return comp.includes('radio') ? 'Text-to-Video' : 'text-to-video';
        if (model.mode === 'i2v') return comp.includes('radio') ? 'Image-to-Video' : 'image-to-video';
      }
      return defVal;
    });

    const cleanEp = epKey.startsWith('/') ? epKey.slice(1) : epKey;
    onStatus('Submitting job to ZeroGPU...');
    const callRes = await fetch(base + '/gradio_api/call/' + cleanEp, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ data: payload })
    });
    if (!callRes.ok) throw new Error('Could not start generation (HTTP ' + callRes.status + ').');
    const { event_id: eventId } = await callRes.json();
    if (!eventId) throw new Error('No job ID returned.');

    onStatus('Rendering on ZeroGPU...');
    const sseRes = await fetch(base + '/gradio_api/call/' + cleanEp + '/' + eventId);
    if (!sseRes.ok) throw new Error('Stream interrupted.');
    const rawSse = await sseRes.text();
    let finalData = null;
    let errMessage = null;
    for (const block of rawSse.split(/\r?\n\r?\n/)) {
      let evType = '';
      let evData = '';
      for (const line of block.split(/\r?\n/)) {
        if (line.startsWith('event:')) evType = line.slice(6).trim();
        if (line.startsWith('data:')) evData += line.slice(5).trim();
      }
      if (evType === 'error') errMessage = evData || 'ZeroGPU quota reached or engine busy.';
      if (evType === 'complete' && evData) {
        try { finalData = JSON.parse(evData); } catch { finalData = evData; }
      }
    }
    if (errMessage) throw new Error(String(errMessage));
    const mediaUrl = resolveGradioMediaUrl(base, finalData);
    if (!mediaUrl) throw new Error('No output media returned by provider.');
    return mediaUrl;
  }

  async function executeGeneration() {
    if (state.isGenerating) return;
    if (!state.authenticated) {
      openModal('authModal');
      return;
    }

    const model = getActiveModel();
    if (!model) return;
    const promptText = document.getElementById('promptInput').value.trim();

    if (!promptText && model.id !== 'kandinsky-imagesr-2' && model.id !== 'realesrgan-upscaler') {
      showToast('Please enter a prompt first');
      return;
    }
    if ((model.mode === 'i2v' || model.mode === 'i2i') && !state.refFile) {
      showToast('Please upload a valid PNG, JPEG, or WebP image first');
      return;
    }

    state.isGenerating = true;
    const genBtn = document.getElementById('generateBtn');
    genBtn.disabled = true;
    genBtn.style.opacity = '0.65';

    const resultCanvas = document.getElementById('resultCanvas');
    const dlBtn = document.getElementById('downloadResultBtn');
    dlBtn.style.display = 'none';
    document.getElementById('outputLockedState').style.display = 'none';
    document.getElementById('liveFrameWrap').classList.add('active');
    document.getElementById('statusDot').style.background = '#facc15';
    document.getElementById('outputStageTitle').textContent = 'Authorizing & reserving credits on server...';

    const updateStatus = (text) => {
      document.getElementById('livePromptSummary').textContent = text;
      resultCanvas.innerHTML = '<div class="gen-spinner"></div><p style="font-size:0.88rem;color:#dce8e4;">' + escapeHtml(text) + '</p>';
    };

    let jobId = null;
    try {
      const idempotencyKey = crypto.randomUUID ? crypto.randomUUID() : String(Date.now()) + '-' + Math.random().toString(36).slice(2);
      const authz = await apiJson('/api/generate', {
        method: 'POST',
        body: JSON.stringify({ modelId: model.id, prompt: promptText, idempotencyKey })
      });
      jobId = authz.jobId;
      state.user.creditBalance = authz.creditBalance;
      renderAccountUI();

      let mediaUrl;
      if (model.provider === 'cf') {
        mediaUrl = authz.image;
      } else if (model.provider === 'rog_canvas') {
        if (!window.RogVideoEngine || !window.RogVideoEngine.renderTextToVideo) {
          throw new Error('ROG Flash Video Engine failed to load. Please hard-refresh the page.');
        }
        resultCanvas.innerHTML = '';
        const liveCanvas = document.createElement('canvas');
        liveCanvas.className = 'result-media-video';
        liveCanvas.style.cssText = 'width:100%;max-height:420px;border-radius:14px;background:#040708;';
        const statusLine = document.createElement('p');
        statusLine.style.cssText = 'font-size:0.84rem;color:#dce8e4;margin-top:8px;';
        statusLine.textContent = 'Initializing 15-second HD studio render...';
        resultCanvas.appendChild(liveCanvas);
        resultCanvas.appendChild(statusLine);
        const rogRes = await window.RogVideoEngine.renderTextToVideo({
          prompt: promptText,
          keyframes: Array.isArray(authz.keyframes) ? authz.keyframes : [],
          durationSec: authz.durationSec || 15,
          width: 1280,
          height: 720,
          fps: 30,
          previewCanvas: liveCanvas,
          onProgress: (msg) => {
            document.getElementById('livePromptSummary').textContent = msg;
            statusLine.textContent = msg;
          }
        });
        mediaUrl = rogRes.url;
        dlBtn.download = 'rog-flash-15s-video.webm';
      } else {
        mediaUrl = await runGradioDirect(model, promptText || 'Enhance image clarity', state.refFile, updateStatus);
      }

      if (model.provider !== 'cf' && jobId) {
        const done = await apiJson('/api/generate/complete', {
          method: 'POST',
          body: JSON.stringify({ jobId, outcome: 'completed' })
        });
        state.user.creditBalance = done.creditBalance;
      }

      document.getElementById('statusDot').style.background = '#4ade80';
      document.getElementById('outputStageTitle').textContent = 'Done • ' + model.name;
      document.getElementById('livePromptSummary').textContent = 'Generated securely via ' + model.provider.toUpperCase() + '.';
      dlBtn.href = mediaUrl;
      dlBtn.style.display = 'inline-flex';
      resultCanvas.innerHTML = model.section === 'video'
        ? `<video class="result-media-video" controls autoplay loop playsinline src="${escapeHtml(mediaUrl)}"></video>`
        : `<img class="result-media-img" src="${escapeHtml(mediaUrl)}" alt="Generated output" />`;
      await refreshSession();
      showToast('Generation complete!');
    } catch (err) {
      if (jobId && model.provider !== 'cf') {
        try {
          const ref = await apiJson('/api/generate/complete', {
            method: 'POST',
            body: JSON.stringify({ jobId, outcome: 'failed' })
          });
          state.user.creditBalance = ref.creditBalance;
          renderAccountUI();
        } catch {}
      }
      const errMsg = String((err && err.message) || 'Provider busy.');
      const isZeroQuota = /zerogpu|quota exceeded|runs limit/i.test(errMsg);
      if (isZeroQuota && model.provider === 'hf') {
        state.zeroGpuPaused = true;
        // Automatically switch to the next available working model (prefer Cloudflare Workers AI T2I if no video left)
        const nextSameMode = getModelsForCurrentSelection()[0];
        if (nextSameMode) {
          state.modelId = nextSameMode.id;
        } else {
          state.section = 'image';
          state.mode = 't2i';
          const fallbackImg = getModelsForCurrentSelection()[0];
          if (fallbackImg) state.modelId = fallbackImg.id;
        }
        renderShowcaseCards();
        renderStudio();
      }
      document.getElementById('statusDot').style.background = '#f87171';
      document.getElementById('outputStageTitle').textContent = isZeroQuota
        ? 'Daily ZeroGPU quota reached — switched to available models'
        : 'Generation did not complete';
      document.getElementById('livePromptSummary').textContent = isZeroQuota
        ? 'Hugging Face ZeroGPU models have been hidden for now so you can keep generating smoothly with the remaining available models.'
        : errMsg;
      resultCanvas.innerHTML = isZeroQuota
        ? '<p style="font-size:0.92rem;color:#f3dfc8;max-width:500px;line-height:1.55;">Your free daily Hugging Face ZeroGPU limit is reached (0 credits lost). We automatically hid ZeroGPU models and switched your Studio to the remaining available models—just click <strong>Generate</strong> again!</p>'
        : `<p style="font-size:0.9rem;color:#f8b4b4;max-width:460px;">${escapeHtml(errMsg)}</p>`;
      showToast(err.message || 'Generation failed');
    } finally {
      state.isGenerating = false;
      genBtn.disabled = false;
      genBtn.style.opacity = '';
    }
  }

  async function loadAdminDashboard() {
    if (!state.user || !state.user.isOwner) return;
    const statsGrid = document.getElementById('adminStatsGrid');
    const listEl = document.getElementById('adminPromosList');
    try {
      const [stats, promosData] = await Promise.all([apiJson('/api/admin/stats'), apiJson('/api/admin/promos')]);
      statsGrid.innerHTML = `
        <div style="padding:12px;border-radius:12px;background:#0e191b;border:1px solid var(--border-light);"><div style="font-size:0.72rem;color:var(--ink-muted);">Users</div><div style="font-size:1.3rem;font-weight:700;">${escapeHtml(stats.users)}</div></div>
        <div style="padding:12px;border-radius:12px;background:#0e191b;border:1px solid var(--border-light);"><div style="font-size:0.72rem;color:var(--ink-muted);">Generations</div><div style="font-size:1.3rem;font-weight:700;">${escapeHtml(stats.totalGenerations)}</div></div>
        <div style="padding:12px;border-radius:12px;background:#0e191b;border:1px solid var(--border-light);"><div style="font-size:0.72rem;color:var(--ink-muted);">Promo Redemptions</div><div style="font-size:1.3rem;font-weight:700;">${escapeHtml(stats.totalRedemptions)}</div></div>
      `;
      listEl.innerHTML = '';
      (promosData.promos || []).forEach((p) => {
        const row = document.createElement('div');
        row.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:10px;padding:10px 12px;border-radius:10px;background:#0e191b;border:1px solid var(--border-light);font-size:0.8rem;';
        row.innerHTML = `
          <div><strong>${escapeHtml(p.campaign_name || p.code_hint)}</strong><div style="color:#9db5b0;font-size:0.74rem;">+${escapeHtml(p.credit_amount)} cr • ${escapeHtml(p.redemption_count)}/${escapeHtml(p.max_redemptions)} used • ${p.is_active ? 'Active' : 'Inactive'}</div></div>
          <button type="button" class="btn btn-secondary btn-sm toggle-promo-btn">${p.is_active ? 'Deactivate' : 'Activate'}</button>
        `;
        row.querySelector('.toggle-promo-btn').addEventListener('click', async () => {
          await apiJson('/api/admin/promos', { method: 'PATCH', body: JSON.stringify({ promoId: p.id, isActive: !p.is_active }) });
          loadAdminDashboard();
        });
        listEl.appendChild(row);
      });
    } catch (err) {
      statsGrid.innerHTML = `<p style="color:#f8b4b4;font-size:0.82rem;">${escapeHtml(err.message)}</p>`;
    }
  }

  async function refreshSession() {
    try {
      const data = await apiJson('/api/auth/session');
      state.authenticated = Boolean(data.authenticated);
      state.oauthConfigured = Boolean(data.oauthConfigured);
      state.user = data.user || null;
      state.recentRuns = data.recentRuns || [];
    } catch {
      state.authenticated = false;
      state.user = null;
    }
    renderAccountUI();
  }

  async function refreshModels() {
    try {
      const data = await apiJson('/api/models');
      MODELS = data.models || [];
    } catch {
      MODELS = [];
    }
    renderShowcaseCards();
    renderStudio();
  }

  function bindEvents() {
    document.querySelectorAll('[data-scroll-studio]').forEach((b) => b.addEventListener('click', scrollToStudio));
    document.getElementById('mobileMenuBtn').addEventListener('click', () => document.getElementById('mobileDrawer').classList.toggle('open'));
    document.querySelectorAll('.mobile-nav-link').forEach((a) => a.addEventListener('click', () => document.getElementById('mobileDrawer').classList.remove('open')));

    const openAccountOrAuth = () => openModal(state.authenticated ? 'creditsModal' : 'authModal');
    document.getElementById('headerCreditsBtn').addEventListener('click', openAccountOrAuth);
    document.getElementById('studioCreditsBtn').addEventListener('click', openAccountOrAuth);
    document.getElementById('studioAuthBtn').addEventListener('click', openAccountOrAuth);
    document.getElementById('mobileCreditsBtn').addEventListener('click', () => { document.getElementById('mobileDrawer').classList.remove('open'); openAccountOrAuth(); });
    document.getElementById('footerPromoBtn').addEventListener('click', openAccountOrAuth);
    document.getElementById('headerAdminBtn').addEventListener('click', () => openModal('adminModal'));
    document.querySelectorAll('.open-auth-trigger').forEach((b) => b.addEventListener('click', () => openModal('authModal')));

    document.querySelectorAll('[data-close-modal]').forEach((b) => b.addEventListener('click', () => closeModal(b.dataset.closeModal)));
    document.querySelectorAll('.modal-backdrop').forEach((bg) => bg.addEventListener('click', (e) => { if (e.target === bg) bg.classList.remove('open'); }));

    // Official Google OAuth Start (requires Terms checkbox)
    document.getElementById('authForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = document.getElementById('authFormMsg');
      const checked = document.getElementById('acceptTermsCheckbox').checked;
      if (!checked) {
        msg.className = 'form-msg error';
        msg.textContent = 'Please accept the Terms of Service and Privacy Policy first.';
        return;
      }
      try {
        const res = await apiJson('/api/auth/google/start', { method: 'POST', body: JSON.stringify({ acceptedTerms: true }) });
        window.location.href = res.authUrl;
      } catch (err) {
        msg.className = 'form-msg error';
        msg.textContent = err.message;
      }
    });

    // Promo Redemption (server-side D1 atomic)
    document.getElementById('promoForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = document.getElementById('promoFormMsg');
      const input = document.getElementById('promoInput');
      try {
        const res = await apiJson('/api/promo/redeem', { method: 'POST', body: JSON.stringify({ code: input.value.trim() }) });
        input.value = '';
        state.user.creditBalance = res.creditBalance;
        renderAccountUI();
        renderCreditsModal();
        msg.className = 'form-msg success';
        msg.textContent = 'Success! +' + res.creditsAwarded + ' credits added. New balance: ' + res.creditBalance + ' credits.';
      } catch (err) {
        msg.className = 'form-msg error';
        msg.textContent = err.message;
      }
    });

    // Sign out & Sign out all sessions
    document.getElementById('signOutBtn').addEventListener('click', async () => {
      await apiJson('/api/auth/logout', { method: 'POST' }).catch(() => {});
      await refreshSession();
      closeModal('creditsModal');
      showToast('Signed out');
    });
    document.getElementById('signOutAllBtn').addEventListener('click', async () => {
      await apiJson('/api/auth/logout-all', { method: 'POST' }).catch(() => {});
      await refreshSession();
      closeModal('creditsModal');
      showToast('All sessions revoked');
    });
    // Owner Admin Promo Creation
    document.getElementById('adminCreatePromoForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = document.getElementById('adminPromoMsg');
      try {
        const res = await apiJson('/api/admin/promos', {
          method: 'POST',
          body: JSON.stringify({
            campaignName: document.getElementById('adminCampaignInput').value.trim(),
            creditAmount: Number(document.getElementById('adminCreditsInput').value),
            maxRedemptions: Number(document.getElementById('adminMaxRedeemInput').value),
            expiresAt: document.getElementById('adminExpiryInput').value || null
          })
        });
        document.getElementById('newPromoCodeText').textContent = res.promo.code;
        document.getElementById('newPromoReveal').style.display = 'block';
        msg.className = 'form-msg success';
        msg.textContent = 'Promo created! Copy it above before closing.';
        loadAdminDashboard();
      } catch (err) {
        msg.className = 'form-msg error';
        msg.textContent = err.message;
      }
    });
    document.getElementById('copyNewPromoBtn').addEventListener('click', () => {
      copyToClipboard(document.getElementById('newPromoCodeText').textContent);
      showToast('Promo code copied!');
    });

    // Custom Hugging Face Space (Server-validated & Private to User)
    document.getElementById('openCustomSpaceBtn').addEventListener('click', () => {
      if (!state.authenticated) { openModal('authModal'); return; }
      openModal('customSpaceModal');
    });
    document.getElementById('customSpaceForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      const msg = document.getElementById('csFormMsg');
      try {
        await apiJson('/api/spaces/custom', {
          method: 'POST',
          body: JSON.stringify({
            name: document.getElementById('csName').value.trim(),
            spaceId: document.getElementById('csSpace').value.trim(),
            mode: document.getElementById('csMode').value
          })
        });
        document.getElementById('customSpaceForm').reset();
        closeModal('customSpaceModal');
        await refreshModels();
        showToast('Private Space saved to your account');
      } catch (err) {
        msg.className = 'form-msg error';
        msg.textContent = err.message;
      }
    });

    // Showcase filters & search
    document.getElementById('showcaseSearchInput').addEventListener('input', (e) => { state.showcaseQuery = e.target.value; renderShowcaseCards(); });
    document.querySelectorAll('.showcase-filter-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.showcaseFilter = btn.dataset.scFilter;
        document.querySelectorAll('.showcase-filter-btn').forEach((b) => b.classList.toggle('active', b === btn));
        renderShowcaseCards();
      });
    });

    // Section tabs & dropdown
    document.querySelectorAll('.switch-tab').forEach((tab) => {
      tab.addEventListener('click', () => {
        state.section = tab.dataset.section;
        if (state.section !== 'chat') {
          state.mode = state.section === 'video' ? 't2v' : 't2i';
          const avail = getModelsForCurrentSelection();
          if (avail.length) state.modelId = avail[0].id;
        }
        renderStudio();
      });
    });
    const pickerBtn = document.getElementById('modelPickerBtn');
    const dropdown = document.getElementById('modelDropdown');
    pickerBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      const isOpen = dropdown.classList.toggle('open');
      pickerBtn.setAttribute('aria-expanded', String(isOpen));
      if (isOpen) {
        const inp = dropdown.querySelector('.dropdown-search-input');
        if (inp) setTimeout(() => inp.focus(), 40);
      }
    });
    document.addEventListener('click', (e) => {
      if (!e.target.closest('.model-picker-wrap')) {
        dropdown.classList.remove('open');
        pickerBtn.setAttribute('aria-expanded', 'false');
      }
    });

    // Image upload with binary magic-byte verification
    const refInput = document.getElementById('refFileInput');
    const refThumb = document.getElementById('refThumb');
    const refName = document.getElementById('refFileName');
    const clearRefBtn = document.getElementById('clearRefBtn');
    refInput.addEventListener('change', async (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const check = await validateSelectedImage(file);
      if (!check.ok) {
        refInput.value = '';
        showToast(check.error);
        return;
      }
      state.refFile = file;
      state.refImageName = file.name;
      refName.textContent = 'Verified: ' + file.name;
      clearRefBtn.style.display = 'inline-flex';
      const reader = new FileReader();
      reader.onload = (ev) => { refThumb.src = ev.target.result; refThumb.classList.add('visible'); };
      reader.readAsDataURL(file);
    });
    clearRefBtn.addEventListener('click', () => {
      refInput.value = '';
      state.refFile = null;
      refThumb.src = '';
      refThumb.classList.remove('visible');
      refName.textContent = 'Reference image for Image-to-Video / Image-to-Image';
      clearRefBtn.style.display = 'none';
    });

    document.getElementById('generateBtn').addEventListener('click', executeGeneration);
    document.querySelectorAll('.faq-btn').forEach((btn) => btn.addEventListener('click', () => btn.parentElement.classList.toggle('open')));
  }

  function initMotion() {
    const header = document.getElementById('siteHeader');
    window.addEventListener('scroll', () => header.classList.toggle('scrolled', window.scrollY > 80), { passive: true });
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (window.gsap && window.ScrollTrigger) {
      gsap.registerPlugin(ScrollTrigger);
      if (window.Lenis) {
        const lenis = new Lenis({ duration: 1.15, smoothWheel: true, syncTouch: false });
        state.lenis = lenis;
        lenis.on('scroll', ScrollTrigger.update);
        gsap.ticker.add((t) => lenis.raf(t * 1000));
        gsap.ticker.lagSmoothing(0);
      }
      const bar = document.getElementById('scrollProgress');
      if (bar) {
        gsap.to(bar, { scaleX: 1, ease: 'none', scrollTrigger: { trigger: document.body, start: 'top top', end: 'bottom bottom', scrub: 0.15 } });
      }
    }
  }

  async function init() {
    if (window.__rogaiInit) return;
    window.__rogaiInit = true;
    const yearEl = document.getElementById('yearSpan');
    if (yearEl) yearEl.textContent = String(new Date().getFullYear());
    bindEvents();
    await Promise.all([refreshSession(), refreshModels()]);
    const params = new URLSearchParams(window.location.search);
    if (params.get('auth_error')) showToast('Sign-in failed (' + params.get('auth_error') + '). Please try again.');
    try { initMotion(); } catch {}
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();

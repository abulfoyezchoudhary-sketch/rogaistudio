/* ==========================================================================
   Rogaistudio Chat AI Frontend (ROG Flash 1.1 • ROG Hydrogen • ROG Argon)
   Live Web Research • Safe Markdown + Copyable Code • Photo & Camera Scanner
   ========================================================================== */
(function () {
  'use strict';

  const CHAT_STATE = {
    model: 'rog-flash-1.1',
    webSearch: true,
    busy: false,
    history: [], // [{ role, content }]
    pendingImageDataUrl: '',
    pendingImageName: '',
    cameraStream: null
  };

  const MODEL_META = {
    'rog-flash-1.1': {
      name: 'ROG Flash 1.1',
      badge: 'Fast • Live Search',
      loadingText: 'ROG Flash 1.1 is searching the web & drafting a fast answer...'
    },
    'rog-hydrogen': {
      name: 'ROG Hydrogen',
      badge: 'Balanced • Multi-Site',
      loadingText: 'ROG Hydrogen is searching & reading live websites...'
    },
    'rog-argon': {
      name: 'ROG Argon',
      badge: 'Deep Research',
      loadingText: 'ROG Argon is planning queries, reading multiple websites & cross-verifying...'
    }
  };

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function safeUrl(raw) {
    try {
      const u = new URL(raw);
      if (u.protocol === 'https:' || u.protocol === 'http:') return u.href;
    } catch {}
    return '';
  }

  // Safe Markdown-to-HTML renderer (XSS-safe: escapes raw HTML first, supports code blocks, tables, lists, headings, bold, italic, links)
  function renderMarkdown(mdText) {
    const codeBlocks = [];
    let text = String(mdText || '').replace(/\r\n/g, '\n');

    // Extract fenced code blocks first
    text = text.replace(/```([a-zA-Z0-9_+#.-]*)\n([\s\S]*?)```/g, (_, lang, code) => {
      const idx = codeBlocks.length;
      const safeLang = esc(lang || 'code');
      const safeCode = esc(code.replace(/\n$/, ''));
      codeBlocks.push(
        `<div class="chat-code-block"><div class="chat-code-head"><span>${safeLang}</span><button type="button" class="chat-copy-code-btn">Copy code</button></div><pre><code>${safeCode}</code></pre></div>`
      );
      return `@@CODEBLOCK_${idx}@@`;
    });

    const lines = text.split('\n');
    const out = [];
    let inUl = false;
    let inOl = false;

    function closeLists() {
      if (inUl) { out.push('</ul>'); inUl = false; }
      if (inOl) { out.push('</ol>'); inOl = false; }
    }

    function formatInline(raw) {
      let s = esc(raw);
      // Inline code
      s = s.replace(/`([^`]+)`/g, '<code class="chat-inline-code">$1</code>');
      // Markdown links [label](https://...)
      s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => {
        const clean = safeUrl(url.replace(/&amp;/g, '&'));
        if (!clean) return label;
        return `<a href="${esc(clean)}" target="_blank" rel="noopener noreferrer" class="chat-link">${label}</a>`;
      });
      // Bold and italic
      s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
      s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
      return s;
    }

    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const trimmed = line.trim();

      if (/^@@CODEBLOCK_\d+@@$/.test(trimmed)) {
        closeLists();
        const idx = Number(trimmed.match(/\d+/)[0]);
        out.push(codeBlocks[idx]);
        continue;
      }
      if (!trimmed) {
        closeLists();
        continue;
      }
      const hMatch = trimmed.match(/^(#{1,4})\s+(.+)$/);
      if (hMatch) {
        closeLists();
        const lvl = Math.min(4, hMatch[1].length + 1);
        out.push(`<h${lvl} class="chat-h">${formatInline(hMatch[2])}</h${lvl}>`);
        continue;
      }
      const ulMatch = trimmed.match(/^[-*•]\s+(.+)$/);
      if (ulMatch) {
        if (inOl) { out.push('</ol>'); inOl = false; }
        if (!inUl) { out.push('<ul class="chat-list">'); inUl = true; }
        out.push(`<li>${formatInline(ulMatch[1])}</li>`);
        continue;
      }
      const olMatch = trimmed.match(/^\d+[.)]\s+(.+)$/);
      if (olMatch) {
        if (inUl) { out.push('</ul>'); inUl = false; }
        if (!inOl) { out.push('<ol class="chat-list">'); inOl = true; }
        out.push(`<li>${formatInline(olMatch[1])}</li>`);
        continue;
      }
      if (trimmed.startsWith('> ')) {
        closeLists();
        out.push(`<blockquote class="chat-quote">${formatInline(trimmed.slice(2))}</blockquote>`);
        continue;
      }
      closeLists();
      out.push(`<p class="chat-p">${formatInline(trimmed)}</p>`);
    }
    closeLists();
    return out.join('');
  }

  function compressImageToDataUrl(fileOrBlob, maxDim = 1024, quality = 0.85) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const objUrl = URL.createObjectURL(fileOrBlob);
      img.onload = () => {
        URL.revokeObjectURL(objUrl);
        let w = img.width;
        let h = img.height;
        if (w > maxDim || h > maxDim) {
          if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
          else { w = Math.round((w * maxDim) / h); h = maxDim; }
        }
        const c = document.createElement('canvas');
        c.width = w;
        c.height = h;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.onerror = () => {
        URL.revokeObjectURL(objUrl);
        reject(new Error('Could not read image file.'));
      };
      img.src = objUrl;
    });
  }

  function renderPendingImagePreview() {
    const wrap = document.getElementById('chatImagePreviewWrap');
    const thumb = document.getElementById('chatImageThumb');
    const label = document.getElementById('chatImageName');
    if (!wrap) return;
    if (CHAT_STATE.pendingImageDataUrl) {
      thumb.src = CHAT_STATE.pendingImageDataUrl;
      label.textContent = CHAT_STATE.pendingImageName || 'Scanned photo ready';
      wrap.style.display = 'flex';
    } else {
      thumb.removeAttribute('src');
      wrap.style.display = 'none';
    }
  }

  function clearPendingImage() {
    CHAT_STATE.pendingImageDataUrl = '';
    CHAT_STATE.pendingImageName = '';
    const fi = document.getElementById('chatPhotoInput');
    if (fi) fi.value = '';
    renderPendingImagePreview();
  }

  function scrollChatBottom() {
    const list = document.getElementById('chatMessages');
    if (list) list.scrollTop = list.scrollHeight;
  }

  function hideEmptyState() {
    const empty = document.getElementById('chatEmptyState');
    if (empty) empty.style.display = 'none';
  }

  function appendUserBubble(text, imageDataUrl) {
    hideEmptyState();
    const list = document.getElementById('chatMessages');
    const row = document.createElement('div');
    row.className = 'chat-msg chat-msg-user';
    let html = '<div class="chat-bubble-user">';
    if (imageDataUrl) {
      html += `<img src="${esc(imageDataUrl)}" alt="Uploaded question photo" class="chat-user-img" />`;
    }
    if (text) {
      html += `<div>${esc(text).replace(/\n/g, '<br/>')}</div>`;
    } else if (imageDataUrl) {
      html += '<div style="opacity:0.85;font-size:0.84rem;">Scan this photo and answer the question(s).</div>';
    }
    html += '</div>';
    row.innerHTML = html;
    list.appendChild(row);
    scrollChatBottom();
  }

  function appendLoadingBubble(modelKey, hasImage) {
    const list = document.getElementById('chatMessages');
    const meta = MODEL_META[modelKey] || MODEL_META['rog-flash-1.1'];
    const row = document.createElement('div');
    row.className = 'chat-msg chat-msg-ai';
    const msg = hasImage
      ? `${meta.name} is scanning your photo & researching the answer...`
      : meta.loadingText;
    row.innerHTML = `
      <div class="chat-bubble-ai">
        <div class="chat-ai-header">
          <span class="chat-model-badge">${esc(meta.name)}</span>
          <span style="font-size:0.74rem;color:#9ebdb6;">Free • Unlimited</span>
        </div>
        <div class="chat-thinking-row">
          <span class="chat-pulse-dot"></span>
          <span>${esc(msg)}</span>
        </div>
      </div>
    `;
    list.appendChild(row);
    scrollChatBottom();
    return row;
  }

  function populateAiBubble(row, data) {
    const secs = data.elapsedMs ? (data.elapsedMs / 1000).toFixed(1) + 's' : '';
    const steps = Array.isArray(data.researchSteps) ? data.researchSteps : [];
    const sources = Array.isArray(data.sources) ? data.sources : [];
    const liveReadCount = sources.filter((s) => s.readLive).length;

    let researchHtml = '';
    if (steps.length || sources.length) {
      const summaryLabel = sources.length
        ? `Researched ${sources.length} web sources${liveReadCount ? ` (${liveReadCount} pages read live)` : ''}${secs ? ` • ${secs}` : ''}`
        : `Completed${secs ? ` in ${secs}` : ''}`;
      const stepsList = steps.map((s) => `<li>${esc(s)}</li>`).join('');
      const sourceChips = sources.map((s) => {
        const clean = safeUrl(s.url);
        if (!clean) return '';
        let host = '';
        try { host = new URL(clean).hostname.replace(/^www\./, ''); } catch {}
        return `<a href="${esc(clean)}" target="_blank" rel="noopener noreferrer" class="chat-source-chip" title="${esc(s.title)}">${s.readLive ? '● ' : ''}${esc(host || s.title)} ↗</a>`;
      }).join('');
      researchHtml = `
        <details class="chat-research-box">
          <summary>${esc(summaryLabel)}</summary>
          ${stepsList ? `<ul class="chat-steps-list">${stepsList}</ul>` : ''}
          ${sourceChips ? `<div class="chat-sources-row">${sourceChips}</div>` : ''}
        </details>
      `;
    }

    const answerHtml = renderMarkdown(data.answer || 'No response generated.');
    row.innerHTML = `
      <div class="chat-bubble-ai">
        <div class="chat-ai-header">
          <span class="chat-model-badge">${esc(data.modelName || 'ROG AI')}</span>
          <span style="font-size:0.74rem;color:#9ebdb6;">${secs ? esc(secs) : 'Ready'}</span>
        </div>
        ${researchHtml}
        <div class="chat-markdown">${answerHtml}</div>
      </div>
    `;

    // Bind Copy Code buttons
    row.querySelectorAll('.chat-copy-code-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const codeEl = btn.closest('.chat-code-block').querySelector('code');
        try {
          await navigator.clipboard.writeText(codeEl ? codeEl.textContent : '');
          btn.textContent = 'Copied!';
          setTimeout(() => { btn.textContent = 'Copy code'; }, 1500);
        } catch {}
      });
    });

    scrollChatBottom();
  }

  function populateErrorBubble(row, errorMsg) {
    row.innerHTML = `
      <div class="chat-bubble-ai" style="border-color:rgba(248,113,113,0.4);">
        <div style="color:#f8b4b4;font-size:0.88rem;line-height:1.55;">${esc(errorMsg)}</div>
      </div>
    `;
    scrollChatBottom();
  }

  async function sendChatMessage(overrideText) {
    if (CHAT_STATE.busy) return;
    const input = document.getElementById('chatInput');
    const text = typeof overrideText === 'string' ? overrideText.trim() : input.value.trim();
    const imgData = CHAT_STATE.pendingImageDataUrl;
    if (!text && !imgData) return;

    CHAT_STATE.busy = true;
    const sendBtn = document.getElementById('chatSendBtn');
    if (sendBtn) { sendBtn.disabled = true; sendBtn.style.opacity = '0.6'; }

    if (typeof overrideText !== 'string' && input) {
      input.value = '';
      input.style.height = 'auto';
    }
    appendUserBubble(text, imgData);
    clearPendingImage();

    const loadingRow = appendLoadingBubble(CHAT_STATE.model, Boolean(imgData));

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          model: CHAT_STATE.model,
          message: text,
          webSearch: CHAT_STATE.webSearch,
          imageBase64: imgData || undefined,
          history: CHAT_STATE.history.slice(-8)
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || `Request failed (HTTP ${res.status}).`);
      }

      populateAiBubble(loadingRow, data);
      CHAT_STATE.history.push({ role: 'user', content: text || '[Uploaded question photo]' });
      CHAT_STATE.history.push({ role: 'assistant', content: data.answer || '' });
      if (CHAT_STATE.history.length > 16) CHAT_STATE.history = CHAT_STATE.history.slice(-16);
    } catch (err) {
      populateErrorBubble(loadingRow, (err && err.message) || 'Could not reach ROG Chat AI.');
    } finally {
      CHAT_STATE.busy = false;
      if (sendBtn) { sendBtn.disabled = false; sendBtn.style.opacity = ''; }
    }
  }

  function stopCamera() {
    if (CHAT_STATE.cameraStream) {
      CHAT_STATE.cameraStream.getTracks().forEach((t) => { try { t.stop(); } catch {} });
      CHAT_STATE.cameraStream = null;
    }
    const modal = document.getElementById('cameraModal');
    if (modal) modal.classList.remove('open');
  }

  async function openCameraScanner() {
    const modal = document.getElementById('cameraModal');
    const video = document.getElementById('cameraVideo');
    const status = document.getElementById('cameraStatusMsg');
    if (!modal || !video) return;

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      // Fallback to native mobile camera file picker
      const camInput = document.getElementById('chatCameraFallbackInput');
      if (camInput) camInput.click();
      return;
    }

    modal.classList.add('open');
    if (status) status.textContent = 'Starting camera... Point at your book page or question.';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false
      });
      CHAT_STATE.cameraStream = stream;
      video.srcObject = stream;
      await video.play();
      if (status) status.textContent = 'Hold steady over the text or question, then click Capture Photo.';
    } catch {
      stopCamera();
      const camInput = document.getElementById('chatCameraFallbackInput');
      if (camInput) camInput.click();
    }
  }

  function captureCameraFrame() {
    const video = document.getElementById('cameraVideo');
    if (!video || !video.videoWidth) return;
    const maxDim = 1024;
    let w = video.videoWidth;
    let h = video.videoHeight;
    if (w > maxDim || h > maxDim) {
      if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
      else { w = Math.round((w * maxDim) / h); h = maxDim; }
    }
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    c.getContext('2d').drawImage(video, 0, 0, w, h);
    CHAT_STATE.pendingImageDataUrl = c.toDataURL('image/jpeg', 0.88);
    CHAT_STATE.pendingImageName = 'Camera Scan (' + new Date().toLocaleTimeString() + ')';
    renderPendingImagePreview();
    stopCamera();
    const input = document.getElementById('chatInput');
    if (input) input.focus();
  }

  function initChat() {
    const chatBody = document.getElementById('chatStudioBody');
    if (!chatBody) return;

    // Model selector buttons
    document.querySelectorAll('.chat-model-pill').forEach((btn) => {
      btn.addEventListener('click', () => {
        CHAT_STATE.model = btn.dataset.chatModel || 'rog-flash-1.1';
        document.querySelectorAll('.chat-model-pill').forEach((b) => {
          const active = b === btn;
          b.classList.toggle('active', active);
          b.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
      });
    });

    // Web search toggle
    const wsBtn = document.getElementById('chatWebSearchToggle');
    if (wsBtn) {
      wsBtn.addEventListener('click', () => {
        CHAT_STATE.webSearch = !CHAT_STATE.webSearch;
        wsBtn.classList.toggle('active', CHAT_STATE.webSearch);
        wsBtn.textContent = CHAT_STATE.webSearch ? '🌐 Web Search: ON' : '🌐 Web Search: OFF';
      });
    }

    // New Chat reset
    const newChatBtn = document.getElementById('chatNewBtn');
    if (newChatBtn) {
      newChatBtn.addEventListener('click', () => {
        CHAT_STATE.history = [];
        clearPendingImage();
        const list = document.getElementById('chatMessages');
        const empty = document.getElementById('chatEmptyState');
        if (list) {
          Array.from(list.children).forEach((ch) => {
            if (ch.id !== 'chatEmptyState') ch.remove();
          });
        }
        if (empty) empty.style.display = '';
      });
    }

    // Starter prompt chips
    document.querySelectorAll('.chat-starter-btn').forEach((btn) => {
      btn.addEventListener('click', () => sendChatMessage(btn.dataset.prompt || btn.textContent));
    });

    // Send button & Enter key
    const sendBtn = document.getElementById('chatSendBtn');
    const input = document.getElementById('chatInput');
    if (sendBtn) sendBtn.addEventListener('click', () => sendChatMessage());
    if (input) {
      input.addEventListener('keydown', (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          sendChatMessage();
        }
      });
      input.addEventListener('input', () => {
        input.style.height = 'auto';
        input.style.height = Math.min(160, input.scrollHeight) + 'px';
      });
    }

    // Photo upload & mobile camera fallback
    async function handleFileInput(ev) {
      const f = ev.target.files && ev.target.files[0];
      if (!f) return;
      try {
        CHAT_STATE.pendingImageDataUrl = await compressImageToDataUrl(f, 1024, 0.85);
        CHAT_STATE.pendingImageName = f.name || 'Uploaded photo';
        renderPendingImagePreview();
      } catch {}
    }
    const photoInput = document.getElementById('chatPhotoInput');
    const camFallbackInput = document.getElementById('chatCameraFallbackInput');
    if (photoInput) photoInput.addEventListener('change', handleFileInput);
    if (camFallbackInput) camFallbackInput.addEventListener('change', handleFileInput);

    const removeImgBtn = document.getElementById('chatRemoveImageBtn');
    if (removeImgBtn) removeImgBtn.addEventListener('click', clearPendingImage);

    // Camera modal buttons
    const openCamBtn = document.getElementById('chatCameraBtn');
    const capBtn = document.getElementById('cameraCaptureBtn');
    const closeCamBtn = document.getElementById('cameraCloseBtn');
    if (openCamBtn) openCamBtn.addEventListener('click', openCameraScanner);
    if (capBtn) capBtn.addEventListener('click', captureCameraFrame);
    if (closeCamBtn) closeCamBtn.addEventListener('click', stopCamera);
  }

  document.addEventListener('DOMContentLoaded', initChat);
})();

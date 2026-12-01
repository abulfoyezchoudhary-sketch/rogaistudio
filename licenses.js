(async function () {
  const body = document.getElementById('licBody');
  const search = document.getElementById('licSearch');
  let models = [];
  function esc(s) {
    return String(s || '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function render(q) {
    const query = String(q || '').trim().toLowerCase();
    const rows = models.filter((m) =>
      !query ||
      m.name.toLowerCase().includes(query) ||
      (m.creator || '').toLowerCase().includes(query) ||
      (m.license || '').toLowerCase().includes(query)
    );
    body.innerHTML = rows.map((m) => `
      <tr>
        <td><strong>${esc(m.name)}</strong></td>
        <td><a href="${esc(m.spaceUrl)}" target="_blank" rel="noopener noreferrer">${esc(m.creator || m.spaceId)}</a></td>
        <td>${esc(m.provider.toUpperCase())}</td>
        <td>${esc(m.mode.toUpperCase())}</td>
        <td><a href="${esc(m.licenseUrl || m.spaceUrl)}" target="_blank" rel="noopener noreferrer">${esc(m.license)}</a></td>
        <td>${esc(m.credits)} cr</td>
      </tr>
    `).join('');
  }
  try {
    const res = await fetch('/api/models');
    const data = await res.json();
    models = data.models || [];
    render('');
    search.addEventListener('input', (e) => render(e.target.value));
  } catch {
    body.innerHTML = '<tr><td colspan="6">Unable to load /api/models. Deploy on Cloudflare Pages to view the live catalog.</td></tr>';
  }
})();

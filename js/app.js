/**
 * JURNALKU v3 — Aplikasi Utama (Modular Vanilla JS + Supabase)
 * Desain kaya ikon, tema adaptif per mapel, anti-kedip PIN & Presensi,
 * Split-view 35:65 Desktop & Segmented Switch Mobile.
 */
(function () {
  const API = window.JurnalAPI;
  const IC = window.Icons;
  const SESSION_KEY = 'jurnalku_session_v1';
  const STATUS_CYCLE = ['H', 'S', 'I', 'A', 'D'];
  const STATUS_LABEL = { H: 'Hadir', S: 'Sakit', I: 'Izin', A: 'Alpa', D: 'Dispen' };
  const THEME_LABEL = {
    sage: 'Hijau Sage',
    terracotta: 'Terakota (PJOK)',
    slate: 'Biru Slate (Informatika)',
    amber: 'Kuning Hangat'
  };

  const state = {
    pengaturan: null,
    guruList: [],
    currentUser: null,
    penugasan: [],
    sesiCounts: {},
    siswaCounts: {},

    selectedMapel: null,
    selectedPenugasan: null,

    activeTab: 'jurnal',
    mobileSegment: 'presensi',
    sessionNavExpanded: false,
    sessionRange: 'all',

    materiList: [],
    siswaList: [],
    sesiList: [],
    activeSesiId: null,
    presensiDraft: {},
    presensiNotesOpen: {},
    tpCheckedSet: new Set(),

    nilaiMap: {},
    nilaiDirty: {},

    printPaper: 'A4',
    printOrient: 'landscape',

    pinValue: '',
    pinBusy: false,

    settingsTab: 'mapel',
    settingsKelasId: null,
    settingsEditMapelId: null,
    settingsEditKelasId: null,
    settingsEditSiswaId: null,
    settingsEditGuruId: null,
    materiEditId: null,
    tpEditId: null,
    tpAddForMateriId: null
  };

  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  const icon = (name, cls = '') => `<span class="icon ${cls}">${IC[name] || ''}</span>`;

  function getGreeting() {
    const h = new Date().getHours();
    if (h < 11) return 'Selamat Pagi';
    if (h < 15) return 'Selamat Siang';
    if (h < 18) return 'Selamat Sore';
    return 'Selamat Malam';
  }

  function getInitials(name) {
    const parts = String(name || 'G').trim().split(/\s+/).filter(Boolean);
    if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
    return String(name || 'G').slice(0, 2).toUpperCase();
  }

  function formatDateID(iso) {
    if (!iso) return '-';
    const parts = String(iso).slice(0, 10).split('-');
    if (parts.length !== 3) return iso;
    const bulan = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
    return `${Number(parts[2])} ${bulan[Number(parts[1]) - 1] || parts[1]} ${parts[0]}`;
  }

  function todayISO() {
    const d = new Date();
    const off = d.getTimezoneOffset();
    return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
  }

  function showLoading(text = 'Memuat data...') {
    $('global-loading-text').textContent = text;
    $('global-loading').classList.remove('hidden');
  }
  function hideLoading() {
    $('global-loading').classList.add('hidden');
  }

  const DEFAULT_LOGO_DATA_URI = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 128 128'%3E%3Cdefs%3E%3ClinearGradient id='bg' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%2310b981'/%3E%3Cstop offset='55%25' stop-color='%230d9488'/%3E%3Cstop offset='100%25' stop-color='%230f4c5c'/%3E%3C/linearGradient%3E%3ClinearGradient id='gold' x1='0' y1='0' x2='1' y2='1'%3E%3Cstop offset='0%25' stop-color='%23fef08a'/%3E%3Cstop offset='100%25' stop-color='%23f59e0b'/%3E%3C/linearGradient%3E%3C/defs%3E%3Crect width='128' height='128' rx='30' fill='url(%23bg)'/%3E%3Crect x='6' y='6' width='116' height='116' rx='25' fill='none' stroke='%23ffffff' stroke-opacity='0.24' stroke-width='2.5'/%3E%3Cpath d='M30 36c0-5 4-9 9-9h21c6 0 11 4 12 9 1-5 6-9 12-9h15c5 0 9 4 9 9v52c0 4-3 7-7 7H78c-6 0-11 3-14 7-3-4-8-7-14-7H37c-4 0-7-3-7-7V36z' fill='%23ffffff' fill-opacity='0.14' stroke='%23ffffff' stroke-width='5' stroke-linejoin='round'/%3E%3Cline x1='64' y1='35' x2='64' y2='99' stroke='%23ffffff' stroke-width='4' stroke-linecap='round'/%3E%3Cpath d='M42 50h13M42 62h13M42 74h10' stroke='%23d1fae5' stroke-width='4.5' stroke-linecap='round'/%3E%3Cpath d='M75 50h14M75 62h14' stroke='%23fef08a' stroke-width='4.5' stroke-linecap='round'/%3E%3Cpath d='M84 74l4 8 9 1-6.5 6 1.5 9-8-4.5-8 4.5 1.5-9-6.5-6 9-1z' fill='url(%23gold)'/%3E%3C/svg%3E";
  const BRAND_PREFS_KEY = 'jurnalku_brand_prefs';

  function getBrandPrefs() {
    let cached = {};
    try { cached = JSON.parse(localStorage.getItem(BRAND_PREFS_KEY) || '{}'); } catch (_) {}
    const cfg = state.pengaturan || {};
    const logoUrl = (cfg.logo_url !== undefined && cfg.logo_url !== null && cfg.logo_url !== '')
      ? String(cfg.logo_url).trim()
      : (cached.logo_url || '');
    const temaLogin = (cfg.tema_login || cached.tema_login || 'gunung').trim();
    return { logoUrl, temaLogin };
  }

  function applyBrandingAndTheme() {
    const { logoUrl, temaLogin } = getBrandPrefs();
    const activeSrc = logoUrl || DEFAULT_LOGO_DATA_URI;

    const fav = $('app-favicon');
    if (fav) fav.href = activeSrc;
    const appleFav = $('app-apple-icon');
    if (appleFav) appleFav.href = activeSrc;

    const imgHtml = `<img src="${activeSrc}" alt="Logo Aplikasi" />`;
    const loginLogo = $('login-logo');
    if (loginLogo) {
      loginLogo.innerHTML = imgHtml;
      loginLogo.classList.toggle('has-custom-logo', Boolean(logoUrl));
    }
    const topbarLogo = $('topbar-logo');
    if (topbarLogo) {
      topbarLogo.innerHTML = imgHtml;
      topbarLogo.classList.toggle('has-custom-logo', Boolean(logoUrl));
    }

    const loginView = $('view-login');
    if (loginView) {
      loginView.classList.remove('theme-gunung', 'theme-pantai');
      loginView.classList.add(temaLogin === 'pantai' ? 'theme-pantai' : 'theme-gunung');
    }
  }

  function hideSplashScreen(minElapsedMs = 420) {
    const splash = $('splash-screen');
    if (!splash) return;
    const elapsed = Date.now() - (window.__jurnalkuBootStart || Date.now());
    const wait = Math.max(0, minElapsedMs - elapsed);
    setTimeout(() => {
      splash.classList.add('fade-out');
      setTimeout(() => splash.classList.add('hidden'), 460);
    }, wait);
  }

  function compressLogoFile(file) {
    return new Promise((resolve, reject) => {
      if (!file) return reject(new Error('File gambar tidak ditemukan.'));
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Gagal membaca file logo.'));
      reader.onload = () => {
        if (file.type === 'image/svg+xml' && String(reader.result).length < 120000) {
          return resolve(reader.result);
        }
        const img = new Image();
        img.onerror = () => reject(new Error('Format gambar tidak didukung. Gunakan PNG, JPG, atau WEBP.'));
        img.onload = () => {
          const maxDim = 256;
          const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/png'));
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  function toast(msg, type = 'info') {
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    const ic = type === 'success' ? icon('checkCircle') : (type === 'error' ? icon('close') : icon('spark'));
    el.innerHTML = `${ic}<span>${esc(msg)}</span>`;
    $('toast-container').appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 3000);
  }

  function setView(viewName) {
    ['view-setup', 'view-login'].forEach((id) => $(id).classList.add('hidden'));
    $('app-shell').classList.add('hidden');
    ['view-mapel', 'view-kelas', 'view-workspace'].forEach((id) => $(id).classList.add('hidden'));

    if (viewName === 'setup') {
      $('view-setup').classList.remove('hidden');
    } else if (viewName === 'login') {
      $('view-login').classList.remove('hidden');
    } else {
      $('app-shell').classList.remove('hidden');
      $('view-' + viewName).classList.remove('hidden');
    }
  }

  function hydrateStaticIcons() {
    $('setup-logo').innerHTML = icon('database', 'icon-lg');
    applyBrandingAndTheme();
    $('login-guru-label').innerHTML = `${icon('users', 'icon-sm')} Pilih Guru (Opsional)`;
    $('btn-open-settings').innerHTML = `${icon('settings', 'icon-sm')} Pengaturan Data`;
    $('btn-logout').innerHTML = `${icon('logout', 'icon-sm')} Keluar`;
    $('btn-back-to-mapel').innerHTML = `${icon('back', 'icon-sm')} Daftar Mapel`;
    $('btn-back-to-kelas').innerHTML = `${icon('back', 'icon-sm')} Daftar Kelas`;
    $('btn-open-materi-modal').innerHTML = `${icon('layers', 'icon-sm')} Kelola Materi &amp; TP`;
    $('tab-btn-jurnal').innerHTML = `${icon('clipboard', 'icon-sm')} Jurnal &amp; Presensi`;
    $('tab-btn-leger').innerHTML = `${icon('table', 'icon-sm')} Leger Nilai`;
    $('tab-btn-cetak').innerHTML = `${icon('printer', 'icon-sm')} Cetak Jurnal`;
    $('presensi-panel-title').innerHTML = `<span class="title-icon-chip">${icon('userCheck', 'icon-sm')}</span> Presensi Siswa`;
    $('jurnal-panel-title').innerHTML = `<span class="title-icon-chip">${icon('pen', 'icon-sm')}</span> Jurnal Mengajar`;
    $('presensi-search-icon').innerHTML = icon('search', 'icon-sm');
    $('j-sec-waktu-title').innerHTML = `${icon('calendar', 'icon-sm')} Jadwal &amp; Jenis Pertemuan`;
    $('j-sec-tp-title').innerHTML = `${icon('layers', 'icon-sm')} Materi Inti &amp; Tujuan Pembelajaran (TP)`;
    $('j-sec-kegiatan-title').innerHTML = `${icon('fileText', 'icon-sm')} Uraian Pembelajaran &amp; Refleksi`;
    $('btn-semua-hadir').innerHTML = `${icon('check', 'icon-sm')} Semua Hadir`;
    $('btn-hapus-sesi').innerHTML = `${icon('trash', 'icon-sm')} Hapus Pertemuan`;
    $('btn-shortcut-materi').innerHTML = `${icon('plus', 'icon-sm')} Kelola Materi &amp; TP`;
    $('btn-save-sesi-desktop').innerHTML = `${icon('save', 'icon-sm')} Simpan Pertemuan`;
    $('btn-isi-massal').innerHTML = `${icon('spark', 'icon-sm')} Isi Massal TP`;
    $('btn-open-import-nilai').innerHTML = `${icon('upload', 'icon-sm')} Import Excel`;
    $('btn-export-leger').innerHTML = `${icon('download', 'icon-sm')} Export Excel`;
    $('btn-save-leger').innerHTML = `${icon('save', 'icon-sm')} Simpan Leger`;
    $('btn-export-jurnal-xlsx').innerHTML = `${icon('download', 'icon-sm')} Export Excel`;
    $('btn-print-now').innerHTML = `${icon('printer', 'icon-sm')} Cetak / Simpan PDF`;
    $('print-paper-label').innerHTML = `${icon('printer', 'icon-sm')} Kertas:`;
  }

  // =========================================================================
  // BOOTSTRAP & SESI LOGIN
  // =========================================================================
  async function boot() {
    window.__jurnalkuBootStart = Date.now();
    hydrateStaticIcons();
    bindGlobalEvents();
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }

    if (!API.isConfigured()) {
      openSetupView();
      hideSplashScreen(350);
      return;
    }

    try {
      API.initClient();
      const [pengaturan, guruList] = await Promise.all([
        API.getPengaturan(),
        API.getGuruPublik()
      ]);
      state.pengaturan = pengaturan;
      state.guruList = guruList;
      applyBrandingAndTheme();
      renderLoginMetadata();

      const saved = loadSavedSession();
      if (saved && guruList.some((g) => g.id === saved.id && g.aktif)) {
        state.currentUser = saved;
        await enterDashboard(true);
      } else {
        clearSavedSession();
        setView('login');
      }
    } catch (err) {
      toast(err.message || 'Gagal memuat data awal. Periksa koneksi internet Anda.', 'error');
      openSetupView();
    } finally {
      hideLoading();
      hideSplashScreen(480);
    }
  }

  function openSetupView() {
    const creds = API.getCredentials();
    $('setup-url').value = creds.url.includes('MASUKKAN_') ? '' : creds.url;
    $('setup-key').value = creds.key.includes('MASUKKAN_') ? '' : creds.key;
    setView('setup');
  }

  function loadSavedSession() {
    try {
      const raw = JSON.parse(localStorage.getItem(SESSION_KEY) || 'null');
      if (!raw || !raw.user || !raw.expiresAt) return null;
      if (Date.now() > raw.expiresAt) return null;
      return raw.user;
    } catch (_) { return null; }
  }

  function saveSession(user) {
    const hours = (window.JURNALKU_CONFIG && window.JURNALKU_CONFIG.SESSION_HOURS) || 12;
    localStorage.setItem(SESSION_KEY, JSON.stringify({
      user,
      expiresAt: Date.now() + hours * 3600 * 1000
    }));
  }

  function clearSavedSession() {
    localStorage.removeItem(SESSION_KEY);
  }

  // =========================================================================
  // LOGIN PIN (ANTI-KEDIP)
  // =========================================================================
  function renderLoginMetadata() {
    const p = state.pengaturan;
    $('login-school-subtitle').textContent = p ? p.nama_sekolah : 'Manajemen Mengajar Guru';
    $('login-period-pill').innerHTML = `${icon('calendar', 'icon-sm')} TA ${esc(p ? p.tahun_ajaran_aktif : '2026/2027')} • Semester ${esc(p ? p.semester_aktif : 'Ganjil')}`;
    const sel = $('login-guru-select');
    const current = sel.value;
    sel.innerHTML = '<option value="">-- Deteksi Otomatis dari PIN --</option>' +
      state.guruList.filter((g) => g.aktif).map((g) => `<option value="${esc(g.id)}">${esc(g.nama)}</option>`).join('');
    if (current) sel.value = current;
  }

  function updatePinDotsDOM() {
    const dots = $('pin-dots').querySelectorAll('.pin-dot');
    dots.forEach((dot, idx) => {
      dot.classList.toggle('filled', idx < state.pinValue.length);
    });
  }

  async function handlePinInput(digit) {
    if (state.pinBusy || state.pinValue.length >= 4) return;
    $('pin-msg').textContent = '';
    state.pinValue += digit;
    updatePinDotsDOM();
    if (state.pinValue.length === 4) {
      await verifyPin();
    }
  }

  function handlePinAction(action) {
    if (state.pinBusy) return;
    $('pin-msg').textContent = '';
    if (action === 'clear') state.pinValue = '';
    if (action === 'back') state.pinValue = state.pinValue.slice(0, -1);
    updatePinDotsDOM();
  }

  async function verifyPin() {
    state.pinBusy = true;
    const guruId = $('login-guru-select').value || null;
    try {
      const user = await API.loginPin(state.pinValue, guruId);
      if (!user) {
        $('pin-msg').textContent = 'PIN salah atau akun tidak aktif. Coba lagi.';
        $('pin-dots').classList.remove('shake');
        void $('pin-dots').offsetWidth;
        $('pin-dots').classList.add('shake');
        state.pinValue = '';
        updatePinDotsDOM();
        return;
      }
      state.currentUser = user;
      saveSession(user);
      state.pinValue = '';
      updatePinDotsDOM();
      toast(`Selamat datang, ${user.nama}!`, 'success');
      await enterDashboard();
    } catch (err) {
      $('pin-msg').textContent = err.message || 'Gagal memverifikasi PIN.';
      state.pinValue = '';
      updatePinDotsDOM();
    } finally {
      state.pinBusy = false;
    }
  }

  // =========================================================================
  // DASHBOARD MAPEL & PILIH KELAS (KAYA IKON & HERO BANNER)
  // =========================================================================
  async function enterDashboard(silentSplash = false) {
    if (!silentSplash) showLoading('Memuat jadwal & kelas Anda...');
    applyBrandingAndTheme();
    try {
      const p = state.pengaturan;
      $('topbar-school').textContent = p.nama_sekolah || 'JurnalKu';
      $('topbar-period').textContent = `TA ${p.tahun_ajaran_aktif} • Semester ${p.semester_aktif}`;
      $('topbar-guru-name').innerHTML = `<span class="guru-avatar">${esc(getInitials(state.currentUser.nama))}</span><span class="guru-name-text">${esc(state.currentUser.nama)}</span>`;

      const [penugasan, siswaCounts] = await Promise.all([
        API.getPenugasan({
          guru_id: state.currentUser.id,
          tahun_ajaran: p.tahun_ajaran_aktif,
          semester: p.semester_aktif
        }),
        API.getAllSiswaCounts()
      ]);
      state.penugasan = penugasan;
      state.siswaCounts = siswaCounts;
      state.sesiCounts = await API.getSesiCountsByPenugasanIds(penugasan.map((x) => x.id));

      renderDashboardMapel();
      setView('mapel');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoading();
    }
  }

  function renderDashboardMapel() {
    const p = state.pengaturan;
    const mapelMap = new Map();
    let totalSesiAll = 0;

    state.penugasan.forEach((item) => {
      if (!item.mapel || !item.kelas) return;
      const sesiCnt = state.sesiCounts[item.id] || 0;
      totalSesiAll += sesiCnt;
      if (!mapelMap.has(item.mapel.id)) {
        mapelMap.set(item.mapel.id, { mapel: item.mapel, kelasList: [], totalSesi: 0 });
      }
      const entry = mapelMap.get(item.mapel.id);
      entry.kelasList.push(item);
      entry.totalSesi += sesiCnt;
    });

    // Render Hero Banner
    $('dashboard-hero').innerHTML = `
      <div style="position:relative; z-index:1;">
        <div class="hero-greeting">${icon('spark', 'icon-sm')} ${esc(getGreeting())} • ${esc(p.nama_sekolah)}</div>
        <h2 class="hero-title">${esc(state.currentUser.nama)}</h2>
        <p class="hero-sub">Tahun Ajaran ${esc(p.tahun_ajaran_aktif)} • Semester ${esc(p.semester_aktif)} — Pilih mata pelajaran untuk mulai mencatat jurnal &amp; presensi.</p>
      </div>
      <div class="hero-stats">
        <div class="hero-stat-box">
          <div class="hero-stat-icon">${icon('book', 'icon-md')}</div>
          <div>
            <div class="hero-stat-val">${mapelMap.size}</div>
            <div class="hero-stat-lbl">Mapel</div>
          </div>
        </div>
        <div class="hero-stat-box">
          <div class="hero-stat-icon">${icon('school', 'icon-md')}</div>
          <div>
            <div class="hero-stat-val">${state.penugasan.length}</div>
            <div class="hero-stat-lbl">Kelas</div>
          </div>
        </div>
        <div class="hero-stat-box">
          <div class="hero-stat-icon">${icon('calendar', 'icon-md')}</div>
          <div>
            <div class="hero-stat-val">${totalSesiAll}</div>
            <div class="hero-stat-lbl">Pertemuan</div>
          </div>
        </div>
      </div>
    `;

    $('mapel-section-title').innerHTML = `${icon('grid', 'icon-md')} Mata Pelajaran Anda`;
    $('mapel-count-badge').textContent = `${mapelMap.size} Mapel Aktif`;

    const grid = $('mapel-grid');
    if (mapelMap.size === 0) {
      grid.innerHTML = `
        <div class="card" style="padding:28px; grid-column:1/-1; text-align:center;">
          <div class="brand-mark" style="margin-bottom:12px;">${icon('book', 'icon-lg')}</div>
          <h3 style="margin:0 0 6px;">Belum Ada Penugasan Mengajar</h3>
          <p class="muted" style="margin:0 0 16px;">Tambahkan mata pelajaran, kelas, dan penugasan mengajar melalui menu <strong>Pengaturan Data</strong>.</p>
          <button type="button" class="btn btn-primary" id="btn-empty-open-settings">${icon('settings', 'icon-sm')} Buka Pengaturan Data</button>
        </div>
      `;
      $('btn-empty-open-settings').addEventListener('click', () => openSettingsModal('guru'));
      return;
    }

    grid.innerHTML = Array.from(mapelMap.values()).map(({ mapel, kelasList, totalSesi }) => {
      const theme = mapel.tema_warna || 'sage';
      const iconName = window.getMapelIconName ? window.getMapelIconName(mapel.kode, mapel.nama) : 'book';
      const kelasChips = kelasList
        .sort((a, b) => a.kelas.nama.localeCompare(b.kelas.nama))
        .map((k) => `<span class="badge badge-${esc(theme)}">${esc(k.kelas.nama)}</span>`).join('');
      return `
        <button type="button" class="select-card theme-${esc(theme)}" data-mapel-id="${esc(mapel.id)}">
          <div class="select-card-top">
            <div class="card-icon-box">${icon(iconName, 'icon-lg')}</div>
            <span class="badge badge-${esc(theme)}">${esc(mapel.kode)}</span>
          </div>
          <div>
            <h3 class="select-card-title">${esc(mapel.nama)}</h3>
            <p class="small muted" style="margin:4px 0 0;">${kelasList.length} kelas diampu • ${totalSesi} pertemuan tercatat</p>
          </div>
          <div class="select-card-meta">${kelasChips}</div>
          <div class="select-card-foot">
            <span>Pilih Kelas</span>
            ${icon('arrowRight', 'icon-sm')}
          </div>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('[data-mapel-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-mapel-id');
        const found = state.penugasan.find((x) => x.mapel && x.mapel.id === id);
        if (found) {
          state.selectedMapel = found.mapel;
          renderKelasView();
          setView('kelas');
        }
      });
    });
  }

  function renderKelasView() {
    const m = state.selectedMapel;
    const theme = m.tema_warna || 'sage';
    const iconName = window.getMapelIconName ? window.getMapelIconName(m.kode, m.nama) : 'book';
    const items = state.penugasan
      .filter((x) => x.mapel && x.mapel.id === m.id && x.kelas)
      .sort((a, b) => (a.kelas.tingkat - b.kelas.tingkat) || a.kelas.nama.localeCompare(b.kelas.nama));

    const headerIcon = $('kelas-header-icon');
    headerIcon.className = `ws-subject-icon theme-${theme}`;
    headerIcon.innerHTML = icon(iconName, 'icon-md');

    $('kelas-page-title').textContent = `${m.nama} (${m.kode})`;
    $('kelas-page-sub').textContent = `${items.length} kelas tersedia untuk Tahun Ajaran ${state.pengaturan.tahun_ajaran_aktif} Semester ${state.pengaturan.semester_aktif}.`;

    const grid = $('kelas-grid');
    grid.innerHTML = items.map((p) => {
      const jmlSiswa = state.siswaCounts[p.kelas.id] || 0;
      const jmlSesi = state.sesiCounts[p.id] || 0;
      return `
        <button type="button" class="select-card theme-${esc(theme)}" data-penugasan-id="${esc(p.id)}">
          <div class="select-card-top">
            <div class="class-badge-box">${esc(p.kelas.nama)}</div>
            <span class="badge badge-${esc(theme)}">${icon('graduation', 'icon-sm')} Tingkat ${p.kelas.tingkat}</span>
          </div>
          <div>
            <h3 class="select-card-title">Kelas ${esc(p.kelas.nama)}</h3>
            <p class="small muted" style="margin:3px 0 0;">${esc(m.nama)}</p>
          </div>
          <div class="select-card-meta">
            <span class="badge">${icon('users', 'icon-sm')} ${jmlSiswa} Siswa Aktif</span>
            <span class="badge badge-sage">${icon('calendar', 'icon-sm')} ${jmlSesi} Pertemuan</span>
          </div>
          <div class="select-card-foot">
            <span>Buka Jurnal, Presensi &amp; Nilai</span>
            ${icon('arrowRight', 'icon-sm')}
          </div>
        </button>
      `;
    }).join('');

    grid.querySelectorAll('[data-penugasan-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const pid = btn.getAttribute('data-penugasan-id');
        const pen = state.penugasan.find((x) => x.id === pid);
        if (pen) openWorkspace(pen);
      });
    });
  }

  // =========================================================================
  // WORKSPACE KELAS
  // =========================================================================
  async function openWorkspace(penugasan) {
    state.selectedPenugasan = penugasan;
    state.activeTab = 'jurnal';
    state.mobileSegment = 'presensi';
    state.sessionNavExpanded = false;
    state.nilaiDirty = {};

    showLoading(`Membuka ${penugasan.mapel.kode} — Kelas ${penugasan.kelas.nama}...`);
    try {
      const [materiList, siswaList, sesiList, nilaiRows] = await Promise.all([
        API.getMateriDanTP(penugasan.mapel.id, penugasan.kelas.tingkat, penugasan.semester),
        API.getSiswaByKelas(penugasan.kelas.id),
        API.getSesiByPenugasan(penugasan.id),
        API.getNilaiByPenugasan(penugasan.id)
      ]);

      state.materiList = materiList;
      state.siswaList = siswaList;
      state.sesiList = sesiList;

      state.nilaiMap = {};
      nilaiRows.forEach((n) => {
        state.nilaiMap[`${n.siswa_id}__${n.tp_id}`] = n.skor;
      });

      if (state.sesiList.length === 0) {
        const created = await API.createSesiBaru(penugasan.id, 1, todayISO());
        state.sesiList = [created];
        state.sesiCounts[penugasan.id] = 1;
      }
      state.activeSesiId = state.sesiList[state.sesiList.length - 1].id;

      renderWorkspaceHeader();
      loadActiveSesiIntoDraft();
      switchWorkspaceTab('jurnal');
      setView('workspace');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoading();
    }
  }

  function renderWorkspaceHeader() {
    const p = state.selectedPenugasan;
    const theme = p.mapel.tema_warna || 'sage';
    const iconName = window.getMapelIconName ? window.getMapelIconName(p.mapel.kode, p.mapel.nama) : 'book';
    const totalTP = state.materiList.reduce((acc, m) => acc + (m.tujuan_pembelajaran || []).length, 0);

    const wsIcon = $('ws-subject-icon');
    wsIcon.className = `ws-subject-icon theme-${theme}`;
    wsIcon.innerHTML = icon(iconName, 'icon-md');

    $('ws-title').textContent = `${p.mapel.kode} — Kelas ${p.kelas.nama}`;
    $('ws-tingkat-badge').className = `badge badge-${theme}`;
    $('ws-tingkat-badge').textContent = `Tingkat ${p.kelas.tingkat} • ${p.semester}`;
    $('btn-open-materi-modal').innerHTML = `${icon('layers', 'icon-sm')} Kelola Materi &amp; TP <span class="badge" style="padding:1px 7px; font-size:11px;">${state.materiList.length}M · ${totalTP}TP</span>`;
  }

  function switchWorkspaceTab(tab) {
    state.activeTab = tab;
    document.querySelectorAll('.ws-tab').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-tab') === tab);
    });
    $('panel-tab-jurnal').classList.toggle('hidden', tab !== 'jurnal');
    $('panel-tab-leger').classList.toggle('hidden', tab !== 'leger');
    $('panel-tab-cetak').classList.toggle('hidden', tab !== 'cetak');

    if (tab === 'jurnal') {
      renderSessionNav();
      renderPresensiPanel();
      renderJurnalForm();
      applyMobileSegmentUI();
    } else if (tab === 'leger') {
      renderLegerTab();
    } else if (tab === 'cetak') {
      renderPrintPreview();
    }
  }

  // =========================================================================
  // NAVIGATOR PERTEMUAN
  // =========================================================================
  function getActiveSesi() {
    return state.sesiList.find((s) => s.id === state.activeSesiId) || state.sesiList[0] || null;
  }

  function renderSessionNav() {
    const active = getActiveSesi();
    if (!active) return;
    const idx = state.sesiList.findIndex((s) => s.id === active.id);
    const total = state.sesiList.length;

    let expandedHtml = '';
    if (state.sessionNavExpanded) {
      const ranges = [{ key: 'all', label: `Semua (${total})` }];
      if (total > 15) {
        ranges.push({ key: '1-15', label: 'P1–P15' });
        ranges.push({ key: '16-30', label: 'P16–P30' });
        if (total > 30) ranges.push({ key: '31+', label: 'P31+' });
      }
      const filtered = state.sesiList.filter((s) => {
        if (state.sessionRange === '1-15') return s.pertemuan_ke >= 1 && s.pertemuan_ke <= 15;
        if (state.sessionRange === '16-30') return s.pertemuan_ke >= 16 && s.pertemuan_ke <= 30;
        if (state.sessionRange === '31+') return s.pertemuan_ke >= 31;
        return true;
      });
      expandedHtml = `
        <div class="session-expanded">
          <div class="session-range-tabs">
            ${ranges.map((r) => `<button type="button" class="btn btn-sm ${state.sessionRange === r.key ? 'btn-primary' : ''}" data-range="${r.key}">${r.label}</button>`).join('')}
          </div>
          <div class="session-grid">
            ${filtered.map((s) => {
              const filled = Boolean((s.kegiatan && s.kegiatan.trim()) || (s.materi_ringkas && s.materi_ringkas.trim()));
              return `
                <button type="button" class="session-pill ${s.id === active.id ? 'active' : ''}" data-sesi-id="${esc(s.id)}">
                  <div class="session-pill-top">
                    <span class="session-pill-num">Pertemuan ${s.pertemuan_ke}</span>
                    ${filled ? '<span class="session-pill-dot" title="Jurnal terisi"></span>' : ''}
                  </div>
                  <span class="session-pill-date">${esc(formatDateID(s.tanggal))}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>
      `;
    }

    $('session-nav').innerHTML = `
      <div class="session-nav-bar">
        <div class="session-nav-controls">
          <span class="badge badge-sage">${icon('calendar', 'icon-sm')} Pertemuan</span>
          <button type="button" class="btn btn-icon btn-sm" id="btn-prev-sesi" ${idx <= 0 ? 'disabled' : ''} title="Pertemuan sebelumnya">${icon('chevronLeft', 'icon-sm')}</button>
          <select id="select-sesi-jump" class="select session-select">
            ${state.sesiList.map((s) => `<option value="${esc(s.id)}" ${s.id === active.id ? 'selected' : ''}>Pertemuan ${s.pertemuan_ke} — ${esc(formatDateID(s.tanggal))}</option>`).join('')}
          </select>
          <button type="button" class="btn btn-icon btn-sm" id="btn-next-sesi" ${idx >= total - 1 ? 'disabled' : ''} title="Pertemuan berikutnya">${icon('chevronRight', 'icon-sm')}</button>
          <span class="badge">Total ${total} Sesi</span>
        </div>
        <div class="session-nav-controls">
          <button type="button" class="btn btn-sm" id="btn-toggle-nav-expand">${icon('expand', 'icon-sm')} ${state.sessionNavExpanded ? 'Ringkas' : 'Lihat Semua'}</button>
          <button type="button" class="btn btn-primary btn-sm" id="btn-add-sesi">${icon('plus', 'icon-sm')} Pertemuan Baru</button>
        </div>
      </div>
      ${expandedHtml}
    `;

    $('btn-prev-sesi').addEventListener('click', () => {
      if (idx > 0) selectSesi(state.sesiList[idx - 1].id);
    });
    $('btn-next-sesi').addEventListener('click', () => {
      if (idx < total - 1) selectSesi(state.sesiList[idx + 1].id);
    });
    $('select-sesi-jump').addEventListener('change', (e) => selectSesi(e.target.value));
    $('btn-toggle-nav-expand').addEventListener('click', () => {
      state.sessionNavExpanded = !state.sessionNavExpanded;
      renderSessionNav();
    });
    $('btn-add-sesi').addEventListener('click', createNextSesi);

    $('session-nav').querySelectorAll('[data-range]').forEach((b) => {
      b.addEventListener('click', () => {
        state.sessionRange = b.getAttribute('data-range');
        renderSessionNav();
      });
    });
    $('session-nav').querySelectorAll('[data-sesi-id]').forEach((b) => {
      b.addEventListener('click', () => selectSesi(b.getAttribute('data-sesi-id')));
    });
  }

  function selectSesi(sesiId) {
    state.activeSesiId = sesiId;
    loadActiveSesiIntoDraft();
    renderSessionNav();
    renderPresensiPanel();
    renderJurnalForm();
    applyMobileSegmentUI();
  }

  async function createNextSesi() {
    const p = state.selectedPenugasan;
    const maxPert = state.sesiList.reduce((acc, s) => Math.max(acc, s.pertemuan_ke), 0);
    showLoading(`Membuat Pertemuan ${maxPert + 1}...`);
    try {
      const created = await API.createSesiBaru(p.id, maxPert + 1, todayISO());
      state.sesiList.push(created);
      state.sesiCounts[p.id] = state.sesiList.length;
      state.activeSesiId = created.id;
      loadActiveSesiIntoDraft();
      renderSessionNav();
      renderPresensiPanel();
      renderJurnalForm();
      applyMobileSegmentUI();
      toast(`Pertemuan ${created.pertemuan_ke} siap diisi.`, 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoading();
    }
  }

  function loadActiveSesiIntoDraft() {
    const sesi = getActiveSesi();
    if (!sesi) return;
    state.presensiDraft = {};
    state.presensiNotesOpen = {};
    const existingMap = {};
    (sesi.presensi || []).forEach((pr) => { existingMap[pr.siswa_id] = pr; });
    getActiveSiswa().forEach((sw) => {
      const found = existingMap[sw.id];
      state.presensiDraft[sw.id] = {
        status: found ? found.status : 'H',
        catatan: found ? (found.catatan || '') : ''
      };
      if (found && found.catatan) state.presensiNotesOpen[sw.id] = true;
    });
    state.tpCheckedSet = new Set((sesi.sesi_tp || []).map((x) => x.tp_id));
  }

  function getActiveSiswa() {
    return state.siswaList.filter((s) => s.status === 'aktif');
  }

  // =========================================================================
  // PRESENSI (1-KETUK TANPA RE-RENDER) & RINGKASAN MINI MOBILE
  // =========================================================================
  function calcPresensiStats() {
    const counts = { H: 0, S: 0, I: 0, A: 0, D: 0 };
    const absentNames = [];
    getActiveSiswa().forEach((sw) => {
      const item = state.presensiDraft[sw.id] || { status: 'H', catatan: '' };
      counts[item.status] = (counts[item.status] || 0) + 1;
      if (item.status !== 'H') {
        absentNames.push(`${sw.nama.split(' ')[0]} (${item.status})`);
      }
    });
    return { counts, absentNames };
  }

  function updatePresensiStatsDOM() {
    const { counts, absentNames } = calcPresensiStats();
    $('presensi-stats').innerHTML = STATUS_CYCLE.map((st) => `
      <span class="stat-pill ${st}">
        <span>${counts[st]}</span>
        <small>${STATUS_LABEL[st]}</small>
      </span>
    `).join('');

    const total = getActiveSiswa().length;
    $('mob-seg-presensi').innerHTML = `${icon('userCheck', 'icon-sm')} Presensi (${counts.H}/${total})`;
    $('mob-seg-jurnal').innerHTML = `${icon('pen', 'icon-sm')} Jurnal Mengajar`;

    if (absentNames.length === 0) {
      $('mobile-mini-absence-text').innerHTML = `<strong>Presensi:</strong> Semua siswa hadir (${counts.H}/${total}).`;
      $('mobile-mini-absence').style.background = 'var(--sage-soft)';
      $('mobile-mini-absence').style.borderColor = 'var(--sage-border)';
    } else {
      const preview = absentNames.slice(0, 4).join(', ') + (absentNames.length > 4 ? ` +${absentNames.length - 4} lainnya` : '');
      $('mobile-mini-absence-text').innerHTML = `<strong>Tidak Hadir (${absentNames.length}):</strong> ${esc(preview)}`;
      $('mobile-mini-absence').style.background = 'var(--amber-soft)';
      $('mobile-mini-absence').style.borderColor = 'var(--amber-border)';
    }
  }

  function renderPresensiPanel() {
    updatePresensiStatsDOM();
    renderPresensiList();
  }

  function renderPresensiList() {
    const keyword = ($('presensi-search').value || '').trim().toLowerCase();
    const list = getActiveSiswa().filter((sw) =>
      !keyword || sw.nama.toLowerCase().includes(keyword) || (sw.nis || '').toLowerCase().includes(keyword)
    );
    const box = $('presensi-list');

    if (getActiveSiswa().length === 0) {
      box.innerHTML = `
        <div style="text-align:center; padding:26px 14px;">
          <div class="brand-mark" style="width:46px; height:46px; margin-bottom:10px;">${icon('users', 'icon-md')}</div>
          <p class="muted small" style="margin:0 0 12px;">Belum ada siswa aktif di kelas ini.</p>
          <button type="button" class="btn btn-sm btn-primary" id="btn-empty-add-siswa">${icon('plus', 'icon-sm')} Tambah / Import Siswa</button>
        </div>
      `;
      $('btn-empty-add-siswa').addEventListener('click', () => openSettingsModal('siswa', state.selectedPenugasan.kelas.id));
      return;
    }
    if (list.length === 0) {
      box.innerHTML = '<p class="muted small" style="text-align:center; padding:18px;">Siswa tidak ditemukan.</p>';
      return;
    }

    box.innerHTML = list.map((sw, idx) => {
      const d = state.presensiDraft[sw.id] || { status: 'H', catatan: '' };
      const noteOpen = Boolean(state.presensiNotesOpen[sw.id]);
      const hasNote = Boolean(d.catatan && d.catatan.trim());
      return `
        <div class="presensi-row ${d.status !== 'H' ? 'non-hadir' : ''}" data-siswa-id="${esc(sw.id)}">
          <div class="presensi-row-main">
            <span class="student-avatar jk-${esc(sw.jenis_kelamin || 'L')}">${idx + 1}</span>
            <div class="presensi-info">
              <div class="presensi-name">${esc(sw.nama)}</div>
              <div class="presensi-sub">${sw.nis ? 'NIS ' + esc(sw.nis) + ' • ' : ''}${sw.jenis_kelamin === 'P' ? 'Perempuan' : 'Laki-laki'}</div>
            </div>
            <div class="presensi-actions">
              <button type="button" class="status-btn st-${d.status}" data-action="cycle" title="${STATUS_LABEL[d.status]} (Ketuk untuk ubah)">${d.status}</button>
              <button type="button" class="note-toggle-btn ${hasNote ? 'has-note' : ''}" data-action="note" title="Catatan siswa">${icon('note', 'icon-sm')}</button>
            </div>
          </div>
          <input type="text" class="input presensi-note-input ${noteOpen ? '' : 'hidden'}" data-action="note-input" value="${esc(d.catatan)}" placeholder="Catatan khusus (misal: izin lomba, sakit demam)..." />
        </div>
      `;
    }).join('');
  }

  function updatePresensiRowDOM(rowEl, siswaId) {
    const d = state.presensiDraft[siswaId];
    rowEl.classList.toggle('non-hadir', d.status !== 'H');
    const stBtn = rowEl.querySelector('[data-action="cycle"]');
    stBtn.className = `status-btn st-${d.status}`;
    stBtn.textContent = d.status;
    stBtn.title = `${STATUS_LABEL[d.status]} (Ketuk untuk ubah)`;

    const noteBtn = rowEl.querySelector('[data-action="note"]');
    noteBtn.classList.toggle('has-note', Boolean(d.catatan && d.catatan.trim()));
    const noteInp = rowEl.querySelector('[data-action="note-input"]');
    noteInp.classList.toggle('hidden', !state.presensiNotesOpen[siswaId]);

    updatePresensiStatsDOM();
  }

  // =========================================================================
  // FORM JURNAL & CHECKLIST TP
  // =========================================================================
  function renderJurnalForm() {
    const sesi = getActiveSesi();
    if (!sesi) return;
    $('j-tanggal').value = (sesi.tanggal || todayISO()).slice(0, 10);
    $('j-jam').value = sesi.jam_ke || '';
    $('j-jenis').value = sesi.jenis_sesi || 'Tatap Muka';
    $('j-materi-ringkas').value = sesi.materi_ringkas || '';
    $('j-kegiatan').value = sesi.kegiatan || '';
    $('j-catatan').value = sesi.catatan || '';
    $('jurnal-save-status').textContent = `Pertemuan ${sesi.pertemuan_ke} • Siap disimpan`;
    renderTPChecklist();
    if (!$('j-materi-ringkas').value.trim() && state.tpCheckedSet.size > 0) {
      syncMateriPokokFromSelectedTP();
    }
  }

  function renderTPChecklist() {
    const box = $('j-tp-checklist');
    if (state.materiList.length === 0) {
      box.innerHTML = `
        <div class="inline-form-box" style="margin-top:0;">
          <div class="small muted">Belum ada <strong>Materi Inti &amp; TP</strong> untuk mapel &amp; tingkat kelas ini. Klik <strong>Kelola Materi &amp; TP</strong> untuk menambahkan.</div>
        </div>
      `;
      return;
    }

    box.innerHTML = state.materiList.map((m, mIdx) => {
      const tps = m.tujuan_pembelajaran || [];
      const bandClass = `band-${mIdx % 4}`;
      return `
        <div class="tp-group-box ${bandClass}">
          <div class="tp-group-title">
            <span>${esc(m.judul)}</span>
            <span class="badge" style="font-size:11px;">${tps.length} TP</span>
          </div>
          ${tps.length === 0
            ? '<div class="small muted">Belum ada TP pada materi ini.</div>'
            : tps.map((tp) => {
                const isChecked = state.tpCheckedSet.has(tp.id);
                return `
                  <label class="tp-check-item ${isChecked ? 'checked' : ''}">
                    <input type="checkbox" data-tp-id="${esc(tp.id)}" ${isChecked ? 'checked' : ''} />
                    <span class="tp-check-text"><span class="tp-code-pill">${esc(tp.kode)}</span>${esc(tp.deskripsi)}</span>
                  </label>
                `;
              }).join('')}
        </div>
      `;
    }).join('');

    box.querySelectorAll('input[data-tp-id]').forEach((cb) => {
      cb.addEventListener('change', () => {
        const tpId = cb.getAttribute('data-tp-id');
        if (cb.checked) state.tpCheckedSet.add(tpId);
        else state.tpCheckedSet.delete(tpId);
        cb.closest('.tp-check-item').classList.toggle('checked', cb.checked);
        syncMateriPokokFromSelectedTP();
      });
    });
  }

  function syncMateriPokokFromSelectedTP() {
    const selectedMateriTitles = [];
    (state.materiList || []).forEach((m) => {
      const tps = m.tujuan_pembelajaran || [];
      const hasChecked = tps.some((tp) => state.tpCheckedSet.has(tp.id));
      if (hasChecked && m.judul && !selectedMateriTitles.includes(m.judul)) {
        selectedMateriTitles.push(m.judul);
      }
    });
    const inputEl = $('j-materi-ringkas');
    if (inputEl) {
      inputEl.value = selectedMateriTitles.join('; ');
    }
  }

  async function saveActiveSesi() {
    const sesi = getActiveSesi();
    if (!sesi) return;
    const payload = {
      id: sesi.id,
      tanggal: $('j-tanggal').value || todayISO(),
      jam_ke: $('j-jam').value.trim(),
      jenis_sesi: $('j-jenis').value,
      materi_ringkas: $('j-materi-ringkas').value.trim(),
      kegiatan: $('j-kegiatan').value.trim(),
      catatan: $('j-catatan').value.trim()
    };
    const tpIds = Array.from(state.tpCheckedSet);
    const presensiRows = getActiveSiswa().map((sw) => {
      const d = state.presensiDraft[sw.id] || { status: 'H', catatan: '' };
      return { siswa_id: sw.id, status: d.status, catatan: d.catatan || '' };
    });

    showLoading('Menyimpan Jurnal & Presensi...');
    try {
      await API.saveSesiLengkap(payload, tpIds, presensiRows);
      Object.assign(sesi, payload);
      sesi.sesi_tp = tpIds.map((tp_id) => ({ tp_id }));
      sesi.presensi = presensiRows;
      $('jurnal-save-status').textContent = `Tersimpan (${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })})`;
      renderSessionNav();
      toast(`Pertemuan ${sesi.pertemuan_ke} berhasil disimpan.`, 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoading();
    }
  }

  async function deleteActiveSesi() {
    const sesi = getActiveSesi();
    if (!sesi) return;
    if (!confirm(`Hapus Pertemuan ${sesi.pertemuan_ke} (${formatDateID(sesi.tanggal)}) beserta catatan presensinya?`)) return;

    showLoading('Menghapus pertemuan...');
    try {
      await API.deleteSesi(sesi.id);
      state.sesiList = state.sesiList.filter((s) => s.id !== sesi.id);
      if (state.sesiList.length === 0) {
        const created = await API.createSesiBaru(state.selectedPenugasan.id, 1, todayISO());
        state.sesiList = [created];
      }
      state.sesiCounts[state.selectedPenugasan.id] = state.sesiList.length;
      state.activeSesiId = state.sesiList[state.sesiList.length - 1].id;
      loadActiveSesiIntoDraft();
      renderSessionNav();
      renderPresensiPanel();
      renderJurnalForm();
      toast('Pertemuan berhasil dihapus.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoading();
    }
  }

  function applyMobileSegmentUI() {
    const isPresensi = state.mobileSegment === 'presensi';
    $('mob-seg-presensi').classList.toggle('active', isPresensi);
    $('mob-seg-jurnal').classList.toggle('active', !isPresensi);
    $('panel-presensi').classList.toggle('mobile-hidden', !isPresensi);
    $('panel-jurnal').classList.toggle('mobile-hidden', isPresensi);

    const primaryBtn = $('btn-mobile-primary-action');
    if (isPresensi) {
      primaryBtn.innerHTML = `Lanjut Isi Jurnal ${icon('arrowRight', 'icon-sm')}`;
    } else {
      primaryBtn.innerHTML = `${icon('save', 'icon-sm')} Simpan Pertemuan`;
    }
  }

  // =========================================================================
  // MODAL KELOLA MATERI INTI & TP
  // =========================================================================
  function openMateriModal() {
    state.materiEditId = null;
    state.tpEditId = null;
    state.tpAddForMateriId = null;
    renderMateriModal();
    $('modal-root').classList.remove('hidden');
  }

  function renderMateriModal() {
    const p = state.selectedPenugasan;
    const html = `
      <div class="modal modal-lg">
        <div class="modal-head">
          <h3>${icon('layers', 'icon-md')} Kelola Materi Inti &amp; TP — ${esc(p.mapel.kode)} (Tingkat ${p.kelas.tingkat}, ${esc(p.semester)})</h3>
          <button type="button" class="btn btn-icon btn-sm" id="modal-close-btn">${icon('close', 'icon-sm')}</button>
        </div>
        <div class="modal-body">
          <div class="inline-form-box" style="margin-top:0; margin-bottom:16px;">
            <label class="small" style="font-weight:800; display:block; margin-bottom:6px; color:var(--sage-dark);">Tambah Materi Inti Baru</label>
            <div style="display:flex; gap:8px; flex-wrap:wrap;">
              <input type="text" id="new-materi-judul" class="input" style="flex:1; min-width:220px;" placeholder="Contoh: Bab 1 — Permainan Bola Besar / Algoritma & Pemrograman" />
              <button type="button" class="btn btn-primary" id="btn-add-materi">${icon('plus', 'icon-sm')} Tambah Materi</button>
            </div>
          </div>

          ${state.materiList.length === 0
            ? '<p class="muted" style="text-align:center; padding:24px;">Belum ada Materi Inti. Tambahkan materi pertama di atas.</p>'
            : state.materiList.map((m, mIdx) => {
                const isEditM = state.materiEditId === m.id;
                const tps = m.tujuan_pembelajaran || [];
                return `
                  <div class="materi-card">
                    <div class="materi-card-head">
                      ${isEditM ? `
                        <div style="display:flex; gap:6px; flex:1; flex-wrap:wrap;">
                          <input type="text" id="edit-materi-input" class="input" style="flex:1; min-width:220px;" value="${esc(m.judul)}" />
                          <button type="button" class="btn btn-primary btn-sm" data-m-save="${esc(m.id)}">Simpan</button>
                          <button type="button" class="btn btn-sm" data-m-cancel>Batal</button>
                        </div>
                      ` : `
                        <div class="materi-card-title">${mIdx + 1}. ${esc(m.judul)}</div>
                        <div style="display:flex; gap:5px; flex-wrap:wrap;">
                          <button type="button" class="btn btn-icon btn-sm" data-m-up="${mIdx}" ${mIdx === 0 ? 'disabled' : ''} title="Geser naik">${icon('up', 'icon-sm')}</button>
                          <button type="button" class="btn btn-icon btn-sm" data-m-down="${mIdx}" ${mIdx === state.materiList.length - 1 ? 'disabled' : ''} title="Geser turun">${icon('down', 'icon-sm')}</button>
                          <button type="button" class="btn btn-sm" data-m-edit="${esc(m.id)}">${icon('edit', 'icon-sm')} Edit</button>
                          <button type="button" class="btn btn-sm btn-danger" data-m-del="${esc(m.id)}">${icon('trash', 'icon-sm')}</button>
                        </div>
                      `}
                    </div>
                    <div class="materi-card-body">
                      ${tps.map((tp, tIdx) => {
                        const isEditT = state.tpEditId === tp.id;
                        if (isEditT) {
                          return `
                            <div class="inline-form-box" style="margin-bottom:8px;">
                              <div class="grid-2" style="margin-bottom:8px;">
                                <div class="field" style="margin:0;">
                                  <label>Kode TP</label>
                                  <input type="text" id="edit-tp-kode" class="input" value="${esc(tp.kode)}" />
                                </div>
                                <div class="field" style="margin:0;">
                                  <label>Deskripsi Tujuan Pembelajaran</label>
                                  <input type="text" id="edit-tp-desk" class="input" value="${esc(tp.deskripsi)}" />
                                </div>
                              </div>
                              <div style="display:flex; gap:6px; justify-content:flex-end;">
                                <button type="button" class="btn btn-sm" data-tp-cancel>Batal</button>
                                <button type="button" class="btn btn-primary btn-sm" data-tp-save="${esc(tp.id)}" data-tp-materi="${esc(m.id)}">Simpan TP</button>
                              </div>
                            </div>
                          `;
                        }
                        return `
                          <div class="tp-item-row">
                            <div class="tp-item-content">
                              <span class="tp-code-pill">${esc(tp.kode)}</span>${esc(tp.deskripsi)}
                            </div>
                            <div style="display:flex; gap:4px;">
                              <button type="button" class="btn btn-icon btn-sm" data-tp-up="${mIdx}:${tIdx}" ${tIdx === 0 ? 'disabled' : ''} title="Geser naik">${icon('up', 'icon-sm')}</button>
                              <button type="button" class="btn btn-icon btn-sm" data-tp-down="${mIdx}:${tIdx}" ${tIdx === tps.length - 1 ? 'disabled' : ''} title="Geser turun">${icon('down', 'icon-sm')}</button>
                              <button type="button" class="btn btn-icon btn-sm" data-tp-edit="${esc(tp.id)}" title="Edit TP">${icon('edit', 'icon-sm')}</button>
                              <button type="button" class="btn btn-icon btn-sm btn-danger" data-tp-del="${esc(tp.id)}" title="Hapus TP">${icon('trash', 'icon-sm')}</button>
                            </div>
                          </div>
                        `;
                      }).join('')}

                      ${state.tpAddForMateriId === m.id ? `
                        <div class="inline-form-box">
                          <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:8px;">
                            <input type="text" id="new-tp-kode" class="input" style="width:120px;" placeholder="TP ${mIdx + 1}.${tps.length + 1}" value="TP ${mIdx + 1}.${tps.length + 1}" />
                            <input type="text" id="new-tp-desk" class="input" style="flex:1; min-width:220px;" placeholder="Deskripsi tujuan pembelajaran..." />
                          </div>
                          <div style="display:flex; gap:6px; justify-content:flex-end;">
                            <button type="button" class="btn btn-sm" data-tp-add-cancel>Batal</button>
                            <button type="button" class="btn btn-primary btn-sm" data-tp-add-save="${esc(m.id)}">Simpan TP Baru</button>
                          </div>
                        </div>
                      ` : `
                        <button type="button" class="btn btn-sm btn-soft" style="margin-top:4px;" data-tp-add-open="${esc(m.id)}">${icon('plus', 'icon-sm')} Tambah TP</button>
                      `}
                    </div>
                  </div>
                `;
              }).join('')}
        </div>
        <div class="modal-foot">
          <button type="button" class="btn btn-primary" id="modal-done-btn">${icon('check', 'icon-sm')} Selesai</button>
        </div>
      </div>
    `;
    const root = $('modal-root');
    root.innerHTML = html;

    const close = () => {
      closeModal();
      renderWorkspaceHeader();
      renderTPChecklist();
      if (state.activeTab === 'leger') renderLegerTab();
      if (state.activeTab === 'cetak') renderPrintPreview();
    };
    $('modal-close-btn').addEventListener('click', close);
    $('modal-done-btn').addEventListener('click', close);

    $('btn-add-materi').addEventListener('click', async () => {
      const judul = $('new-materi-judul').value.trim();
      if (!judul) return toast('Judul materi wajib diisi.', 'error');
      const nextUrut = state.materiList.reduce((acc, x) => Math.max(acc, x.urutan), 0) + 1;
      showLoading('Menambahkan materi...');
      try {
        await API.saveMateri({
          mapel_id: p.mapel.id, tingkat: p.kelas.tingkat, semester: p.semester, judul, urutan: nextUrut
        });
        await reloadMateriDanTP();
        renderMateriModal();
      } catch (err) { toast(err.message, 'error'); } finally { hideLoading(); }
    });

    root.querySelectorAll('[data-m-edit]').forEach((b) => b.addEventListener('click', () => {
      state.materiEditId = b.getAttribute('data-m-edit');
      renderMateriModal();
    }));
    root.querySelectorAll('[data-m-cancel]').forEach((b) => b.addEventListener('click', () => {
      state.materiEditId = null;
      renderMateriModal();
    }));
    root.querySelectorAll('[data-m-save]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.getAttribute('data-m-save');
      const judul = $('edit-materi-input').value.trim();
      if (!judul) return toast('Judul materi tidak boleh kosong.', 'error');
      const item = state.materiList.find((x) => x.id === id);
      showLoading('Menyimpan materi...');
      try {
        await API.saveMateri({ id, judul, urutan: item.urutan });
        state.materiEditId = null;
        await reloadMateriDanTP();
        renderMateriModal();
      } catch (err) { toast(err.message, 'error'); } finally { hideLoading(); }
    }));
    root.querySelectorAll('[data-m-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Hapus materi ini beserta seluruh TP dan nilai terkait?')) return;
      showLoading('Menghapus materi...');
      try {
        await API.deleteMateri(b.getAttribute('data-m-del'));
        await reloadMateriDanTP();
        renderMateriModal();
      } catch (err) { toast(err.message, 'error'); } finally { hideLoading(); }
    }));
    root.querySelectorAll('[data-m-up], [data-m-down]').forEach((b) => b.addEventListener('click', async () => {
      const isUp = b.hasAttribute('data-m-up');
      const idx = Number(b.getAttribute(isUp ? 'data-m-up' : 'data-m-down'));
      const target = isUp ? idx - 1 : idx + 1;
      if (target < 0 || target >= state.materiList.length) return;
      showLoading('Mengatur urutan...');
      try {
        await API.swapMateriUrutan(state.materiList[idx], state.materiList[target]);
        await reloadMateriDanTP();
        renderMateriModal();
      } catch (err) { toast(err.message, 'error'); } finally { hideLoading(); }
    }));

    root.querySelectorAll('[data-tp-add-open]').forEach((b) => b.addEventListener('click', () => {
      state.tpAddForMateriId = b.getAttribute('data-tp-add-open');
      state.tpEditId = null;
      renderMateriModal();
    }));
    root.querySelectorAll('[data-tp-add-cancel]').forEach((b) => b.addEventListener('click', () => {
      state.tpAddForMateriId = null;
      renderMateriModal();
    }));
    root.querySelectorAll('[data-tp-add-save]').forEach((b) => b.addEventListener('click', async () => {
      const materiId = b.getAttribute('data-tp-add-save');
      const kode = $('new-tp-kode').value.trim();
      const deskripsi = $('new-tp-desk').value.trim();
      if (!kode || !deskripsi) return toast('Kode dan deskripsi TP wajib diisi.', 'error');
      const m = state.materiList.find((x) => x.id === materiId);
      const nextUrut = (m.tujuan_pembelajaran || []).reduce((acc, x) => Math.max(acc, x.urutan), 0) + 1;
      showLoading('Menambahkan TP...');
      try {
        await API.saveTP({ materi_id: materiId, kode, deskripsi, urutan: nextUrut });
        state.tpAddForMateriId = null;
        await reloadMateriDanTP();
        renderMateriModal();
      } catch (err) { toast(err.message, 'error'); } finally { hideLoading(); }
    }));

    root.querySelectorAll('[data-tp-edit]').forEach((b) => b.addEventListener('click', () => {
      state.tpEditId = b.getAttribute('data-tp-edit');
      state.tpAddForMateriId = null;
      renderMateriModal();
    }));
    root.querySelectorAll('[data-tp-cancel]').forEach((b) => b.addEventListener('click', () => {
      state.tpEditId = null;
      renderMateriModal();
    }));
    root.querySelectorAll('[data-tp-save]').forEach((b) => b.addEventListener('click', async () => {
      const id = b.getAttribute('data-tp-save');
      const materiId = b.getAttribute('data-tp-materi');
      const kode = $('edit-tp-kode').value.trim();
      const deskripsi = $('edit-tp-desk').value.trim();
      if (!kode || !deskripsi) return toast('Kode dan deskripsi TP wajib diisi.', 'error');
      const m = state.materiList.find((x) => x.id === materiId);
      const tp = (m.tujuan_pembelajaran || []).find((x) => x.id === id);
      showLoading('Menyimpan TP...');
      try {
        await API.saveTP({ id, kode, deskripsi, urutan: tp.urutan });
        state.tpEditId = null;
        await reloadMateriDanTP();
        renderMateriModal();
      } catch (err) { toast(err.message, 'error'); } finally { hideLoading(); }
    }));
    root.querySelectorAll('[data-tp-del]').forEach((b) => b.addEventListener('click', async () => {
      if (!confirm('Hapus TP ini beserta nilai siswa pada TP tersebut?')) return;
      showLoading('Menghapus TP...');
      try {
        await API.deleteTP(b.getAttribute('data-tp-del'));
        await reloadMateriDanTP();
        renderMateriModal();
      } catch (err) { toast(err.message, 'error'); } finally { hideLoading(); }
    }));
    root.querySelectorAll('[data-tp-up], [data-tp-down]').forEach((b) => b.addEventListener('click', async () => {
      const isUp = b.hasAttribute('data-tp-up');
      const [mIdx, tIdx] = b.getAttribute(isUp ? 'data-tp-up' : 'data-tp-down').split(':').map(Number);
      const tps = state.materiList[mIdx].tujuan_pembelajaran || [];
      const target = isUp ? tIdx - 1 : tIdx + 1;
      if (target < 0 || target >= tps.length) return;
      showLoading('Mengatur urutan TP...');
      try {
        await API.swapTPUrutan(tps[tIdx], tps[target]);
        await reloadMateriDanTP();
        renderMateriModal();
      } catch (err) { toast(err.message, 'error'); } finally { hideLoading(); }
    }));
  }

  async function reloadMateriDanTP() {
    const p = state.selectedPenugasan;
    state.materiList = await API.getMateriDanTP(p.mapel.id, p.kelas.tingkat, p.semester);
  }

  // =========================================================================
  // TAB 2: LEGER NILAI (2-TIER PASTEL HEADER + TINT SKOR)
  // =========================================================================
  function getAllOrderedTPs() {
    const tps = [];
    state.materiList.forEach((m, mIdx) => {
      (m.tujuan_pembelajaran || []).forEach((tp) => tps.push({ ...tp, materiJudul: m.judul, band: mIdx % 4 }));
    });
    return tps;
  }

  function scoreClass(val) {
    if (val === '' || val == null || Number.isNaN(Number(val))) return '';
    const n = Number(val);
    if (n >= 85) return 'score-high';
    if (n < 70) return 'score-low';
    return '';
  }

  function renderLegerTab() {
    const box = $('leger-container');
    const siswa = getActiveSiswa();
    const materiWithTP = state.materiList.filter((m) => (m.tujuan_pembelajaran || []).length > 0);
    const allTPs = getAllOrderedTPs();
    updateLegerDirtyInfo();

    if (siswa.length === 0) {
      box.innerHTML = `<div class="card" style="padding:28px; text-align:center;"><p class="muted">Belum ada siswa aktif di kelas ini. Tambahkan siswa lewat Pengaturan Data.</p></div>`;
      return;
    }
    if (allTPs.length === 0) {
      box.innerHTML = `
        <div class="card" style="padding:28px; text-align:center;">
          <div class="brand-mark" style="width:48px; height:48px; margin-bottom:10px;">${icon('layers', 'icon-md')}</div>
          <p class="muted" style="margin:0 0 14px;">Belum ada Tujuan Pembelajaran (TP). Tambahkan Materi Inti &amp; TP terlebih dahulu agar kolom Leger Nilai terbentuk.</p>
          <button type="button" class="btn btn-primary" id="btn-leger-open-materi">${icon('layers', 'icon-sm')} Kelola Materi &amp; TP</button>
        </div>
      `;
      $('btn-leger-open-materi').addEventListener('click', openMateriModal);
      return;
    }

    const row1MateriHeaders = materiWithTP.map((m, idx) =>
      `<th colspan="${m.tujuan_pembelajaran.length}" class="band-${idx % 4}">${esc(m.judul)}</th>`
    ).join('');
    const row2TPHeaders = materiWithTP.map((m, idx) =>
      m.tujuan_pembelajaran.map((tp) =>
        `<th class="band-${idx % 4}-sub" title="${esc(tp.deskripsi)}">${esc(tp.kode)}</th>`
      ).join('')
    ).join('');

    const tbodyRows = siswa.map((sw, rIdx) => {
      let sum = 0; let cnt = 0;
      const cells = allTPs.map((tp, cIdx) => {
        const key = `${sw.id}__${tp.id}`;
        const val = state.nilaiMap[key] != null ? state.nilaiMap[key] : '';
        if (val !== '' && !Number.isNaN(Number(val))) { sum += Number(val); cnt++; }
        const dirtyCls = Object.prototype.hasOwnProperty.call(state.nilaiDirty, key) ? 'dirty' : '';
        const scCls = scoreClass(val);
        return `
          <td class="score-cell">
            <input type="number" min="0" max="100" step="0.5"
              class="score-input ${dirtyCls} ${scCls}"
              data-siswa-id="${esc(sw.id)}" data-tp-id="${esc(tp.id)}"
              data-row="${rIdx}" data-col="${cIdx}"
              value="${val === '' ? '' : esc(val)}" />
          </td>
        `;
      }).join('');
      const avg = cnt > 0 ? (sum / cnt).toFixed(1) : '-';
      return `
        <tr>
          <td class="sticky-col-no">${rIdx + 1}</td>
          <td class="sticky-col-name">
            <div style="font-weight:700;">${esc(sw.nama)}</div>
            ${sw.nis ? `<div class="small muted">${esc(sw.nis)}</div>` : ''}
          </td>
          ${cells}
          <td class="avg-cell" data-avg-siswa="${esc(sw.id)}">${avg}</td>
        </tr>
      `;
    }).join('');

    box.innerHTML = `
      <div class="table-wrap">
        <table class="leger-table">
          <thead>
            <tr>
              <th rowspan="2" class="sticky-col-no">No</th>
              <th rowspan="2" class="sticky-col-name">Nama Siswa</th>
              ${row1MateriHeaders}
              <th rowspan="2" class="avg-cell">Rata-Rata</th>
            </tr>
            <tr>${row2TPHeaders}</tr>
          </thead>
          <tbody>${tbodyRows}</tbody>
        </table>
      </div>
    `;

    box.querySelectorAll('.score-input').forEach((inp) => {
      inp.addEventListener('input', () => {
        const siswaId = inp.getAttribute('data-siswa-id');
        const tpId = inp.getAttribute('data-tp-id');
        const key = `${siswaId}__${tpId}`;
        const raw = inp.value.trim();
        if (raw === '') {
          delete state.nilaiMap[key];
          state.nilaiDirty[key] = { penugasan_id: state.selectedPenugasan.id, siswa_id: siswaId, tp_id: tpId, skor: null };
        } else {
          let num = Number(raw);
          if (num > 100) { num = 100; inp.value = 100; }
          if (num < 0) { num = 0; inp.value = 0; }
          state.nilaiMap[key] = num;
          state.nilaiDirty[key] = { penugasan_id: state.selectedPenugasan.id, siswa_id: siswaId, tp_id: tpId, skor: num };
        }
        inp.classList.add('dirty');
        inp.classList.remove('score-high', 'score-low');
        const sc = scoreClass(inp.value.trim());
        if (sc) inp.classList.add(sc);
        recalcRowAverageDOM(siswaId, allTPs);
        updateLegerDirtyInfo();
      });

      inp.addEventListener('keydown', (e) => {
        const r = Number(inp.getAttribute('data-row'));
        const c = Number(inp.getAttribute('data-col'));
        let nr = r; let nc = c;
        if (e.key === 'Enter' || e.key === 'ArrowDown') nr = r + 1;
        else if (e.key === 'ArrowUp') nr = r - 1;
        else if (e.key === 'ArrowRight') nc = c + 1;
        else if (e.key === 'ArrowLeft') nc = c - 1;
        else return;
        const target = box.querySelector(`.score-input[data-row="${nr}"][data-col="${nc}"]`);
        if (target) { e.preventDefault(); target.focus(); target.select(); }
      });
    });
  }

  function recalcRowAverageDOM(siswaId, allTPs) {
    let sum = 0; let cnt = 0;
    allTPs.forEach((tp) => {
      const v = state.nilaiMap[`${siswaId}__${tp.id}`];
      if (v != null && v !== '' && !Number.isNaN(Number(v))) { sum += Number(v); cnt++; }
    });
    const cell = document.querySelector(`[data-avg-siswa="${siswaId}"]`);
    if (cell) cell.textContent = cnt > 0 ? (sum / cnt).toFixed(1) : '-';
  }

  function updateLegerDirtyInfo() {
    const n = Object.keys(state.nilaiDirty).length;
    $('leger-dirty-info').textContent = n > 0 ? `${n} perubahan belum disimpan` : 'Semua nilai tersimpan';
    $('btn-save-leger').disabled = n === 0;
  }

  async function saveLegerChanges() {
    const rows = Object.values(state.nilaiDirty);
    if (!rows.length) return;
    showLoading(`Menyimpan ${rows.length} nilai...`);
    try {
      await API.upsertNilaiBatch(rows);
      state.nilaiDirty = {};
      document.querySelectorAll('.score-input.dirty').forEach((el) => el.classList.remove('dirty'));
      updateLegerDirtyInfo();
      toast('Leger nilai berhasil disimpan.', 'success');
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoading();
    }
  }

  function openIsiMassalModal() {
    const allTPs = getAllOrderedTPs();
    if (!allTPs.length) return toast('Tambahkan TP terlebih dahulu.', 'error');
    $('modal-root').innerHTML = `
      <div class="modal" style="max-width:460px;">
        <div class="modal-head">
          <h3>${icon('spark', 'icon-md')} Isi Nilai Massal per TP</h3>
          <button type="button" class="btn btn-icon btn-sm" id="modal-close-btn">${icon('close', 'icon-sm')}</button>
        </div>
        <div class="modal-body">
          <div class="field">
            <label>Pilih Tujuan Pembelajaran (TP)</label>
            <select id="massal-tp" class="select">
              ${allTPs.map((tp) => `<option value="${esc(tp.id)}">${esc(tp.kode)} — ${esc(tp.materiJudul)}</option>`).join('')}
            </select>
          </div>
          <div class="field">
            <label>Nilai (0–100)</label>
            <input type="number" id="massal-skor" class="input" min="0" max="100" value="80" />
          </div>
          <label style="display:flex; align-items:center; gap:8px; cursor:pointer; font-size:13px;">
            <input type="checkbox" id="massal-only-empty" checked style="width:16px; height:16px; accent-color:var(--sage);" />
            Hanya isi sel yang masih kosong (jangan timpa nilai yang sudah ada)
          </label>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" id="modal-cancel-btn">Batal</button>
          <button type="button" class="btn btn-primary" id="btn-apply-massal">Terapkan Nilai</button>
        </div>
      </div>
    `;
    $('modal-root').classList.remove('hidden');
    $('modal-close-btn').addEventListener('click', closeModal);
    $('modal-cancel-btn').addEventListener('click', closeModal);
    $('btn-apply-massal').addEventListener('click', () => {
      const tpId = $('massal-tp').value;
      const skor = Math.max(0, Math.min(100, Number($('massal-skor').value)));
      const onlyEmpty = $('massal-only-empty').checked;
      if (Number.isNaN(skor)) return toast('Nilai tidak valid.', 'error');
      let affected = 0;
      getActiveSiswa().forEach((sw) => {
        const key = `${sw.id}__${tpId}`;
        if (onlyEmpty && state.nilaiMap[key] != null && state.nilaiMap[key] !== '') return;
        state.nilaiMap[key] = skor;
        state.nilaiDirty[key] = { penugasan_id: state.selectedPenugasan.id, siswa_id: sw.id, tp_id: tpId, skor };
        affected++;
      });
      closeModal();
      renderLegerTab();
      toast(`${affected} sel diisi nilai ${skor}. Klik Simpan Leger untuk menyimpan ke database.`, 'success');
    });
  }

  function exportLegerExcel() {
    if (!window.XLSX) return toast('Library Excel belum siap, coba beberapa detik lagi.', 'error');
    const p = state.selectedPenugasan;
    const allTPs = getAllOrderedTPs();
    const siswa = getActiveSiswa();
    const header = ['No', 'NIS', 'Nama Siswa', ...allTPs.map((tp) => tp.kode), 'Rata-Rata'];
    const rows = siswa.map((sw, idx) => {
      let sum = 0; let cnt = 0;
      const scores = allTPs.map((tp) => {
        const v = state.nilaiMap[`${sw.id}__${tp.id}`];
        if (v != null && v !== '') { sum += Number(v); cnt++; return Number(v); }
        return '';
      });
      return [idx + 1, sw.nis || '', sw.nama, ...scores, cnt ? Number((sum / cnt).toFixed(1)) : ''];
    });
    const wb = XLSX.utils.book_new();
    const ws = XLSX.utils.aoa_to_sheet([header, ...rows]);
    XLSX.utils.book_append_sheet(wb, ws, `Leger_${p.kelas.nama}`);
    XLSX.writeFile(wb, `Leger_${p.mapel.kode}_${p.kelas.nama}_${p.semester}.xlsx`);
    toast('File Excel Leger berhasil diunduh.', 'success');
  }

  function openImportNilaiModal() {
    const allTPs = getAllOrderedTPs();
    if (!allTPs.length) return toast('Tambahkan TP terlebih dahulu.', 'error');
    $('modal-root').innerHTML = `
      <div class="modal" style="max-width:560px;">
        <div class="modal-head">
          <h3>${icon('upload', 'icon-md')} Import Nilai dari Excel (.xlsx / .csv)</h3>
          <button type="button" class="btn btn-icon btn-sm" id="modal-close-btn">${icon('close', 'icon-sm')}</button>
        </div>
        <div class="modal-body">
          <p class="small muted" style="margin-top:0;">
            Unduh template terlebih dahulu agar kolom <strong>NIS / Nama Siswa</strong> dan kode <strong>TP</strong> cocok otomatis, lalu unggah kembali file yang sudah diisi.
          </p>
          <div style="margin-bottom:14px;">
            <button type="button" class="btn btn-sm btn-soft" id="btn-dl-template-nilai">${icon('download', 'icon-sm')} Unduh Template Nilai Kelas Ini</button>
          </div>
          <div class="field">
            <label>Pilih File Excel / CSV</label>
            <input type="file" id="file-import-nilai" class="input" accept=".xlsx,.xls,.csv" />
          </div>
          <div id="import-nilai-preview" class="small muted"></div>
        </div>
        <div class="modal-foot">
          <button type="button" class="btn" id="modal-cancel-btn">Tutup</button>
        </div>
      </div>
    `;
    $('modal-root').classList.remove('hidden');
    $('modal-close-btn').addEventListener('click', closeModal);
    $('modal-cancel-btn').addEventListener('click', closeModal);
    $('btn-dl-template-nilai').addEventListener('click', exportLegerExcel);
    $('file-import-nilai').addEventListener('change', async (e) => {
      const file = e.target.files[0];
      if (!file || !window.XLSX) return;
      try {
        const buf = await file.arrayBuffer();
        const wb = XLSX.read(buf, { type: 'array' });
        const sheet = wb.Sheets[wb.SheetNames[0]];
        const json = XLSX.utils.sheet_to_json(sheet, { defval: '' });
        const siswaList = getActiveSiswa();
        const tpByCode = {};
        allTPs.forEach((tp) => { tpByCode[tp.kode.trim().toLowerCase()] = tp; });

        let matched = 0;
        json.forEach((row) => {
          const nisVal = String(row.NIS || row.nis || '').trim();
          const namaVal = String(row['Nama Siswa'] || row.Nama || row.nama || '').trim().toLowerCase();
          const sw = siswaList.find((s) => (nisVal && s.nis && s.nis.trim() === nisVal) || (namaVal && s.nama.trim().toLowerCase() === namaVal));
          if (!sw) return;
          Object.keys(row).forEach((colKey) => {
            const tp = tpByCode[colKey.trim().toLowerCase()];
            if (!tp) return;
            const v = row[colKey];
            if (v === '' || v == null || Number.isNaN(Number(v))) return;
            const num = Math.max(0, Math.min(100, Number(v)));
            const key = `${sw.id}__${tp.id}`;
            state.nilaiMap[key] = num;
            state.nilaiDirty[key] = { penugasan_id: state.selectedPenugasan.id, siswa_id: sw.id, tp_id: tp.id, skor: num };
            matched++;
          });
        });
        closeModal();
        renderLegerTab();
        toast(`Berhasil membaca ${matched} sel nilai. Klik Simpan Leger untuk menyimpan.`, 'success');
      } catch (err) {
        toast('Gagal membaca file Excel: ' + err.message, 'error');
      }
    });
  }

  // =========================================================================
  // TAB 3: CETAK JURNAL & REKAP (A4 / F4, LANDSCAPE / PORTRAIT)
  // =========================================================================
  function updatePrintPageStyle() {
    const size = state.printPaper === 'F4'
      ? (state.printOrient === 'landscape' ? '330mm 215mm' : '215mm 330mm')
      : `A4 ${state.printOrient}`;
    $('dynamic-page-style').textContent = `@page { size: ${size}; margin: 12mm; }`;
    const sheet = $('print-sheet');
    sheet.className = `print-sheet paper-${state.printPaper} orient-${state.printOrient}`;
  }

  function renderPrintPreview() {
    updatePrintPageStyle();
    const p = state.selectedPenugasan;
    const cfg = state.pengaturan;
    const allTPs = getAllOrderedTPs();
    const tpLookup = {};
    allTPs.forEach((t) => { tpLookup[t.id] = t; });
    const siswaLookup = {};
    state.siswaList.forEach((s) => { siswaLookup[s.id] = s; });

    const rowsHtml = state.sesiList.map((s) => {
      const tpText = (s.sesi_tp || []).map((x) => {
        const t = tpLookup[x.tp_id];
        return t ? `<strong>${esc(t.kode)}</strong>: ${esc(t.deskripsi)}` : '';
      }).filter(Boolean).join('<br/>') || '-';

      const absen = (s.presensi || []).filter((pr) => pr.status !== 'H').map((pr) => {
        const sw = siswaLookup[pr.siswa_id];
        const nm = sw ? sw.nama : 'Siswa';
        return `${esc(nm)} (${pr.status}${pr.catatan ? ': ' + esc(pr.catatan) : ''})`;
      });
      const absenText = absen.length ? absen.join(', ') : 'Nihil (Hadir semua)';

      return `
        <tr>
          <td style="text-align:center;">${s.pertemuan_ke}</td>
          <td style="white-space:nowrap;">${esc(formatDateID(s.tanggal))}<br/><span style="color:#555;">Jam ${esc(s.jam_ke || '-')}</span></td>
          <td>${esc(s.jenis_sesi || 'Tatap Muka')}</td>
          <td>${tpText}</td>
          <td><strong>${esc(s.materi_ringkas || '-')}</strong>${s.kegiatan ? '<br/>' + esc(s.kegiatan) : ''}</td>
          <td>${absenText}</td>
          <td>${esc(s.catatan || '-')}</td>
        </tr>
      `;
    }).join('');

    $('print-sheet').innerHTML = `
      <div class="print-kop">
        <div class="print-kop-wrap">
          ${cfg.logo_url ? `<img src="${esc(cfg.logo_url)}" alt="Logo Sekolah" class="print-kop-logo" />` : ''}
          <div class="print-kop-text">
            <h2>Jurnal Mengajar &amp; Presensi Harian Guru</h2>
            <p>${esc(cfg.nama_sekolah)} — Tahun Ajaran ${esc(p.tahun_ajaran)} • Semester ${esc(p.semester)}</p>
          </div>
        </div>
      </div>
      <div class="print-meta">
        <div><strong>Mata Pelajaran:</strong> ${esc(p.mapel.nama)} (${esc(p.mapel.kode)})</div>
        <div><strong>Kelas / Tingkat:</strong> ${esc(p.kelas.nama)} (Tingkat ${p.kelas.tingkat})</div>
        <div><strong>Nama Guru:</strong> ${esc(state.currentUser.nama)}</div>
        <div><strong>NIP:</strong> ${esc(state.currentUser.nip || '-')}</div>
      </div>
      <table class="print-table">
        <thead>
          <tr>
            <th style="width:36px;">Pert.</th>
            <th style="width:98px;">Tanggal / Jam</th>
            <th style="width:86px;">Jenis</th>
            <th style="width:22%;">Tujuan Pembelajaran (TP)</th>
            <th style="width:26%;">Materi &amp; Kegiatan</th>
            <th style="width:18%;">Siswa Tidak Hadir</th>
            <th>Catatan / Refleksi</th>
          </tr>
        </thead>
        <tbody>
          ${rowsHtml || '<tr><td colspan="7" style="text-align:center;">Belum ada catatan pertemuan.</td></tr>'}
        </tbody>
      </table>
      <div class="print-sign">
        <div class="print-sign-box">
          <div>Mengetahui,<br/>Kepala Sekolah</div>
          <div class="print-sign-space"></div>
          <div><strong>${esc(cfg.kepala_sekolah || '.......................................')}</strong></div>
          <div>NIP. ${esc(cfg.nip_kepsek || '.................................')}</div>
        </div>
        <div class="print-sign-box">
          <div>${esc(cfg.kota || '........................')}, ${esc(formatDateID(todayISO()))}<br/>Guru Mata Pelajaran</div>
          <div class="print-sign-space"></div>
          <div><strong>${esc(state.currentUser.nama)}</strong></div>
          <div>NIP. ${esc(state.currentUser.nip || '.................................')}</div>
        </div>
      </div>
    `;
  }

  function exportJurnalExcel() {
    if (!window.XLSX) return toast('Library Excel belum siap.', 'error');
    const p = state.selectedPenugasan;
    const tpLookup = {};
    getAllOrderedTPs().forEach((t) => { tpLookup[t.id] = t; });
    const siswaLookup = {};
    state.siswaList.forEach((s) => { siswaLookup[s.id] = s; });

    const header = ['Pertemuan', 'Tanggal', 'Jam Ke', 'Jenis Sesi', 'TP', 'Materi Ringkas', 'Kegiatan', 'Siswa Tidak Hadir', 'Catatan'];
    const rows = state.sesiList.map((s) => {
      const tpText = (s.sesi_tp || []).map((x) => tpLookup[x.tp_id] ? `${tpLookup[x.tp_id].kode}: ${tpLookup[x.tp_id].deskripsi}` : '').filter(Boolean).join('; ');
      const absen = (s.presensi || []).filter((pr) => pr.status !== 'H').map((pr) => `${(siswaLookup[pr.siswa_id] || {}).nama || 'Siswa'} (${pr.status})`).join(', ');
      return [s.pertemuan_ke, s.tanggal, s.jam_ke, s.jenis_sesi, tpText, s.materi_ringkas, s.kegiatan, absen || 'Hadir semua', s.catatan];
    });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([header, ...rows]), `Jurnal_${p.kelas.nama}`);
    XLSX.writeFile(wb, `Jurnal_${p.mapel.kode}_${p.kelas.nama}_${p.semester}.xlsx`);
    toast('File Excel Jurnal berhasil diunduh.', 'success');
  }

  // =========================================================================
  // PUSAT PENGATURAN DATA (CRUD MAPEL, KELAS, SISWA, GURU & PENUGASAN)
  // =========================================================================
  async function openSettingsModal(tab = 'mapel', presetKelasId = null) {
    state.settingsTab = tab;
    state.settingsKelasId = presetKelasId;
    state.settingsEditMapelId = null;
    state.settingsEditKelasId = null;
    state.settingsEditSiswaId = null;
    state.settingsEditGuruId = null;
    await renderSettingsModal();
    $('modal-root').classList.remove('hidden');
  }

  async function renderSettingsModal() {
    showLoading('Memuat pengaturan data...');
    try {
      const [mapelList, kelasList, guruList, allPenugasan] = await Promise.all([
        API.getMapel(),
        API.getKelas(state.pengaturan.tahun_ajaran_aktif),
        API.getGuruPublik(),
        API.getPenugasan({ tahun_ajaran: state.pengaturan.tahun_ajaran_aktif, semester: state.pengaturan.semester_aktif })
      ]);
      state.guruList = guruList;
      if (!state.settingsKelasId && kelasList.length > 0) state.settingsKelasId = kelasList[0].id;
      const siswaKelas = state.settingsTab === 'siswa' && state.settingsKelasId
        ? await API.getSiswaByKelas(state.settingsKelasId)
        : [];

      let tabBody = '';

      if (state.settingsTab === 'mapel') {
        tabBody = `
          <div class="inline-form-box" style="margin-top:0; margin-bottom:14px;">
            <div class="grid-2" style="margin-bottom:8px;">
              <div class="field" style="margin:0;"><label>Kode Mapel</label><input id="set-mapel-kode" class="input" placeholder="Misal: PJOK / INF" /></div>
              <div class="field" style="margin:0;"><label>Nama Mata Pelajaran</label><input id="set-mapel-nama" class="input" placeholder="Pendidikan Jasmani / Informatika" /></div>
            </div>
            <div style="display:flex; gap:8px; align-items:flex-end; flex-wrap:wrap;">
              <div class="field" style="margin:0; flex:1; min-width:190px;">
                <label>Tema Warna Kartu</label>
                <select id="set-mapel-tema" class="select">
                  <option value="sage">Hijau Sage</option>
                  <option value="terracotta">Terakota Hangat (PJOK)</option>
                  <option value="slate">Biru Slate (Informatika)</option>
                  <option value="amber">Kuning Hangat</option>
                </select>
              </div>
              <button type="button" class="btn btn-primary" id="btn-set-add-mapel">${icon('plus', 'icon-sm')} Tambah Mapel</button>
            </div>
          </div>
          <table class="simple-table">
            <thead><tr><th>Mapel</th><th>Kode</th><th>Tema Warna</th><th style="text-align:right;">Aksi</th></tr></thead>
            <tbody>
              ${mapelList.map((m) => {
                const icName = window.getMapelIconName ? window.getMapelIconName(m.kode, m.nama) : 'book';
                if (state.settingsEditMapelId === m.id) {
                  return `
                    <tr>
                      <td><input id="edit-m-nama" class="input" value="${esc(m.nama)}" /></td>
                      <td><input id="edit-m-kode" class="input" style="width:86px;" value="${esc(m.kode)}" /></td>
                      <td>
                        <select id="edit-m-tema" class="select">
                          ${Object.keys(THEME_LABEL).map((k) => `<option value="${k}" ${m.tema_warna === k ? 'selected' : ''}>${THEME_LABEL[k]}</option>`).join('')}
                        </select>
                      </td>
                      <td style="text-align:right; white-space:nowrap;">
                        <button type="button" class="btn btn-primary btn-sm" data-save-mapel="${esc(m.id)}">Simpan</button>
                        <button type="button" class="btn btn-sm" data-cancel-mapel>Batal</button>
                      </td>
                    </tr>
                  `;
                }
                return `
                  <tr>
                    <td><div style="display:flex; align-items:center; gap:8px;"><span class="badge badge-${esc(m.tema_warna || 'sage')}">${icon(icName, 'icon-sm')}</span><strong>${esc(m.nama)}</strong></div></td>
                    <td><span class="badge badge-${esc(m.tema_warna || 'sage')}">${esc(m.kode)}</span></td>
                    <td class="small muted">${esc(THEME_LABEL[m.tema_warna] || m.tema_warna)}</td>
                    <td style="text-align:right; white-space:nowrap;">
                      <button type="button" class="btn btn-sm" data-edit-mapel="${esc(m.id)}">${icon('edit', 'icon-sm')}</button>
                      <button type="button" class="btn btn-sm btn-danger" data-del-mapel="${esc(m.id)}">${icon('trash', 'icon-sm')}</button>
                    </td>
                  </tr>
                `;
              }).join('') || '<tr><td colspan="4" class="muted">Belum ada data mapel.</td></tr>'}
            </tbody>
          </table>
        `;
      } else if (state.settingsTab === 'kelas') {
        tabBody = `
          <div class="inline-form-box" style="margin-top:0; margin-bottom:14px;">
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:flex-end;">
              <div class="field" style="margin:0; flex:1; min-width:140px;"><label>Nama Kelas</label><input id="set-kelas-nama" class="input" placeholder="Misal: 7A, 8B, 9A" /></div>
              <div class="field" style="margin:0; width:130px;">
                <label>Tingkat</label>
                <select id="set-kelas-tingkat" class="select">
                  <option value="7">Tingkat 7</option><option value="8">Tingkat 8</option><option value="9">Tingkat 9</option>
                  <option value="10">Tingkat 10</option><option value="11">Tingkat 11</option><option value="12">Tingkat 12</option>
                </select>
              </div>
              <button type="button" class="btn btn-primary" id="btn-set-add-kelas">${icon('plus', 'icon-sm')} Tambah Kelas</button>
            </div>
          </div>
          <table class="simple-table">
            <thead><tr><th>Kelas</th><th>Tingkat</th><th>Tahun Ajaran</th><th style="text-align:right;">Aksi</th></tr></thead>
            <tbody>
              ${kelasList.map((k) => {
                if (state.settingsEditKelasId === k.id) {
                  return `
                    <tr>
                      <td><input id="edit-k-nama" class="input" value="${esc(k.nama)}" /></td>
                      <td>
                        <select id="edit-k-tingkat" class="select">
                          ${[7,8,9,10,11,12].map((t) => `<option value="${t}" ${Number(k.tingkat) === t ? 'selected' : ''}>Tingkat ${t}</option>`).join('')}
                        </select>
                      </td>
                      <td>${esc(k.tahun_ajaran)}</td>
                      <td style="text-align:right; white-space:nowrap;">
                        <button type="button" class="btn btn-primary btn-sm" data-save-kelas="${esc(k.id)}">Simpan</button>
                        <button type="button" class="btn btn-sm" data-cancel-kelas>Batal</button>
                      </td>
                    </tr>
                  `;
                }
                return `
                  <tr>
                    <td><strong>${esc(k.nama)}</strong></td>
                    <td><span class="badge badge-sage">Tingkat ${k.tingkat}</span></td>
                    <td>${esc(k.tahun_ajaran)}</td>
                    <td style="text-align:right; white-space:nowrap;">
                      <button type="button" class="btn btn-sm" data-edit-kelas="${esc(k.id)}">${icon('edit', 'icon-sm')}</button>
                      <button type="button" class="btn btn-sm btn-danger" data-del-kelas="${esc(k.id)}">${icon('trash', 'icon-sm')}</button>
                    </td>
                  </tr>
                `;
              }).join('') || '<tr><td colspan="4" class="muted">Belum ada kelas pada TA aktif.</td></tr>'}
            </tbody>
          </table>
        `;
      } else if (state.settingsTab === 'siswa') {
        tabBody = `
          <div style="display:flex; gap:8px; justify-content:space-between; flex-wrap:wrap; margin-bottom:12px;">
            <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
              <label class="small" style="font-weight:700;">Pilih Kelas:</label>
              <select id="set-siswa-kelas" class="select" style="width:auto; min-width:140px;">
                ${kelasList.map((k) => `<option value="${esc(k.id)}" ${k.id === state.settingsKelasId ? 'selected' : ''}>Kelas ${esc(k.nama)}</option>`).join('')}
              </select>
              <span class="badge badge-sage">${siswaKelas.filter((s) => s.status === 'aktif').length} Aktif</span>
            </div>
            <div style="display:flex; gap:6px; flex-wrap:wrap;">
              <button type="button" class="btn btn-sm btn-soft" id="btn-dl-template-siswa">${icon('download', 'icon-sm')} Template Excel</button>
              <label class="btn btn-sm btn-slate" style="margin:0;">
                ${icon('upload', 'icon-sm')} Import Excel
                <input type="file" id="file-import-siswa" accept=".xlsx,.xls,.csv" style="display:none;" />
              </label>
            </div>
          </div>

          <div class="inline-form-box" style="margin-top:0; margin-bottom:14px;">
            <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:flex-end;">
              <div class="field" style="margin:0; width:125px;"><label>NIS</label><input id="set-sw-nis" class="input" placeholder="Opsional" /></div>
              <div class="field" style="margin:0; flex:1; min-width:180px;"><label>Nama Lengkap Siswa</label><input id="set-sw-nama" class="input" placeholder="Nama siswa..." /></div>
              <div class="field" style="margin:0; width:96px;"><label>L/P</label><select id="set-sw-jk" class="select"><option value="L">L</option><option value="P">P</option></select></div>
              <button type="button" class="btn btn-primary" id="btn-set-add-siswa">${icon('plus', 'icon-sm')} Tambah</button>
            </div>
          </div>

          <table class="simple-table">
            <thead><tr><th>No</th><th>NIS</th><th>Nama Siswa</th><th>L/P</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead>
            <tbody>
              ${siswaKelas.map((sw, i) => {
                if (state.settingsEditSiswaId === sw.id) {
                  return `
                    <tr>
                      <td>${i + 1}</td>
                      <td><input id="edit-sw-nis" class="input" value="${esc(sw.nis || '')}" /></td>
                      <td><input id="edit-sw-nama" class="input" value="${esc(sw.nama)}" /></td>
                      <td><select id="edit-sw-jk" class="select"><option value="L" ${sw.jenis_kelamin === 'L' ? 'selected' : ''}>L</option><option value="P" ${sw.jenis_kelamin === 'P' ? 'selected' : ''}>P</option></select></td>
                      <td>
                        <select id="edit-sw-status" class="select">
                          <option value="aktif" ${sw.status === 'aktif' ? 'selected' : ''}>Aktif</option>
                          <option value="pindah" ${sw.status === 'pindah' ? 'selected' : ''}>Pindah</option>
                          <option value="nonaktif" ${sw.status === 'nonaktif' ? 'selected' : ''}>Nonaktif</option>
                        </select>
                      </td>
                      <td style="text-align:right; white-space:nowrap;">
                        <button type="button" class="btn btn-primary btn-sm" data-save-siswa="${esc(sw.id)}">Simpan</button>
                        <button type="button" class="btn btn-sm" data-cancel-siswa>Batal</button>
                      </td>
                    </tr>
                  `;
                }
                return `
                  <tr>
                    <td>${i + 1}</td>
                    <td>${esc(sw.nis || '-')}</td>
                    <td><strong>${esc(sw.nama)}</strong></td>
                    <td><span class="student-avatar jk-${esc(sw.jenis_kelamin)}" style="width:24px; height:24px; font-size:11px;">${esc(sw.jenis_kelamin)}</span></td>
                    <td><span class="badge ${sw.status === 'aktif' ? 'badge-sage' : 'badge-terracotta'}">${esc(sw.status)}</span></td>
                    <td style="text-align:right; white-space:nowrap;">
                      <button type="button" class="btn btn-sm" data-edit-siswa="${esc(sw.id)}">${icon('edit', 'icon-sm')}</button>
                      <button type="button" class="btn btn-sm btn-danger" data-del-siswa="${esc(sw.id)}">${icon('trash', 'icon-sm')}</button>
                    </td>
                  </tr>
                `;
              }).join('') || '<tr><td colspan="6" class="muted">Belum ada siswa di kelas ini.</td></tr>'}
            </tbody>
          </table>
        `;
      } else {
        const cfg = state.pengaturan;
        tabBody = `
          <div class="card" style="padding:15px; margin-bottom:16px;">
            <h4 style="margin:0 0 11px; display:flex; align-items:center; gap:7px;">${icon('school', 'icon-sm')} Profil Sekolah &amp; Periode Aktif</h4>
            <div class="grid-2">
              <div class="field"><label>Nama Sekolah</label><input id="cfg-sekolah" class="input" value="${esc(cfg.nama_sekolah)}" /></div>
              <div class="field"><label>Kota / Kabupaten (untuk tanggal cetak)</label><input id="cfg-kota" class="input" value="${esc(cfg.kota || '')}" /></div>
              <div class="field"><label>Nama Kepala Sekolah</label><input id="cfg-kepsek" class="input" value="${esc(cfg.kepala_sekolah || '')}" /></div>
              <div class="field"><label>NIP Kepala Sekolah</label><input id="cfg-nip-kepsek" class="input" value="${esc(cfg.nip_kepsek || '')}" /></div>
              <div class="field"><label>Tahun Ajaran Aktif</label><input id="cfg-ta" class="input" value="${esc(cfg.tahun_ajaran_aktif)}" /></div>
              <div class="field">
                <label>Semester Aktif</label>
                <select id="cfg-sem" class="select">
                  <option value="Ganjil" ${cfg.semester_aktif === 'Ganjil' ? 'selected' : ''}>Ganjil</option>
                  <option value="Genap" ${cfg.semester_aktif === 'Genap' ? 'selected' : ''}>Genap</option>
                </select>
              </div>
            </div>

            <div class="field" style="margin-top:6px;">
              <label>Logo Sekolah / Aplikasi (Tampil di Tab Browser, Login, Header &amp; Kop Cetak)</label>
              <div class="brand-setting-row">
                <div class="logo-preview-box" id="cfg-logo-preview">
                  <img src="${esc(cfg.logo_url || DEFAULT_LOGO_DATA_URI)}" alt="Preview Logo" />
                </div>
                <div style="flex:1; min-width:210px; display:flex; flex-direction:column; gap:7px;">
                  <input type="file" id="cfg-logo-file" class="input" accept="image/png,image/jpeg,image/webp,image/svg+xml" />
                  <input type="hidden" id="cfg-logo-url" value="${esc(cfg.logo_url || '')}" />
                  <div style="display:flex; gap:8px; align-items:center; flex-wrap:wrap;">
                    <button type="button" class="btn btn-sm btn-soft" id="btn-reset-logo">Gunakan Logo Bawaan</button>
                    <span class="small muted">Disarankan PNG transparan / persegi.</span>
                  </div>
                </div>
              </div>
            </div>

            <div class="field">
              <label for="cfg-tema-login">Tema Pemandangan Halaman Login</label>
              <select id="cfg-tema-login" class="select" style="display:none;">
                <option value="gunung" ${(cfg.tema_login || 'gunung') === 'gunung' ? 'selected' : ''}>Gunung Matahari Terbit</option>
                <option value="pantai" ${cfg.tema_login === 'pantai' ? 'selected' : ''}>Pantai Senja Tropis</option>
              </select>
              <div class="tema-preview-chips" id="cfg-tema-picker">
                <button type="button" class="tema-opt-card ${(cfg.tema_login || 'gunung') === 'gunung' ? 'active' : ''}" data-tema-opt="gunung">
                  <span class="tema-swatch gunung"></span>
                  <span>Gunung Matahari Terbit</span>
                </button>
                <button type="button" class="tema-opt-card ${cfg.tema_login === 'pantai' ? 'active' : ''}" data-tema-opt="pantai">
                  <span class="tema-swatch pantai"></span>
                  <span>Pantai Senja Tropis</span>
                </button>
              </div>
            </div>

            <button type="button" class="btn btn-primary btn-sm" id="btn-save-cfg">${icon('save', 'icon-sm')} Simpan Profil &amp; Tampilan</button>
          </div>

          <div class="card" style="padding:15px; margin-bottom:16px;">
            <h4 style="margin:0 0 11px; display:flex; align-items:center; gap:7px;">${icon('key', 'icon-sm')} Daftar Guru &amp; Ganti PIN</h4>
            <div class="inline-form-box" style="margin-top:0; margin-bottom:12px;">
              <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:flex-end;">
                <div class="field" style="margin:0; flex:1; min-width:160px;"><label>Nama Guru</label><input id="new-g-nama" class="input" placeholder="Nama lengkap & gelar" /></div>
                <div class="field" style="margin:0; width:145px;"><label>NIP</label><input id="new-g-nip" class="input" placeholder="Opsional" /></div>
                <div class="field" style="margin:0; width:100px;"><label>PIN 4 Digit</label><input id="new-g-pin" class="input" maxlength="4" placeholder="1234" /></div>
                <button type="button" class="btn btn-primary" id="btn-add-guru">${icon('plus', 'icon-sm')} Tambah</button>
              </div>
            </div>
            <table class="simple-table">
              <thead><tr><th>Nama Guru</th><th>NIP</th><th>Status</th><th style="text-align:right;">Aksi</th></tr></thead>
              <tbody>
                ${guruList.map((g) => {
                  if (state.settingsEditGuruId === g.id) {
                    return `
                      <tr>
                        <td><input id="edit-g-nama" class="input" value="${esc(g.nama)}" /></td>
                        <td><input id="edit-g-nip" class="input" value="${esc(g.nip || '')}" /></td>
                        <td><select id="edit-g-aktif" class="select"><option value="true" ${g.aktif ? 'selected' : ''}>Aktif</option><option value="false" ${!g.aktif ? 'selected' : ''}>Nonaktif</option></select></td>
                        <td style="text-align:right; white-space:nowrap;">
                          <button type="button" class="btn btn-primary btn-sm" data-save-guru="${esc(g.id)}" data-peran="${esc(g.peran)}">Simpan</button>
                          <button type="button" class="btn btn-sm" data-cancel-guru>Batal</button>
                        </td>
                      </tr>
                    `;
                  }
                  return `
                    <tr>
                      <td><strong>${esc(g.nama)}</strong> ${g.id === state.currentUser.id ? '<span class="badge badge-sage">Anda</span>' : ''}</td>
                      <td>${esc(g.nip || '-')}</td>
                      <td><span class="badge ${g.aktif ? 'badge-sage' : 'badge-terracotta'}">${g.aktif ? 'Aktif' : 'Nonaktif'}</span></td>
                      <td style="text-align:right; white-space:nowrap;">
                        <button type="button" class="btn btn-sm" data-edit-guru="${esc(g.id)}" title="Edit profil">${icon('edit', 'icon-sm')}</button>
                        <button type="button" class="btn btn-sm btn-amber" data-pin-guru="${esc(g.id)}" title="Ganti PIN">${icon('key', 'icon-sm')} PIN</button>
                        ${g.id !== state.currentUser.id ? `<button type="button" class="btn btn-sm btn-danger" data-del-guru="${esc(g.id)}">${icon('trash', 'icon-sm')}</button>` : ''}
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table>
          </div>

          <div class="card" style="padding:15px;">
            <h4 style="margin:0 0 11px; display:flex; align-items:center; gap:7px;">${icon('clipboard', 'icon-sm')} Penugasan Mengajar (${esc(cfg.tahun_ajaran_aktif)} • ${esc(cfg.semester_aktif)})</h4>
            <div class="inline-form-box" style="margin-top:0; margin-bottom:12px;">
              <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:flex-end;">
                <div class="field" style="margin:0; flex:1; min-width:140px;">
                  <label>Guru</label>
                  <select id="pen-guru" class="select">${guruList.filter((g) => g.aktif).map((g) => `<option value="${esc(g.id)}" ${g.id === state.currentUser.id ? 'selected' : ''}>${esc(g.nama)}</option>`).join('')}</select>
                </div>
                <div class="field" style="margin:0; flex:1; min-width:140px;">
                  <label>Mata Pelajaran</label>
                  <select id="pen-mapel" class="select">${mapelList.map((m) => `<option value="${esc(m.id)}">${esc(m.kode)} — ${esc(m.nama)}</option>`).join('')}</select>
                </div>
                <div class="field" style="margin:0; width:125px;">
                  <label>Kelas</label>
                  <select id="pen-kelas" class="select">${kelasList.map((k) => `<option value="${esc(k.id)}">${esc(k.nama)}</option>`).join('')}</select>
                </div>
                <button type="button" class="btn btn-primary" id="btn-add-penugasan">${icon('plus', 'icon-sm')} Tugaskan</button>
              </div>
            </div>
            <table class="simple-table">
              <thead><tr><th>Guru</th><th>Mapel</th><th>Kelas</th><th style="text-align:right;">Aksi</th></tr></thead>
              <tbody>
                ${allPenugasan.map((x) => `
                  <tr>
                    <td>${esc(x.guru ? x.guru.nama : '-')}</td>
                    <td><span class="badge badge-${esc(x.mapel ? x.mapel.tema_warna : 'sage')}">${esc(x.mapel ? x.mapel.kode : '-')}</span></td>
                    <td><strong>${esc(x.kelas ? x.kelas.nama : '-')}</strong></td>
                    <td style="text-align:right;"><button type="button" class="btn btn-sm btn-danger" data-del-pen="${esc(x.id)}">${icon('trash', 'icon-sm')}</button></td>
                  </tr>
                `).join('') || '<tr><td colspan="4" class="muted">Belum ada penugasan pada periode aktif.</td></tr>'}
              </tbody>
            </table>
          </div>
        `;
      }

      const root = $('modal-root');
      root.innerHTML = `
        <div class="modal modal-lg">
          <div class="modal-head">
            <h3>${icon('settings', 'icon-md')} Pusat Pengaturan Data</h3>
            <button type="button" class="btn btn-icon btn-sm" id="modal-close-btn">${icon('close', 'icon-sm')}</button>
          </div>
          <div class="modal-body">
            <div class="subtabs">
              <button type="button" class="btn btn-sm ${state.settingsTab === 'mapel' ? 'btn-primary' : ''}" data-stab="mapel">${icon('book', 'icon-sm')} Mata Pelajaran</button>
              <button type="button" class="btn btn-sm ${state.settingsTab === 'kelas' ? 'btn-primary' : ''}" data-stab="kelas">${icon('school', 'icon-sm')} Kelas</button>
              <button type="button" class="btn btn-sm ${state.settingsTab === 'siswa' ? 'btn-primary' : ''}" data-stab="siswa">${icon('users', 'icon-sm')} Siswa &amp; Import Excel</button>
              <button type="button" class="btn btn-sm ${state.settingsTab === 'guru' ? 'btn-primary' : ''}" data-stab="guru">${icon('shield', 'icon-sm')} Sekolah, Guru &amp; Penugasan</button>
            </div>
            ${tabBody}
          </div>
          <div class="modal-foot">
            <button type="button" class="btn btn-primary" id="modal-done-btn">${icon('check', 'icon-sm')} Selesai &amp; Segarkan</button>
          </div>
        </div>
      `;

      const finish = async () => {
        closeModal();
        if (state.selectedPenugasan) await openWorkspace(state.selectedPenugasan);
        else await enterDashboard();
      };
      $('modal-close-btn').addEventListener('click', finish);
      $('modal-done-btn').addEventListener('click', finish);

      root.querySelectorAll('[data-stab]').forEach((b) => b.addEventListener('click', () => {
        state.settingsTab = b.getAttribute('data-stab');
        state.settingsEditMapelId = null;
        state.settingsEditKelasId = null;
        state.settingsEditSiswaId = null;
        state.settingsEditGuruId = null;
        renderSettingsModal();
      }));

      // Bind Mapel
      if (state.settingsTab === 'mapel') {
        $('btn-set-add-mapel').addEventListener('click', async () => {
          const kode = $('set-mapel-kode').value.trim().toUpperCase();
          const nama = $('set-mapel-nama').value.trim();
          const tema_warna = $('set-mapel-tema').value;
          if (!kode || !nama) return toast('Kode dan nama mapel wajib diisi.', 'error');
          try { await API.saveMapel({ kode, nama, tema_warna }); toast('Mapel ditambahkan.', 'success'); renderSettingsModal(); }
          catch (err) { toast(err.message, 'error'); }
        });
        root.querySelectorAll('[data-edit-mapel]').forEach((b) => b.addEventListener('click', () => {
          state.settingsEditMapelId = b.getAttribute('data-edit-mapel');
          renderSettingsModal();
        }));
        root.querySelectorAll('[data-cancel-mapel]').forEach((b) => b.addEventListener('click', () => {
          state.settingsEditMapelId = null;
          renderSettingsModal();
        }));
        root.querySelectorAll('[data-save-mapel]').forEach((b) => b.addEventListener('click', async () => {
          const id = b.getAttribute('data-save-mapel');
          const kode = $('edit-m-kode').value.trim().toUpperCase();
          const nama = $('edit-m-nama').value.trim();
          const tema_warna = $('edit-m-tema').value;
          if (!kode || !nama) return toast('Kode dan nama mapel wajib diisi.', 'error');
          try {
            await API.saveMapel({ id, kode, nama, tema_warna });
            state.settingsEditMapelId = null;
            toast('Mapel diperbarui.', 'success');
            renderSettingsModal();
          } catch (err) { toast(err.message, 'error'); }
        }));
        root.querySelectorAll('[data-del-mapel]').forEach((b) => b.addEventListener('click', async () => {
          if (!confirm('Hapus mata pelajaran ini?')) return;
          try { await API.deleteMapel(b.getAttribute('data-del-mapel')); renderSettingsModal(); }
          catch (err) { toast(err.message, 'error'); }
        }));
      }

      // Bind Kelas
      if (state.settingsTab === 'kelas') {
        $('btn-set-add-kelas').addEventListener('click', async () => {
          const nama = $('set-kelas-nama').value.trim().toUpperCase();
          const tingkat = Number($('set-kelas-tingkat').value);
          if (!nama) return toast('Nama kelas wajib diisi.', 'error');
          try {
            await API.saveKelas({ nama, tingkat, tahun_ajaran: state.pengaturan.tahun_ajaran_aktif });
            toast('Kelas ditambahkan.', 'success');
            renderSettingsModal();
          } catch (err) { toast(err.message, 'error'); }
        });
        root.querySelectorAll('[data-edit-kelas]').forEach((b) => b.addEventListener('click', () => {
          state.settingsEditKelasId = b.getAttribute('data-edit-kelas');
          renderSettingsModal();
        }));
        root.querySelectorAll('[data-cancel-kelas]').forEach((b) => b.addEventListener('click', () => {
          state.settingsEditKelasId = null;
          renderSettingsModal();
        }));
        root.querySelectorAll('[data-save-kelas]').forEach((b) => b.addEventListener('click', async () => {
          const id = b.getAttribute('data-save-kelas');
          const nama = $('edit-k-nama').value.trim().toUpperCase();
          const tingkat = Number($('edit-k-tingkat').value);
          if (!nama) return toast('Nama kelas wajib diisi.', 'error');
          try {
            await API.saveKelas({ id, nama, tingkat, tahun_ajaran: state.pengaturan.tahun_ajaran_aktif });
            state.settingsEditKelasId = null;
            toast('Kelas diperbarui.', 'success');
            renderSettingsModal();
          } catch (err) { toast(err.message, 'error'); }
        }));
        root.querySelectorAll('[data-del-kelas]').forEach((b) => b.addEventListener('click', async () => {
          if (!confirm('Hapus kelas ini beserta seluruh siswa di dalamnya?')) return;
          try { await API.deleteKelas(b.getAttribute('data-del-kelas')); renderSettingsModal(); }
          catch (err) { toast(err.message, 'error'); }
        }));
      }

      // Bind Siswa
      if (state.settingsTab === 'siswa') {
        const selK = $('set-siswa-kelas');
        if (selK) selK.addEventListener('change', () => {
          state.settingsKelasId = selK.value;
          state.settingsEditSiswaId = null;
          renderSettingsModal();
        });
        $('btn-set-add-siswa').addEventListener('click', async () => {
          if (!state.settingsKelasId) return toast('Buat kelas terlebih dahulu.', 'error');
          const nama = $('set-sw-nama').value.trim();
          if (!nama) return toast('Nama siswa wajib diisi.', 'error');
          try {
            await API.saveSiswa({
              kelas_id: state.settingsKelasId,
              nis: $('set-sw-nis').value.trim(),
              nama,
              jenis_kelamin: $('set-sw-jk').value,
              status: 'aktif'
            });
            toast('Siswa ditambahkan.', 'success');
            renderSettingsModal();
          } catch (err) { toast(err.message, 'error'); }
        });
        $('btn-dl-template-siswa').addEventListener('click', () => {
          if (!window.XLSX) return toast('Library Excel belum siap.', 'error');
          const wb = XLSX.utils.book_new();
          const ws = XLSX.utils.aoa_to_sheet([
            ['NIS', 'Nama', 'JK'],
            ['2026001', 'Ahmad Fauzan', 'L'],
            ['2026002', 'Siti Nurhaliza', 'P']
          ]);
          XLSX.utils.book_append_sheet(wb, ws, 'Template_Siswa');
          XLSX.writeFile(wb, 'Template_Import_Siswa_JurnalKu.xlsx');
        });
        $('file-import-siswa').addEventListener('change', async (e) => {
          const file = e.target.files[0];
          if (!file || !window.XLSX || !state.settingsKelasId) return;
          try {
            const buf = await file.arrayBuffer();
            const wb = XLSX.read(buf, { type: 'array' });
            const json = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
            const rows = json.map((r) => {
              const nama = String(r.Nama || r['Nama Siswa'] || r.nama || '').trim();
              if (!nama) return null;
              const jkRaw = String(r.JK || r['L/P'] || r.jenis_kelamin || 'L').trim().toUpperCase();
              return {
                kelas_id: state.settingsKelasId,
                nis: String(r.NIS || r.nis || '').trim(),
                nama,
                jenis_kelamin: jkRaw.startsWith('P') ? 'P' : 'L',
                status: 'aktif'
              };
            }).filter(Boolean);
            if (!rows.length) return toast('Tidak ada baris siswa valid di file Excel.', 'error');
            showLoading(`Mengimpor ${rows.length} siswa...`);
            await API.bulkInsertSiswa(rows);
            toast(`Berhasil mengimpor ${rows.length} siswa.`, 'success');
            renderSettingsModal();
          } catch (err) {
            toast('Gagal import siswa: ' + err.message, 'error');
          } finally { hideLoading(); }
        });

        root.querySelectorAll('[data-edit-siswa]').forEach((b) => b.addEventListener('click', () => {
          state.settingsEditSiswaId = b.getAttribute('data-edit-siswa');
          renderSettingsModal();
        }));
        root.querySelectorAll('[data-cancel-siswa]').forEach((b) => b.addEventListener('click', () => {
          state.settingsEditSiswaId = null;
          renderSettingsModal();
        }));
        root.querySelectorAll('[data-save-siswa]').forEach((b) => b.addEventListener('click', async () => {
          try {
            await API.saveSiswa({
              id: b.getAttribute('data-save-siswa'),
              nis: $('edit-sw-nis').value.trim(),
              nama: $('edit-sw-nama').value.trim(),
              jenis_kelamin: $('edit-sw-jk').value,
              status: $('edit-sw-status').value
            });
            state.settingsEditSiswaId = null;
            toast('Data siswa diperbarui.', 'success');
            renderSettingsModal();
          } catch (err) { toast(err.message, 'error'); }
        }));
        root.querySelectorAll('[data-del-siswa]').forEach((b) => b.addEventListener('click', async () => {
          if (!confirm('Hapus siswa ini secara permanen? (Gunakan status Pindah jika ingin mempertahankan riwayat presensi/nilai)')) return;
          try { await API.deleteSiswa(b.getAttribute('data-del-siswa')); renderSettingsModal(); }
          catch (err) { toast(err.message, 'error'); }
        }));
      }

      // Bind Guru & Sekolah
      if (state.settingsTab === 'guru') {
        const logoFileInput = $('cfg-logo-file');
        if (logoFileInput) {
          logoFileInput.addEventListener('change', async (e) => {
            const file = e.target.files && e.target.files[0];
            if (!file) return;
            try {
              const dataUri = await compressLogoFile(file);
              $('cfg-logo-url').value = dataUri;
              $('cfg-logo-preview').innerHTML = `<img src="${dataUri}" alt="Preview Logo" />`;
              toast('Logo siap. Klik Simpan Profil & Tampilan untuk menerapkan.', 'info');
            } catch (err) {
              toast(err.message, 'error');
            }
          });
        }
        const resetLogoBtn = $('btn-reset-logo');
        if (resetLogoBtn) {
          resetLogoBtn.addEventListener('click', () => {
            $('cfg-logo-url').value = '';
            if (logoFileInput) logoFileInput.value = '';
            $('cfg-logo-preview').innerHTML = `<img src="${DEFAULT_LOGO_DATA_URI}" alt="Logo Bawaan" />`;
            toast('Logo dikembalikan ke bawaan. Klik Simpan untuk menerapkan.', 'info');
          });
        }
        root.querySelectorAll('[data-tema-opt]').forEach((btn) => {
          btn.addEventListener('click', () => {
            const val = btn.getAttribute('data-tema-opt');
            $('cfg-tema-login').value = val;
            root.querySelectorAll('[data-tema-opt]').forEach((b) => b.classList.toggle('active', b === btn));
          });
        });

        $('btn-save-cfg').addEventListener('click', async () => {
          try {
            const saved = await API.savePengaturan({
              nama_sekolah: $('cfg-sekolah').value.trim() || 'SMP Negeri Anda',
              kota: $('cfg-kota').value.trim(),
              kepala_sekolah: $('cfg-kepsek').value.trim(),
              nip_kepsek: $('cfg-nip-kepsek').value.trim(),
              tahun_ajaran_aktif: $('cfg-ta').value.trim() || '2026/2027',
              semester_aktif: $('cfg-sem').value,
              logo_url: $('cfg-logo-url').value.trim(),
              tema_login: $('cfg-tema-login').value || 'gunung'
            });
            state.pengaturan = saved;
            applyBrandingAndTheme();
            renderLoginMetadata();
            if ($('topbar-school')) $('topbar-school').textContent = saved.nama_sekolah || 'JurnalKu';
            if ($('topbar-period')) $('topbar-period').textContent = `TA ${saved.tahun_ajaran_aktif} • Semester ${saved.semester_aktif}`;
            if (saved._brandLocalOnly) {
              toast('Profil disimpan. Logo & tema tersimpan di perangkat ini (jalankan SQL migrasi v3 di Supabase agar sinkron semua perangkat).', 'info');
            } else {
              toast('Profil sekolah, logo & tema login berhasil disimpan.', 'success');
            }
            renderSettingsModal();
          } catch (err) { toast(err.message, 'error'); }
        });
        $('btn-add-guru').addEventListener('click', async () => {
          const nama = $('new-g-nama').value.trim();
          const nip = $('new-g-nip').value.trim();
          const pin = $('new-g-pin').value.trim();
          if (!nama || !/^\d{4}$/.test(pin)) return toast('Nama guru wajib diisi & PIN harus 4 digit angka.', 'error');
          try {
            await API.buatGuru(nama, nip, pin, 'guru');
            toast(`Akun guru ${nama} berhasil dibuat.`, 'success');
            renderSettingsModal();
          } catch (err) { toast(err.message, 'error'); }
        });
        root.querySelectorAll('[data-edit-guru]').forEach((b) => b.addEventListener('click', () => {
          state.settingsEditGuruId = b.getAttribute('data-edit-guru');
          renderSettingsModal();
        }));
        root.querySelectorAll('[data-cancel-guru]').forEach((b) => b.addEventListener('click', () => {
          state.settingsEditGuruId = null;
          renderSettingsModal();
        }));
        root.querySelectorAll('[data-save-guru]').forEach((b) => b.addEventListener('click', async () => {
          const id = b.getAttribute('data-save-guru');
          const peran = b.getAttribute('data-peran');
          const nama = $('edit-g-nama').value.trim();
          const nip = $('edit-g-nip').value.trim();
          const aktif = $('edit-g-aktif').value === 'true';
          try {
            await API.updateGuru(id, nama, nip, peran, aktif);
            if (id === state.currentUser.id) {
              state.currentUser.nama = nama;
              state.currentUser.nip = nip;
              saveSession(state.currentUser);
            }
            state.settingsEditGuruId = null;
            toast('Profil guru diperbarui.', 'success');
            renderSettingsModal();
          } catch (err) { toast(err.message, 'error'); }
        }));
        root.querySelectorAll('[data-pin-guru]').forEach((b) => b.addEventListener('click', async () => {
          const pinBaru = prompt('Masukkan PIN baru (tepat 4 digit angka):');
          if (pinBaru == null) return;
          if (!/^\d{4}$/.test(pinBaru.trim())) return toast('PIN harus tepat 4 digit angka.', 'error');
          try {
            await API.gantiPinGuru(b.getAttribute('data-pin-guru'), pinBaru.trim());
            toast('PIN berhasil diperbarui.', 'success');
          } catch (err) { toast(err.message, 'error'); }
        }));
        root.querySelectorAll('[data-del-guru]').forEach((b) => b.addEventListener('click', async () => {
          if (!confirm('Hapus akun guru ini?')) return;
          try { await API.hapusGuru(b.getAttribute('data-del-guru')); renderSettingsModal(); }
          catch (err) { toast(err.message, 'error'); }
        }));
        $('btn-add-penugasan').addEventListener('click', async () => {
          const guru_id = $('pen-guru').value;
          const mapel_id = $('pen-mapel').value;
          const kelas_id = $('pen-kelas').value;
          if (!guru_id || !mapel_id || !kelas_id) return toast('Pilih guru, mapel, dan kelas terlebih dahulu.', 'error');
          try {
            await API.addPenugasan({
              guru_id, mapel_id, kelas_id,
              tahun_ajaran: state.pengaturan.tahun_ajaran_aktif,
              semester: state.pengaturan.semester_aktif
            });
            toast('Penugasan mengajar ditambahkan.', 'success');
            renderSettingsModal();
          } catch (err) { toast(err.message, 'error'); }
        });
        root.querySelectorAll('[data-del-pen]').forEach((b) => b.addEventListener('click', async () => {
          if (!confirm('Hapus penugasan mengajar ini beserta seluruh jurnalnya?')) return;
          try { await API.deletePenugasan(b.getAttribute('data-del-pen')); renderSettingsModal(); }
          catch (err) { toast(err.message, 'error'); }
        }));
      }
    } catch (err) {
      toast(err.message, 'error');
    } finally {
      hideLoading();
    }
  }

  function closeModal() {
    $('modal-root').classList.add('hidden');
    $('modal-root').innerHTML = '';
  }

  // =========================================================================
  // GLOBAL EVENT BINDINGS
  // =========================================================================
  let globalEventsBound = false;
  function bindGlobalEvents() {
    if (globalEventsBound) return;
    globalEventsBound = true;
    $('btn-save-setup').addEventListener('click', () => {
      const url = $('setup-url').value.trim();
      const key = $('setup-key').value.trim();
      if (!url.startsWith('http') || key.length < 20) {
        return toast('Pastikan URL Supabase dan Anon Key diisi dengan benar.', 'error');
      }
      API.saveOverrideCredentials(url, key);
      boot();
    });


    $('pin-pad').addEventListener('click', (e) => {
      const btn = e.target.closest('.pin-key');
      if (!btn) return;
      const d = btn.getAttribute('data-digit');
      const act = btn.getAttribute('data-action');
      if (d != null) handlePinInput(d);
      else if (act) handlePinAction(act);
    });

    document.addEventListener('keydown', (e) => {
      if ($('view-login').classList.contains('hidden')) return;
      if (document.activeElement && document.activeElement.tagName === 'SELECT') return;
      if (/^[0-9]$/.test(e.key)) handlePinInput(e.key);
      else if (e.key === 'Backspace') handlePinAction('back');
      else if (e.key === 'Escape') handlePinAction('clear');
    });

    $('btn-open-settings').addEventListener('click', () => openSettingsModal('mapel'));
    $('btn-logout').addEventListener('click', () => {
      clearSavedSession();
      state.currentUser = null;
      state.selectedPenugasan = null;
      state.pinValue = '';
      updatePinDotsDOM();
      setView('login');
    });

    $('btn-back-to-mapel').addEventListener('click', () => {
      state.selectedMapel = null;
      renderDashboardMapel();
      setView('mapel');
    });
    $('btn-back-to-kelas').addEventListener('click', () => {
      state.selectedPenugasan = null;
      renderKelasView();
      setView('kelas');
    });

    document.querySelectorAll('.ws-tab').forEach((b) => {
      b.addEventListener('click', () => switchWorkspaceTab(b.getAttribute('data-tab')));
    });

    $('btn-open-materi-modal').addEventListener('click', openMateriModal);
    $('btn-shortcut-materi').addEventListener('click', openMateriModal);

    // Event delegation Presensi (zero re-render)
    $('presensi-list').addEventListener('click', (e) => {
      const row = e.target.closest('.presensi-row');
      if (!row) return;
      const siswaId = row.getAttribute('data-siswa-id');
      const btn = e.target.closest('[data-action]');
      if (!btn) return;
      const act = btn.getAttribute('data-action');
      if (act === 'cycle') {
        const cur = state.presensiDraft[siswaId].status;
        const next = STATUS_CYCLE[(STATUS_CYCLE.indexOf(cur) + 1) % STATUS_CYCLE.length];
        state.presensiDraft[siswaId].status = next;
        updatePresensiRowDOM(row, siswaId);
      } else if (act === 'note') {
        state.presensiNotesOpen[siswaId] = !state.presensiNotesOpen[siswaId];
        updatePresensiRowDOM(row, siswaId);
        if (state.presensiNotesOpen[siswaId]) {
          row.querySelector('[data-action="note-input"]').focus();
        }
      }
    });
    $('presensi-list').addEventListener('input', (e) => {
      if (e.target.getAttribute('data-action') !== 'note-input') return;
      const row = e.target.closest('.presensi-row');
      const siswaId = row.getAttribute('data-siswa-id');
      state.presensiDraft[siswaId].catatan = e.target.value;
      row.querySelector('[data-action="note"]').classList.toggle('has-note', Boolean(e.target.value.trim()));
    });

    $('presensi-search').addEventListener('input', renderPresensiList);
    $('btn-semua-hadir').addEventListener('click', () => {
      getActiveSiswa().forEach((sw) => {
        state.presensiDraft[sw.id] = { status: 'H', catatan: '' };
      });
      renderPresensiPanel();
      toast('Semua siswa diatur Hadir (H).', 'info');
    });

    $('btn-save-sesi-desktop').addEventListener('click', saveActiveSesi);
    $('btn-hapus-sesi').addEventListener('click', deleteActiveSesi);

    $('mob-seg-presensi').addEventListener('click', () => { state.mobileSegment = 'presensi'; applyMobileSegmentUI(); });
    $('mob-seg-jurnal').addEventListener('click', () => { state.mobileSegment = 'jurnal'; applyMobileSegmentUI(); });
    $('btn-mini-ubah-presensi').addEventListener('click', () => {
      state.mobileSegment = 'presensi';
      applyMobileSegmentUI();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
    $('btn-mobile-primary-action').addEventListener('click', () => {
      if (state.mobileSegment === 'presensi') {
        state.mobileSegment = 'jurnal';
        applyMobileSegmentUI();
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } else {
        saveActiveSesi();
      }
    });

    $('btn-isi-massal').addEventListener('click', openIsiMassalModal);
    $('btn-open-import-nilai').addEventListener('click', openImportNilaiModal);
    $('btn-export-leger').addEventListener('click', exportLegerExcel);
    $('btn-save-leger').addEventListener('click', saveLegerChanges);

    $('print-paper').addEventListener('change', (e) => { state.printPaper = e.target.value; renderPrintPreview(); });
    $('print-orient').addEventListener('change', (e) => { state.printOrient = e.target.value; renderPrintPreview(); });
    $('btn-export-jurnal-xlsx').addEventListener('click', exportJurnalExcel);
    $('btn-print-now').addEventListener('click', () => { updatePrintPageStyle(); window.print(); });
  }

  document.addEventListener('DOMContentLoaded', boot);
})();

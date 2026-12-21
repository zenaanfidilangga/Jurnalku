/**
 * LAYER API SUPABASE JURNALKU v3
 */
(function () {
  const LS_OVERRIDE_KEY = 'jurnalku_supabase_override';

  function getCredentials() {
    const cfg = window.JURNALKU_CONFIG || {};
    let url = (cfg.SUPABASE_URL || '').trim();
    let key = (cfg.SUPABASE_ANON_KEY || '').trim();
    const isPlaceholder = !url || url.includes('MASUKKAN_') || !key || key.includes('MASUKKAN_');
    if (isPlaceholder) {
      try {
        const saved = JSON.parse(localStorage.getItem(LS_OVERRIDE_KEY) || 'null');
        if (saved && saved.url && saved.key) {
          url = saved.url.trim();
          key = saved.key.trim();
        }
      } catch (_) {}
    }
    return { url, key };
  }

  let client = null;

  function initClient() {
    const { url, key } = getCredentials();
    if (!url || !key || url.includes('MASUKKAN_') || key.includes('MASUKKAN_')) {
      client = null;
      return false;
    }
    if (!window.supabase || !window.supabase.createClient) {
      throw new Error('Library Supabase SDK gagal dimuat. Periksa koneksi internet Anda.');
    }
    client = window.supabase.createClient(url, key, {
      auth: { persistSession: false }
    });
    return true;
  }

  function saveOverrideCredentials(url, key) {
    localStorage.setItem(LS_OVERRIDE_KEY, JSON.stringify({ url: url.trim(), key: key.trim() }));
    return initClient();
  }

  function clearOverrideCredentials() {
    localStorage.removeItem(LS_OVERRIDE_KEY);
    client = null;
  }

  function db() {
    if (!client) {
      if (!initClient()) throw new Error('Koneksi Supabase belum dikonfigurasi.');
    }
    return client;
  }

  function unwrap(res, context) {
    if (res.error) {
      console.error('[Supabase Error]', context, res.error);
      throw new Error(res.error.message || ('Gagal memproses ' + context));
    }
    return res.data;
  }

  window.JurnalAPI = {
    initClient,
    getCredentials,
    saveOverrideCredentials,
    clearOverrideCredentials,
    isConfigured: () => {
      const { url, key } = getCredentials();
      return Boolean(url && key && !url.includes('MASUKKAN_') && !key.includes('MASUKKAN_'));
    },

    async getPengaturan() {
      const data = unwrap(
        await db().from('pengaturan_sekolah').select('*').eq('id', 1).maybeSingle(),
        'pengaturan sekolah'
      );
      let localPrefs = {};
      try { localPrefs = JSON.parse(localStorage.getItem('jurnalku_brand_prefs') || '{}'); } catch (_) {}
      const baseCfg = data || {
        id: 1,
        nama_sekolah: 'SMP Negeri Anda',
        kepala_sekolah: '',
        nip_kepsek: '',
        kota: '',
        tahun_ajaran_aktif: '2026/2027',
        semester_aktif: 'Ganjil'
      };
      return {
        ...baseCfg,
        logo_url: (baseCfg.logo_url !== undefined && baseCfg.logo_url !== null) ? baseCfg.logo_url : (localPrefs.logo_url || ''),
        tema_login: baseCfg.tema_login || localPrefs.tema_login || 'gunung'
      };
    },

    async savePengaturan(payload) {
      try {
        localStorage.setItem('jurnalku_brand_prefs', JSON.stringify({
          logo_url: payload.logo_url || '',
          tema_login: payload.tema_login || 'gunung'
        }));
      } catch (_) {}
      const fullPayload = { id: 1, ...payload, updated_at: new Date().toISOString() };
      let res = await db().from('pengaturan_sekolah').upsert(fullPayload).select().single();
      if (res.error && /column|schema cache|logo_url|tema_login/i.test(res.error.message || '')) {
        const { logo_url, tema_login, ...fallbackPayload } = fullPayload;
        res = await db().from('pengaturan_sekolah').upsert(fallbackPayload).select().single();
        const saved = unwrap(res, 'simpan pengaturan sekolah');
        return { ...saved, logo_url: logo_url || '', tema_login: tema_login || 'gunung', _brandLocalOnly: true };
      }
      return unwrap(res, 'simpan pengaturan sekolah');
    },

    async getGuruPublik() {
      return unwrap(await db().from('guru_publik').select('*').order('nama', { ascending: true }), 'daftar guru') || [];
    },
    async loginPin(pin, guruId = null) {
      const data = unwrap(await db().rpc('login_guru_pin', { p_pin: pin, p_guru_id: guruId || null }), 'verifikasi PIN');
      return Array.isArray(data) && data.length > 0 ? data[0] : null;
    },
    async buatGuru(nama, nip, pin, peran = 'guru') {
      return unwrap(await db().rpc('buat_guru_baru', { p_nama: nama, p_nip: nip || '', p_pin: pin, p_peran: peran }), 'tambah guru');
    },
    async updateGuru(id, nama, nip, peran, aktif) {
      return unwrap(await db().rpc('update_guru_profil', { p_guru_id: id, p_nama: nama, p_nip: nip || '', p_peran: peran, p_aktif: aktif }), 'ubah profil guru');
    },
    async gantiPinGuru(id, pinBaru) {
      return unwrap(await db().rpc('ganti_pin_guru', { p_guru_id: id, p_pin_baru: pinBaru }), 'ganti PIN guru');
    },
    async hapusGuru(id) {
      return unwrap(await db().rpc('hapus_guru', { p_guru_id: id }), 'hapus guru');
    },

    async getMapel() {
      return unwrap(await db().from('mapel').select('*').order('nama', { ascending: true }), 'daftar mapel') || [];
    },
    async saveMapel(item) {
      if (item.id) {
        return unwrap(await db().from('mapel').update({ kode: item.kode, nama: item.nama, tema_warna: item.tema_warna }).eq('id', item.id).select().single(), 'update mapel');
      }
      return unwrap(await db().from('mapel').insert({ kode: item.kode, nama: item.nama, tema_warna: item.tema_warna }).select().single(), 'tambah mapel');
    },
    async deleteMapel(id) {
      unwrap(await db().from('mapel').delete().eq('id', id), 'hapus mapel');
    },

    async getKelas(tahunAjaran = null) {
      let q = db().from('kelas').select('*').order('tingkat', { ascending: true }).order('nama', { ascending: true });
      if (tahunAjaran) q = q.eq('tahun_ajaran', tahunAjaran);
      return unwrap(await q, 'daftar kelas') || [];
    },
    async saveKelas(item) {
      if (item.id) {
        return unwrap(await db().from('kelas').update({ nama: item.nama, tingkat: Number(item.tingkat), tahun_ajaran: item.tahun_ajaran }).eq('id', item.id).select().single(), 'update kelas');
      }
      return unwrap(await db().from('kelas').insert({ nama: item.nama, tingkat: Number(item.tingkat), tahun_ajaran: item.tahun_ajaran }).select().single(), 'tambah kelas');
    },
    async deleteKelas(id) {
      unwrap(await db().from('kelas').delete().eq('id', id), 'hapus kelas');
    },

    async getSiswaByKelas(kelasId) {
      return unwrap(await db().from('siswa').select('*').eq('kelas_id', kelasId).order('nama', { ascending: true }), 'daftar siswa') || [];
    },
    async getAllSiswaCounts() {
      const rows = unwrap(await db().from('siswa').select('kelas_id, status'), 'hitung siswa') || [];
      const counts = {};
      rows.forEach((r) => {
        if (r.status === 'aktif') counts[r.kelas_id] = (counts[r.kelas_id] || 0) + 1;
      });
      return counts;
    },
    async saveSiswa(item) {
      if (item.id) {
        return unwrap(await db().from('siswa').update({
          nis: item.nis || '', nama: item.nama, jenis_kelamin: item.jenis_kelamin, status: item.status
        }).eq('id', item.id).select().single(), 'update siswa');
      }
      return unwrap(await db().from('siswa').insert({
        kelas_id: item.kelas_id, nis: item.nis || '', nama: item.nama, jenis_kelamin: item.jenis_kelamin || 'L', status: item.status || 'aktif'
      }).select().single(), 'tambah siswa');
    },
    async bulkInsertSiswa(rows) {
      if (!rows.length) return [];
      return unwrap(await db().from('siswa').insert(rows).select(), 'import siswa');
    },
    async deleteSiswa(id) {
      unwrap(await db().from('siswa').delete().eq('id', id), 'hapus siswa');
    },

    async getPenugasan(filters = {}) {
      let q = db().from('penugasan_mengajar')
        .select('*, mapel(*), kelas(*), guru:guru_publik(id, nama, nip)');
      if (filters.guru_id) q = q.eq('guru_id', filters.guru_id);
      if (filters.tahun_ajaran) q = q.eq('tahun_ajaran', filters.tahun_ajaran);
      if (filters.semester) q = q.eq('semester', filters.semester);
      return unwrap(await q, 'penugasan mengajar') || [];
    },
    async addPenugasan(payload) {
      return unwrap(await db().from('penugasan_mengajar').insert(payload).select().single(), 'tambah penugasan');
    },
    async deletePenugasan(id) {
      unwrap(await db().from('penugasan_mengajar').delete().eq('id', id), 'hapus penugasan');
    },

    async getMateriDanTP(mapelId, tingkat, semester) {
      const materi = unwrap(
        await db().from('materi_inti')
          .select('*, tujuan_pembelajaran(*)')
          .eq('mapel_id', mapelId)
          .eq('tingkat', Number(tingkat))
          .eq('semester', semester)
          .order('urutan', { ascending: true }),
        'materi & TP'
      ) || [];
      materi.forEach((m) => {
        m.tujuan_pembelajaran = (m.tujuan_pembelajaran || []).sort((a, b) => (a.urutan - b.urutan) || a.kode.localeCompare(b.kode));
      });
      return materi;
    },
    async saveMateri(item) {
      if (item.id) {
        return unwrap(await db().from('materi_inti').update({ judul: item.judul, urutan: item.urutan }).eq('id', item.id).select().single(), 'update materi');
      }
      return unwrap(await db().from('materi_inti').insert(item).select().single(), 'tambah materi');
    },
    async deleteMateri(id) {
      unwrap(await db().from('materi_inti').delete().eq('id', id), 'hapus materi');
    },
    async swapMateriUrutan(a, b) {
      unwrap(await db().from('materi_inti').update({ urutan: b.urutan }).eq('id', a.id), 'geser materi');
      unwrap(await db().from('materi_inti').update({ urutan: a.urutan }).eq('id', b.id), 'geser materi');
    },
    async saveTP(item) {
      if (item.id) {
        return unwrap(await db().from('tujuan_pembelajaran').update({ kode: item.kode, deskripsi: item.deskripsi, urutan: item.urutan }).eq('id', item.id).select().single(), 'update TP');
      }
      return unwrap(await db().from('tujuan_pembelajaran').insert(item).select().single(), 'tambah TP');
    },
    async deleteTP(id) {
      unwrap(await db().from('tujuan_pembelajaran').delete().eq('id', id), 'hapus TP');
    },
    async swapTPUrutan(a, b) {
      unwrap(await db().from('tujuan_pembelajaran').update({ urutan: b.urutan }).eq('id', a.id), 'geser TP');
      unwrap(await db().from('tujuan_pembelajaran').update({ urutan: a.urutan }).eq('id', b.id), 'geser TP');
    },

    async getSesiByPenugasan(penugasanId) {
      return unwrap(
        await db().from('sesi_mengajar')
          .select('*, sesi_tp(tp_id), presensi(siswa_id, status, catatan)')
          .eq('penugasan_id', penugasanId)
          .order('pertemuan_ke', { ascending: true }),
        'daftar sesi mengajar'
      ) || [];
    },
    async getSesiCountsByPenugasanIds(ids) {
      if (!ids.length) return {};
      const rows = unwrap(await db().from('sesi_mengajar').select('penugasan_id').in('penugasan_id', ids), 'hitung pertemuan') || [];
      const counts = {};
      rows.forEach((r) => { counts[r.penugasan_id] = (counts[r.penugasan_id] || 0) + 1; });
      return counts;
    },
    async createSesiBaru(penugasanId, pertemuanKe, tanggal) {
      return unwrap(
        await db().from('sesi_mengajar')
          .insert({
            penugasan_id: penugasanId,
            pertemuan_ke: pertemuanKe,
            tanggal: tanggal,
            jam_ke: '1-2',
            jenis_sesi: 'Tatap Muka',
            materi_ringkas: '',
            kegiatan: '',
            catatan: ''
          })
          .select('*, sesi_tp(tp_id), presensi(siswa_id, status, catatan)')
          .single(),
        'buat pertemuan baru'
      );
    },
    async saveSesiLengkap(sesiPayload, tpIds, presensiRows) {
      const savedSesi = unwrap(
        await db().from('sesi_mengajar')
          .update({
            tanggal: sesiPayload.tanggal,
            jam_ke: sesiPayload.jam_ke,
            jenis_sesi: sesiPayload.jenis_sesi,
            materi_ringkas: sesiPayload.materi_ringkas,
            kegiatan: sesiPayload.kegiatan,
            catatan: sesiPayload.catatan,
            updated_at: new Date().toISOString()
          })
          .eq('id', sesiPayload.id)
          .select()
          .single(),
        'simpan jurnal'
      );

      unwrap(await db().from('sesi_tp').delete().eq('sesi_id', sesiPayload.id), 'reset TP sesi');
      if (tpIds.length > 0) {
        unwrap(await db().from('sesi_tp').insert(tpIds.map((tpId) => ({ sesi_id: sesiPayload.id, tp_id: tpId }))), 'simpan TP sesi');
      }

      if (presensiRows.length > 0) {
        const rows = presensiRows.map((p) => ({
          sesi_id: sesiPayload.id,
          siswa_id: p.siswa_id,
          status: p.status,
          catatan: p.catatan || ''
        }));
        unwrap(await db().from('presensi').upsert(rows, { onConflict: 'sesi_id,siswa_id' }), 'simpan presensi');
      }
      return savedSesi;
    },
    async deleteSesi(sesiId) {
      unwrap(await db().from('sesi_mengajar').delete().eq('id', sesiId), 'hapus pertemuan');
    },

    async getNilaiByPenugasan(penugasanId) {
      return unwrap(await db().from('nilai_tp').select('*').eq('penugasan_id', penugasanId), 'leger nilai') || [];
    },
    async upsertNilaiBatch(rows) {
      if (!rows.length) return [];
      const toUpsert = [];
      const toDelete = [];
      rows.forEach((r) => {
        if (r.skor === null || r.skor === '' || Number.isNaN(Number(r.skor))) {
          toDelete.push(r);
        } else {
          toUpsert.push({
            penugasan_id: r.penugasan_id,
            siswa_id: r.siswa_id,
            tp_id: r.tp_id,
            skor: Math.max(0, Math.min(100, Number(r.skor))),
            updated_at: new Date().toISOString()
          });
        }
      });
      if (toUpsert.length > 0) {
        unwrap(await db().from('nilai_tp').upsert(toUpsert, { onConflict: 'penugasan_id,siswa_id,tp_id' }), 'simpan nilai');
      }
      for (const d of toDelete) {
        unwrap(
          await db().from('nilai_tp').delete()
            .eq('penugasan_id', d.penugasan_id).eq('siswa_id', d.siswa_id).eq('tp_id', d.tp_id),
          'kosongkan nilai'
        );
      }
      return true;
    }
  };
})();

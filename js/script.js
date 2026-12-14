const API_URL = "./api/kwintansi.php";

let receipts = [];
let activeEditId = null;

function formatRupiah(num, withDot = false) {
  const formatted = new Intl.NumberFormat("id-ID").format(Number(num) || 0);
  return withDot ? `Rp. ${formatted}` : `Rp ${formatted}`;
}

function formatShortDate(isoDate) {
  if (!isoDate) return "-";
  const [y, m, d] = isoDate.split("-");
  if (!y || !m || !d) return isoDate;
  return `${Number(d)}/${Number(m)}/${String(y).slice(-2)}`;
}

function calculateTotals(record) {
  const totalObat = (record.obat || []).reduce(
    (sum, item) => sum + (Number(item.harga) || 0) * (Number(item.qty) || 0),
    0
  );
  const tarif = Number(record.tarifDokter) || 0;
  return {
    totalObat,
    totalBayar: totalObat + tarif,
  };
}

function escapeAttr(val) {
  return String(val ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll('"', "&quot;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function createMedicineRowElement(item = { kode: "", nama: "", harga: 0, qty: 1 }) {
  const row = document.createElement("div");
  row.className = "medicine-row row g-1 align-items-center";
  row.innerHTML = `
    <div class="col-2">
      <input type="text" placeholder="Kode" value="${escapeAttr(item.kode)}"
        class="med-kode form-control form-control-sm" />
    </div>
    <div class="col-4">
      <input type="text" placeholder="Nama Obat" value="${escapeAttr(item.nama)}"
        class="med-nama form-control form-control-sm" />
    </div>
    <div class="col-3">
      <input type="number" min="0" step="100" placeholder="Harga" value="${Number(item.harga) || 0}"
        class="med-harga form-control form-control-sm" />
    </div>
    <div class="col-2">
      <input type="number" min="1" step="1" placeholder="Qty" value="${Number(item.qty) || 1}"
        class="med-qty form-control form-control-sm" />
    </div>
    <div class="col-1 text-end">
      <button type="button" title="Hapus baris obat"
        class="btn-remove-med btn btn-annisa-outline btn-sm px-2 py-1 fw-bold">
        ×
      </button>
    </div>
  `;

  row.querySelectorAll("input").forEach((input) => {
    input.addEventListener("input", syncPreviewFromForm);
  });

  row.querySelector(".btn-remove-med").addEventListener("click", () => {
    const container = document.getElementById("medicine-rows");
    if (container.children.length > 1) {
      row.remove();
      syncPreviewFromForm();
    }
  });

  return row;
}

function renderMedicineFormRows(obatList = []) {
  const container = document.getElementById("medicine-rows");
  container.innerHTML = "";
  const list = obatList.length ? obatList : [{ kode: "", nama: "", harga: 0, qty: 1 }];
  list.forEach((item) => container.appendChild(createMedicineRowElement(item)));
}

function getFormData() {
  const obatRows = Array.from(document.querySelectorAll("#medicine-rows .medicine-row"));
  const obat = obatRows
    .map((row) => ({
      kode: row.querySelector(".med-kode").value.trim(),
      nama: row.querySelector(".med-nama").value.trim(),
      harga: Number(row.querySelector(".med-harga").value) || 0,
      qty: Math.max(1, Number(row.querySelector(".med-qty").value) || 1),
    }))
    .filter((item) => item.kode || item.nama || item.harga > 0);

  return {
    id: activeEditId || document.getElementById("no-kwitansi").value.trim(),
    noKwitansi: document.getElementById("no-kwitansi").value.trim(),
    tglKwitansi: document.getElementById("tgl-kwitansi").value,
    noPasien: document.getElementById("no-pasien").value.trim(),
    namaPasien: document.getElementById("nama-pasien").value.trim(),
    alamat: document.getElementById("alamat-pasien").value.trim(),
    telp: document.getElementById("telp-pasien").value.trim(),
    kodeDokter: document.getElementById("kode-dokter").value.trim(),
    namaDokter: document.getElementById("nama-dokter").value.trim(),
    spesialis: document.getElementById("spesialis").value.trim(),
    tarifDokter: Number(document.getElementById("tarif-dokter").value) || 0,
    obat,
  };
}

function renderReceiptPreview(data) {
  if (!data) return;
  document.getElementById("view-no-kwitansi").textContent = `: ${data.noKwitansi || "-"}`;
  document.getElementById("view-no-pasien").textContent = `: ${data.noPasien || "-"}`;
  document.getElementById("view-nama-pasien").textContent = `: ${data.namaPasien || "-"}`;
  document.getElementById("view-alamat-pasien").textContent = `: ${data.alamat || "-"}`;
  document.getElementById("view-telp-pasien").textContent = `: ${data.telp || "-"}`;

  document.getElementById("view-tgl-kwitansi").textContent = `: ${formatShortDate(data.tglKwitansi)}`;
  document.getElementById("view-kode-dokter").textContent = `: ${data.kodeDokter || "-"}`;
  document.getElementById("view-nama-dokter").textContent = `: ${data.namaDokter || "-"}`;
  document.getElementById("view-spesialis").textContent = `: ${data.spesialis || "-"}`;
  document.getElementById("view-tarif-dokter").textContent = `: ${formatRupiah(data.tarifDokter)}`;

  const tbody = document.getElementById("view-medicine-body");
  tbody.innerHTML = "";

  const items = data.obat && data.obat.length ? data.obat : [];
  if (!items.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-3 opacity-75">Belum ada rincian obat</td></tr>`;
  } else {
    items.forEach((item) => {
      const jumlah = (Number(item.harga) || 0) * (Number(item.qty) || 0);
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td>${escapeAttr(item.kode || "-")}</td>
        <td>${escapeAttr(item.nama || "-")}</td>
        <td class="text-end">${formatRupiah(item.harga)}</td>
        <td class="text-center">${Number(item.qty) || 0}</td>
        <td class="text-end fw-semibold">${formatRupiah(jumlah)}</td>
      `;
      tbody.appendChild(tr);
    });
  }

  const { totalObat, totalBayar } = calculateTotals(data);
  document.getElementById("view-total-obat").textContent = formatRupiah(totalObat, true);
  document.getElementById("view-total-bayar").textContent = formatRupiah(totalBayar, true);
}

function syncPreviewFromForm() {
  renderReceiptPreview(getFormData());
}

function renderTable() {
  const tbody = document.getElementById("receipt-table-body");
  tbody.innerHTML = "";

  if (!receipts.length) {
    tbody.innerHTML = `<tr><td colspan="5" class="text-center py-3 opacity-75">Data tidak ditemukan</td></tr>`;
    return;
  }

  receipts.forEach((item) => {
    const { totalBayar } = calculateTotals(item);
    const tr = document.createElement("tr");
    tr.innerHTML = `
      <td>
        <div class="fw-bold">${escapeAttr(item.noKwitansi)}</div>
        <div class="opacity-75" style="font-size: 0.75rem;">${formatShortDate(item.tglKwitansi)}</div>
      </td>
      <td>
        <div class="fw-semibold">${escapeAttr(item.namaPasien)}</div>
        <div class="opacity-75" style="font-size: 0.75rem;">${escapeAttr(item.noPasien)} · ${escapeAttr(item.alamat)}</div>
      </td>
      <td>
        <div>${escapeAttr(item.namaDokter)}</div>
        <div class="opacity-75" style="font-size: 0.75rem;">${escapeAttr(item.spesialis)}</div>
      </td>
      <td class="text-end fw-bold">${formatRupiah(totalBayar)}</td>
      <td class="text-center text-nowrap">
        <button data-action="view" data-id="${escapeAttr(item.id)}" class="btn btn-annisa-outline btn-sm py-0 px-2">Lihat</button>
        <button data-action="edit" data-id="${escapeAttr(item.id)}" class="btn btn-annisa-secondary btn-sm py-0 px-2">Edit</button>
        <button data-action="delete" data-id="${escapeAttr(item.id)}" class="btn btn-annisa-primary btn-sm py-0 px-2">Hapus</button>
      </td>
    `;
    tbody.appendChild(tr);
  });
}

async function fetchReceipts(keyword = "", selectFirstPreview = false) {
  const params = new URLSearchParams();
  if (keyword.trim()) {
    params.set("q", keyword.trim());
  }
  const url = params.toString() ? `${API_URL}?${params}` : API_URL;
  const res = await fetch(url);
  const json = await res.json();
  if (!res.ok || !json.ok) {
    throw new Error(json.message || "Gagal memuat data dari server");
  }
  receipts = json.data || [];
  renderTable();
  if (selectFirstPreview && receipts.length) {
    renderReceiptPreview(receipts[0]);
  }
}

function fillForm(record) {
  activeEditId = record.id;
  document.getElementById("form-title").textContent = `Edit Kwitansi (${record.noKwitansi})`;
  document.getElementById("edit-badge").classList.remove("d-none");

  document.getElementById("no-kwitansi").value = record.noKwitansi;
  document.getElementById("tgl-kwitansi").value = record.tglKwitansi;
  document.getElementById("no-pasien").value = record.noPasien;
  document.getElementById("nama-pasien").value = record.namaPasien;
  document.getElementById("alamat-pasien").value = record.alamat;
  document.getElementById("telp-pasien").value = record.telp;
  document.getElementById("kode-dokter").value = record.kodeDokter;
  document.getElementById("nama-dokter").value = record.namaDokter;
  document.getElementById("spesialis").value = record.spesialis;
  document.getElementById("tarif-dokter").value = record.tarifDokter;

  renderMedicineFormRows(record.obat);
  renderReceiptPreview(record);
}

function resetFormToBlank() {
  activeEditId = null;
  document.getElementById("form-title").textContent = "Form Kwitansi & Data Pasien";
  document.getElementById("edit-badge").classList.add("d-none");
  document.getElementById("receipt-form").reset();
  document.getElementById("tgl-kwitansi").valueAsDate = new Date();
  renderMedicineFormRows([{ kode: "", nama: "", harga: 0, qty: 1 }]);
  syncPreviewFromForm();
}

function initEvents() {
  document.getElementById("receipt-form").addEventListener("input", syncPreviewFromForm);

  document.getElementById("btn-add-medicine").addEventListener("click", () => {
    const container = document.getElementById("medicine-rows");
    container.appendChild(createMedicineRowElement());
    syncPreviewFromForm();
  });

  document.getElementById("receipt-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const formData = getFormData();
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(formData),
      });
      const json = await res.json();
      if (!res.ok || !json.ok) {
        alert(json.message || "Gagal menyimpan data");
        return;
      }
      activeEditId = json.id || formData.noKwitansi;
      await fetchReceipts(document.getElementById("search-input").value);
      const savedItem = receipts.find((r) => r.id === activeEditId) || formData;
      renderReceiptPreview(savedItem);
    } catch (err) {
      alert(err.message);
    }
  });

  document.getElementById("btn-reset-form").addEventListener("click", resetFormToBlank);
  document.getElementById("btn-new-receipt").addEventListener("click", resetFormToBlank);

  document.getElementById("btn-print").addEventListener("click", () => {
    window.print();
  });

  document.getElementById("search-input").addEventListener("input", async (e) => {
    try {
      await fetchReceipts(e.target.value);
    } catch (err) {
      console.error(err);
    }
  });

  document.getElementById("receipt-table-body").addEventListener("click", async (e) => {
    const btn = e.target.closest("button[data-action]");
    if (!btn) return;
    const { action, id } = btn.dataset;
    const target = receipts.find((r) => String(r.id) === String(id));
    if (!target) return;

    if (action === "view") {
      renderReceiptPreview(target);
    } else if (action === "edit") {
      fillForm(target);
    } else if (action === "delete") {
      if (!confirm(`Hapus kwitansi ${target.noKwitansi}?`)) return;
      try {
        const res = await fetch(`${API_URL}?id=${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        const json = await res.json();
        if (!res.ok || !json.ok) {
          alert(json.message || "Gagal menghapus data");
          return;
        }
        if (String(activeEditId) === String(id)) {
          resetFormToBlank();
        }
        await fetchReceipts(document.getElementById("search-input").value, true);
      } catch (err) {
        alert(err.message);
      }
    }
  });
}

document.addEventListener("DOMContentLoaded", async () => {
  initEvents();
  renderMedicineFormRows([{ kode: "", nama: "", harga: 0, qty: 1 }]);
  try {
    await fetchReceipts("", true);
  } catch (err) {
    console.error(err);
    alert("Pastikan server PHP & MySQL aktif serta database db_klinik_annisa sudah dibuat.");
  }
});
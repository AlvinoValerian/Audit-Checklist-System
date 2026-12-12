import { NoFindingsReport } from "@/types/ai";
import { loadBase64Image, sanitizePdfText } from "@/utils/reportExporter";

/**
 * Lazy loader jsPDF (dependensi browser hanya dimuat saat tombol unduh diklik).
 */
async function getJsPDF() {
  const mod = await import("jspdf");
  return mod.jsPDF || (mod as any).default?.jsPDF || (mod as any).default;
}

// ==================== GEOMETRI HALAMAN A4 (mm) ====================
const PAGE_W = 210;
const MARGIN = 15;
const CONTENT_W = PAGE_W - MARGIN * 2; // 180
const CONTENT_TOP = 22;
const CONTENT_BOTTOM = 268;
const FOOTER_LINE_Y = 279;
const FOOTER_TEXT_Y = 284;
const CONTENT_H = CONTENT_BOTTOM - CONTENT_TOP;

type Photo = { dataUrl: string; format: "JPEG" | "PNG"; width: number; height: number } | null;

/** Tinggi satu baris teks (mm) untuk ukuran font tertentu (leading 1.32). */
const lineHeight = (fontSize: number) => fontSize * 0.3528 * 1.32;

/** Rasio aspek gambar dari data URL agar foto tidak gepeng. */
function getAspectRatio(dataUrl: string): Promise<number> {
  return new Promise((resolve, reject) => {
    if (typeof window === "undefined" || typeof Image === "undefined") {
      reject(new Error("no-image-env"));
      return;
    }
    const img = new Image();
    img.onload = () => {
      const w = img.naturalWidth || img.width;
      const h = img.naturalHeight || img.height;
      if (!w || !h) reject(new Error("no-size"));
      else resolve(w / h);
    };
    img.onerror = () => reject(new Error("load-failed"));
    img.src = dataUrl;
  });
}

async function loadPhoto(url?: string): Promise<Photo> {
  if (!url) return null;
  const base = await loadBase64Image(url);
  if (!base) return null;
  let aspect = 4 / 3;
  try {
    aspect = await getAspectRatio(base.dataUrl);
  } catch {
    // Pakai rasio default 4:3 bila dimensi tidak bisa dibaca
  }
  const safeAspect = Number.isFinite(aspect) && aspect > 0 ? aspect : 4 / 3;
  return {
    dataUrl: base.dataUrl,
    format: base.format,
    width: safeAspect * 100,
    height: 100,
  };
}

/**
 * Membuat PDF gabungan seluruh temuan jawaban 'NO' pada satu bulan,
 * dikelompokkan berdasarkan nama toko. Setiap toko dimulai pada halaman baru,
 * dan setiap temuan memiliki blok dokumentasi fotonya sendiri.
 */
export async function generateNoFindingsPdfBlob(
  reportData: NoFindingsReport
): Promise<{ blob: Blob; fileName: string }> {
  const JsPDFConstructor = await getJsPDF();
  const doc = new JsPDFConstructor({ orientation: "portrait", unit: "mm", format: "a4" });
  doc.setLineHeightFactor(1.32);

  let y = MARGIN;

  // ==================== PEMBANTU GAMBAR TEKS ====================
  const setFont = (size: number, style: "normal" | "bold" = "normal", color?: [number, number, number]) => {
    doc.setFont("helvetica", style);
    doc.setFontSize(size);
    if (color) doc.setTextColor(color[0], color[1], color[2]);
  };

  /** Potong satu baris agar tidak melewati lebar maksimum (mm). */
  const fitText = (text: string, maxWidth: number): string => {
    const clean = text.replace(/\s+/g, " ").trim();
    if (!clean) return "-";
    if (doc.getTextWidth(clean) <= maxWidth) return clean;
    const ellipsis = "...";
    let low = 0;
    let high = clean.length;
    while (low < high) {
      const mid = Math.ceil((low + high) / 2);
      const candidate = clean.slice(0, mid).trimEnd() + ellipsis;
      if (doc.getTextWidth(candidate) <= maxWidth) low = mid;
      else high = mid - 1;
    }
    return clean.slice(0, low).trimEnd() + ellipsis;
  };

  /** Tulis teks dibungkus rapi. Font & ukuran harus sudah diatur pemanggil. */
  const wrapText = (text: string, width: number, maxLines?: number): string[] => {
    const clean = text.trim();
    if (!clean) return [];
    let lines: string[] = doc.splitTextToSize(clean, width);
    if (!lines.length) return [];
    if (maxLines && lines.length > maxLines) {
      lines = lines.slice(0, maxLines);
      const last = lines[lines.length - 1];
      lines[lines.length - 1] = fitText(`${last} ...`, width);
    }
    return lines;
  };

  const runningHeader = () => {
    setFont(7, "normal", [148, 163, 184]);
    doc.text(
      sanitizePdfText(`Laporan Temuan 'NO' - ${reportData.monthLabel}`),
      MARGIN,
      11
    );
    doc.text("Audit & Compliance Management System", PAGE_W - MARGIN, 11, { align: "right" });
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, 13.5, PAGE_W - MARGIN, 13.5);
    y = CONTENT_TOP;
  };

  const newPage = () => {
    doc.addPage();
    runningHeader();
  };

  const ensure = (height: number) => {
    if (y + height > CONTENT_BOTTOM) newPage();
  };

  // ==================== MUAT GAMBAR ====================
  const photoMap = new Map<string, Photo>();
  await Promise.all(
    reportData.groups.flatMap((group) =>
      group.items.map(async (item) => {
        const loaded = await loadPhoto(item.photoUrl);
        if (loaded) photoMap.set(item.id, loaded);
      })
    )
  );

  // ==================== 1. HALAMAN JUDUL & RINGKASAN ====================
  runningHeader();

  doc.setFillColor(15, 41, 55);
  doc.roundedRect(MARGIN, y, CONTENT_W, 20, 1.5, 1.5, "F");
  doc.setTextColor(255, 255, 255);
  setFont(12, "bold", [255, 255, 255]);
  doc.text("LAPORAN TEMUAN 'NO' (KETIDAKSESUAIAN)", MARGIN + 5, y + 8);
  setFont(8, "normal", [203, 213, 225]);
  doc.text(`Periode: ${sanitizePdfText(reportData.monthLabel)}`, MARGIN + 5, y + 14.5);
  setFont(7, "normal", [148, 163, 184]);
  doc.text("STRICTLY CONFIDENTIAL", PAGE_W - MARGIN - 5, y + 14.5, { align: "right" });
  y += 26;

  // Ringkasan
  doc.setFillColor(248, 250, 252);
  doc.setDrawColor(226, 232, 240);
  doc.setLineWidth(0.3);
  doc.roundedRect(MARGIN, y, CONTENT_W, 13, 1, 1, "FD");
  setFont(8.5, "bold", [15, 23, 42]);
  doc.text(`Total Temuan: ${reportData.totalFindings}`, MARGIN + 5, y + 8);
  doc.text(`Jumlah Toko: ${reportData.totalStores}`, MARGIN + 70, y + 8);
  const printedAt = new Date(reportData.generatedAt || Date.now());
  const printedStr = `${String(printedAt.getDate()).padStart(2, "0")}/${String(
    printedAt.getMonth() + 1
  ).padStart(2, "0")}/${printedAt.getFullYear()} ${String(printedAt.getHours()).padStart(2, "0")}:${String(
    printedAt.getMinutes()
  ).padStart(2, "0")}`;
  setFont(7.5, "normal", [100, 116, 139]);
  doc.text(`Dicetak: ${printedStr}`, PAGE_W - MARGIN - 5, y + 8, { align: "right" });
  y += 19;

  // Lingkup toko yang diminta di chat (bila laporan dibatasi ke toko tertentu)
  if (reportData.stores && reportData.stores.length > 0) {
    setFont(8, "normal", [51, 65, 85]);
    const scopeLines = wrapText(
      sanitizePdfText(`Toko: ${reportData.stores.join(", ")}`),
      CONTENT_W
    );
    doc.text(scopeLines, MARGIN, y, { baseline: "top" });
    y += scopeLines.length * lineHeight(8) + 4;
  }

  if (reportData.totalFindings === 0) {
    setFont(9, "normal", [100, 116, 139]);
    const lines = wrapText(
      sanitizePdfText(`Tidak ada temuan jawaban 'NO' pada periode ${reportData.monthLabel}.`),
      CONTENT_W
    );
    doc.text(lines, MARGIN, y, { baseline: "top" });
    y += lines.length * lineHeight(9) + 6;
  }

  // ==================== 2. REKAPITULASI PER TOKO ====================
  if (reportData.groups.length > 0) {
    ensure(24);
    setFont(9, "bold", [15, 41, 55]);
    doc.text("REKAPITULASI PER TOKO", MARGIN, y + 4);
    y += 8;

    // Header tabel (lebar kolom: nama 112, kota 45, jumlah 23)
    const COL_NAME_W = 112;
    const COL_CITY_W = 45;
    doc.setFillColor(15, 41, 55);
    doc.rect(MARGIN, y, CONTENT_W, 7, "F");
    setFont(7.5, "bold", [255, 255, 255]);
    doc.text("NAMA TOKO", MARGIN + 3, y + 4.8);
    doc.text("KOTA", MARGIN + 3 + COL_NAME_W, y + 4.8);
    doc.text("JUMLAH", MARGIN + CONTENT_W - 3, y + 4.8, { align: "right" });
    y += 7;

    reportData.groups.forEach((group, idx) => {
      ensure(6.5);
      if (idx % 2 === 0) {
        doc.setFillColor(248, 250, 252);
        doc.rect(MARGIN, y, CONTENT_W, 6.5, "F");
      }
      setFont(7.5, "normal", [51, 65, 85]);
      const name = fitText(sanitizePdfText(group.storeName), COL_NAME_W - 6);
      const city = fitText(sanitizePdfText(group.storeCity || "-"), COL_CITY_W - 6);
      doc.text(name, MARGIN + 3, y + 4.4);
      doc.text(city, MARGIN + 3 + COL_NAME_W, y + 4.4);
      setFont(7.5, "bold", [15, 23, 42]);
      doc.text(String(group.totalFindings), MARGIN + CONTENT_W - 3, y + 4.4, { align: "right" });
      y += 6.5;
    });
  }

  // ==================== 3. RINCIAN PER TOKO ====================
  const CARD_PAD = 4.5;
  const INNER_W = CONTENT_W - CARD_PAD * 2;
  const STORE_BAND_MIN_H = 12;

  reportData.groups.forEach((group, groupIndex) => {
    // Pita judul toko
    setFont(9.5, "bold");
    const groupTitleLines = wrapText(sanitizePdfText(group.storeName), CONTENT_W - 64);
    const titleBlockH = Math.max(1, groupTitleLines.length) * lineHeight(9.5);
    const bandH = Math.max(STORE_BAND_MIN_H, titleBlockH + 5);

    // Toko pertama lanjut di halaman rekap agar tidak ada jarak kosong.
    // Toko berikutnya selalu mulai di halaman baru.
    if (groupIndex > 0) {
      newPage();
    } else {
      ensure(bandH + 34);
    }

    const bandTop = y;
    const bandCenterY = bandTop + bandH / 2;

    doc.setFillColor(15, 41, 55);
    doc.roundedRect(MARGIN, bandTop, CONTENT_W, bandH, 1, 1, "F");

    setFont(9.5, "bold", [255, 255, 255]);
    if (groupTitleLines.length) {
      doc.text(groupTitleLines, MARGIN + 4, bandTop + (bandH - titleBlockH) / 2, {
        baseline: "top",
      });
    }

    // Kota & jumlah temuan: sejajar tengah dengan judul toko
    setFont(7.5, "normal", [203, 213, 225]);
    if (group.storeCity) {
      doc.text(fitText(sanitizePdfText(group.storeCity), 30), PAGE_W - MARGIN - 24, bandCenterY, {
        align: "right",
        baseline: "middle",
      });
    }
    setFont(7.5, "bold", [148, 197, 220]);
    doc.text(`${group.totalFindings} temuan`, PAGE_W - MARGIN - 4, bandCenterY, {
      align: "right",
      baseline: "middle",
    });
    y = bandTop + bandH + 6;

    group.items.forEach((item, index) => {
      const photo = photoMap.get(item.id) || null;
      const isHigh = item.priorityCode === "High";
      const priorityLabel = `PRIORITAS ${(item.priority || (isHigh ? "Tinggi" : "Rendah")).toUpperCase()}`;

      // ---- Ukur tinggi blok teks ----
      const metaH = 9.5; // baris nomor/tanggal + baris PIC/kategori
      setFont(8.5, "bold");
      const taskLinesAll = wrapText(sanitizePdfText(item.task || "Butir checklist"), INNER_W);
      setFont(7.5, "normal");
      const noteText = item.note ? sanitizePdfText(`Catatan: ${item.note}`) : "";
      const noteLinesAll = noteText ? wrapText(noteText, INNER_W) : [];

      // ---- Ukur blok foto (satu foto per temuan, di bawah teks) ----
      const PHOTO_MAX_W = Math.min(INNER_W, 90);
      const PHOTO_MAX_H = 58;
      let photoW = 0;
      let photoH = 0;
      if (photo) {
        const ratio = photo.width / photo.height || 4 / 3;
        photoW = PHOTO_MAX_W;
        photoH = photoW / ratio;
        if (photoH > PHOTO_MAX_H) {
          photoH = PHOTO_MAX_H;
          photoW = photoH * ratio;
        }
      }
      const photoBlockH = photo ? photoH + 5.5 : 0;

      // ---- Batasi jumlah baris agar kartu tidak melewati batas halaman ----
      const availableTextH = CONTENT_H - metaH - photoBlockH - CARD_PAD * 2 - 4;
      const maxTaskLines = Math.max(2, Math.floor((availableTextH - lineHeight(7.5) * 2) / lineHeight(8.5)));
      const taskLines = taskLinesAll.slice(0, maxTaskLines);
      if (taskLinesAll.length > maxTaskLines && taskLines.length) {
        taskLines[taskLines.length - 1] = fitText(`${taskLines[taskLines.length - 1]} ...`, INNER_W);
      }
      const remainingH =
        availableTextH - taskLines.length * lineHeight(8.5) - (noteLinesAll.length ? 1.5 : 0);
      const maxNoteLines = Math.max(0, Math.floor(remainingH / lineHeight(7.5)));
      const noteLines = noteLinesAll.slice(0, maxNoteLines);
      if (noteLinesAll.length > maxNoteLines && noteLines.length) {
        noteLines[noteLines.length - 1] = fitText(`${noteLines[noteLines.length - 1]} ...`, INNER_W);
      }

      const taskH = taskLines.length * lineHeight(8.5);
      const noteH = noteLines.length ? 1.5 + noteLines.length * lineHeight(7.5) : 0;
      const cardH = CARD_PAD * 2 + metaH + taskH + noteH + (photoBlockH ? photoBlockH + 1.5 : 0);

      ensure(cardH + 4);

      // ---- Bingkai kartu temuan ----
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
      doc.setLineWidth(0.3);
      doc.roundedRect(MARGIN, y, CONTENT_W, cardH, 1.2, 1.2, "FD");

      // Aksen kiri sesuai prioritas
      doc.setFillColor(isHigh ? 190 : 30, isHigh ? 18 : 64, isHigh ? 60 : 175);
      doc.roundedRect(MARGIN, y, 1.6, cardH, 0.6, 0.6, "F");

      const x = MARGIN + CARD_PAD + 1.6;

      // Baris 1: nomor + tanggal/jam
      setFont(7.5, "bold", [15, 41, 55]);
      doc.text(`${index + 1}.`, x, y + 5);
      setFont(7.5, "normal", [100, 116, 139]);
      doc.text(
        fitText(sanitizePdfText(`${item.date}  •  Jam ${item.time}`), INNER_W - 34),
        x + 5.5,
        y + 5
      );

      // Badge prioritas (kanan atas)
      const badgeW = 24;
      const badgeX = PAGE_W - MARGIN - badgeW - CARD_PAD;
      doc.setFillColor(isHigh ? 190 : 30, isHigh ? 18 : 64, isHigh ? 60 : 175);
      doc.roundedRect(badgeX, y + 2.2, badgeW, 4.6, 0.8, 0.8, "F");
      setFont(6, "bold", [255, 255, 255]);
      doc.text(fitText(priorityLabel, badgeW - 2), badgeX + badgeW / 2, y + 5.3, { align: "center" });

      // Baris 2: PIC + kategori
      setFont(6.8, "normal", [100, 116, 139]);
      doc.text(fitText(sanitizePdfText(`PIC: ${item.staffName || "-"}`), INNER_W * 0.52), x, y + 9);
      doc.text(
        fitText(sanitizePdfText(`Kategori: ${item.category || "-"}`), INNER_W * 0.42),
        PAGE_W - MARGIN - CARD_PAD,
        y + 9,
        { align: "right" }
      );

      // Butir temuan
      let cursorY = y + CARD_PAD + metaH;
      setFont(8.5, "bold", [15, 23, 42]);
      if (taskLines.length) doc.text(taskLines, x, cursorY, { baseline: "top" });
      cursorY += taskH;

      // Catatan
      if (noteLines.length) {
        cursorY += 1.5;
        setFont(7.5, "normal", [71, 85, 105]);
        doc.text(noteLines, x, cursorY, { baseline: "top" });
        cursorY += noteLines.length * lineHeight(7.5);
      }

      // Dokumentasi foto (blok sendiri di bawah teks)
      if (photo) {
        cursorY += 2.5;
        try {
          doc.addImage(photo.dataUrl, photo.format, x, cursorY, photoW, photoH);
          doc.setDrawColor(203, 213, 225);
          doc.setLineWidth(0.2);
          doc.rect(x, cursorY, photoW, photoH);
          setFont(6, "normal", [148, 163, 184]);
          doc.text(
            fitText(sanitizePdfText(item.photoCaption || "Dokumentasi audit"), photoW),
            x,
            cursorY + photoH + 3.6
          );
        } catch {
          // Abaikan gambar yang gagal dirender
        }
      }

      y += cardH + 4;
    });
  });

  // ==================== 4. FOOTER NOMOR HALAMAN ====================
  const totalPages = doc.getNumberOfPages();
  for (let page = 1; page <= totalPages; page += 1) {
    doc.setPage(page);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(MARGIN, FOOTER_LINE_Y, PAGE_W - MARGIN, FOOTER_LINE_Y);
    setFont(7, "normal", [148, 163, 184]);
    doc.text(
      sanitizePdfText(`Laporan Temuan 'NO' - ${reportData.monthLabel}`),
      MARGIN,
      FOOTER_TEXT_Y
    );
    doc.text(`Halaman ${page} dari ${totalPages}`, PAGE_W - MARGIN, FOOTER_TEXT_Y, {
      align: "right",
    });
  }

  const fileName = `Temuan_NO_${reportData.monthLabel
    .replace(/\s*&\s*/g, "_dan_")
    .replace(/\s+/g, "_")}.pdf`;
  const blob = doc.output("blob") as Blob;
  return { blob, fileName };
}

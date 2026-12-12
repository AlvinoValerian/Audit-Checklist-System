export interface ChatMessage {
  id: string;
  sender: "user" | "assistant";
  senderName: string;
  timestamp: string;
  content: string;
  suggestions?: string[];
  isDraft?: boolean;
  /** true bila jawaban ini menjawab permintaan laporan temuan 'NO'. */
  hasNoFindingsReport?: boolean;
}

export interface NoFindingItem {
  id: string;
  date: string;
  time: string;
  scheduleTitle: string;
  task: string;
  category: string;
  priority: string;
  priorityCode: "High" | "Low";
  note: string;
  staffName: string;
  photoUrl: string;
  photoCaption: string;
}

export interface NoFindingStoreGroup {
  storeName: string;
  storeCity: string;
  totalFindings: number;
  items: NoFindingItem[];
}

export interface NoFindingsReport {
  month: string;
  monthLabel: string;
  /** Daftar bulan yang dipakai pada laporan (YYYY-MM). */
  months?: string[];
  /** Label periode, mis. "November 2026 & Desember 2026". */
  periodLabel?: string;
  /** Nama toko yang dipakai sebagai filter laporan. */
  stores?: string[];
  generatedAt: string;
  totalFindings: number;
  totalStores: number;
  groups: NoFindingStoreGroup[];
}

export type AIKnowledgeSection = "rule" | "knowledge";

export interface AIKnowledgeEntry {
  id: string;
  section: AIKnowledgeSection;
  title: string;
  content: string;
  sortOrder: number;
  isActive: boolean;
  updatedBy?: string | null;
  updatedAt?: string | null;
}

export interface AIKnowledgeFormValues {
  section: AIKnowledgeSection;
  title: string;
  content: string;
  sortOrder: number;
  isActive: boolean;
}

export const SECTION_LABELS: Record<AIKnowledgeSection, string> = {
  rule: "Aturan AI",
  knowledge: "Basis Pengetahuan",
};

export const SECTION_DESCRIPTIONS: Record<AIKnowledgeSection, string> = {
  rule: "Perintah wajib yang mengatur cara AI menjawab dan menyusun laporan.",
  knowledge: "Standar, kategori, dan pedoman audit yang dipakai AI sebagai rujukan.",
};

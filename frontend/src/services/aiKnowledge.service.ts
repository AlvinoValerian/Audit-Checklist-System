import { apiFetch } from "@/lib/api-client";
import {
  AIKnowledgeEntry,
  AIKnowledgeFormValues,
} from "@/types/aiKnowledge";

const ENDPOINT = "/api/ai-knowledge";

type ApiResult<T> = { ok: true; data: T } | { ok: false; message: string };

async function readJson(response: Response): Promise<any> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

function toFormPayload(values: AIKnowledgeFormValues) {
  return {
    section: values.section,
    title: values.title.trim(),
    content: values.content.trim(),
    sortOrder: values.sortOrder,
    isActive: values.isActive,
  };
}

export const AIKnowledgeService = {
  async fetchAll(): Promise<AIKnowledgeEntry[]> {
    const response = await apiFetch(ENDPOINT, { cache: "no-store" });
    const json = await readJson(response);
    if (!response.ok || json?.status !== "success") {
      throw new Error(json?.message || "Gagal memuat aturan & pengetahuan AI.");
    }
    return (json.data?.entries || []) as AIKnowledgeEntry[];
  },

  async create(values: AIKnowledgeFormValues): Promise<ApiResult<AIKnowledgeEntry>> {
    const response = await apiFetch(ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toFormPayload(values)),
    });
    const json = await readJson(response);
    if (!response.ok) {
      return { ok: false, message: json?.message || "Gagal menyimpan entri baru." };
    }
    return { ok: true, data: json.data as AIKnowledgeEntry };
  },

  async update(
    id: string,
    values: AIKnowledgeFormValues
  ): Promise<ApiResult<AIKnowledgeEntry>> {
    const response = await apiFetch(`${ENDPOINT}/${encodeURIComponent(id)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(toFormPayload(values)),
    });
    const json = await readJson(response);
    if (!response.ok) {
      return { ok: false, message: json?.message || "Gagal memperbarui entri." };
    }
    return { ok: true, data: json.data as AIKnowledgeEntry };
  },

  async toggleStatus(id: string, isActive: boolean): Promise<ApiResult<AIKnowledgeEntry>> {
    const response = await apiFetch(
      `${ENDPOINT}/${encodeURIComponent(id)}/status`,
      {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ isActive }),
      }
    );
    const json = await readJson(response);
    if (!response.ok) {
      return { ok: false, message: json?.message || "Gagal mengubah status entri." };
    }
    return { ok: true, data: json.data as AIKnowledgeEntry };
  },

  async remove(id: string): Promise<ApiResult<true>> {
    const response = await apiFetch(`${ENDPOINT}/${encodeURIComponent(id)}`, {
      method: "DELETE",
    });
    const json = await readJson(response);
    if (!response.ok) {
      return { ok: false, message: json?.message || "Gagal menghapus entri." };
    }
    return { ok: true, data: true };
  },

  async restoreDefaults(): Promise<AIKnowledgeEntry[]> {
    const response = await apiFetch(`${ENDPOINT}/restore-defaults`, {
      method: "POST",
    });
    const json = await readJson(response);
    if (!response.ok || json?.status !== "success") {
      throw new Error(json?.message || "Gagal memulihkan aturan default.");
    }
    return (json.data?.entries || []) as AIKnowledgeEntry[];
  },
};

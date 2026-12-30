export type User = { id: string; username: string; isAdmin?: boolean };
export type AdminUser = { id: string; username: string; createdAt: string; isAdmin: boolean; hasRecoveryKey: boolean };
export type Slot = { day: number; slot: number; available: boolean };
export type Folder = { id: string; name: string; /** fills itself with the groups of quests */ quests: boolean; empty: boolean };
/** `quest`: this group belongs to a quest in Urchin, which decides who is in it. */
export type Group = { id: string; name: string; color: string; owner: User; members: User[]; folderId: string | null; quest: { id: string; link: string | null } | null };
export type AdminGroup = { id: string; name: string; color: string; owner: User; folderId: string | null; quest: boolean; people: number };
export type Layer = { id: string; name: string; color: string; slots: Slot[] };
export type Overrides = { biweekly: Slot[]; specificWeek: Slot[] };
export type GroupSlot = { day: number; slot: number; unavailable: string[]; cannot: string[]; scheduledGroups: { id: string; name: string; color: string; players: string[] }[] };
export type GroupWeek = { slots: GroupSlot[]; members: string[]; finishedMembers: string[] };

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL?.replace(/\/+$/, "") || "";

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(`${API_BASE_URL}${url}`, { credentials: "include", cache: "no-store", ...init, headers: { "Content-Type": "application/json", ...init?.headers } });
  if (!response.ok) {
    const body = await response.json().catch(() => ({}));
    throw new Error(body.error || `Request failed (${response.status})`);
  }
  if (response.status === 204) return undefined as T;
  return response.json();
}
export const send = <T,>(method: "POST" | "PUT" | "PATCH" | "DELETE", url: string, body?: unknown) => api<T>(url, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
export const why = (error: unknown) => error instanceof Error ? error.message : "Something went wrong.";

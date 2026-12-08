export interface CatalogItem {
  id: string;
  name: string;
  price: number;
  meta: string;
}

export interface OrderItem {
  id: string;
  customer: string;
  phone?: string;
  item: string;
  detail: string;
  amount: number;
  status: string;
  pixCode?: string | null;
}

export interface ChatMessage {
  id?: number;
  sender: "bot" | "user";
  text: string;
  time: string;
}

export interface TenantSummary {
  id: string;
  presetKey: string | null;
  name: string;
  city: string;
  segment: string;
  mode: "services" | "catalog";
  color: string;
  subtitle: string;
  image: string;
  plan: string;
  mrr: number;
  waStatus: string;
  active: boolean;
}

export interface TenantDetail extends TenantSummary {
  remindersCount: number;
  hoursSaved: number;
  quickPrompts: string[];
  items: CatalogItem[];
  orders: OrderItem[];
  chat: ChatMessage[];
}

export interface SaasOverview {
  tenants: TenantSummary[];
  kpis: {
    mrr: number;
    activeTenants: number;
    apiCost: number;
    marginPct: number;
    monthlyAttendances: number;
  };
  settings: {
    waProvider: string;
    aiModel: string;
    workerActive: boolean;
  };
}

const ADMIN_TOKEN_KEY = "atendeja_admin_token";

export function getAdminToken(): string | null {
  return localStorage.getItem(ADMIN_TOKEN_KEY);
}

export function setAdminToken(token: string | null) {
  if (token) {
    localStorage.setItem(ADMIN_TOKEN_KEY, token);
  } else {
    localStorage.removeItem(ADMIN_TOKEN_KEY);
  }
}

async function req<T>(url: string, options?: RequestInit, useAdminAuth = false): Promise<T> {
  const headers: Record<string, string> = {
    "Content-Type": "application/json",
    ...(options?.headers as Record<string, string> | undefined),
  };
  if (useAdminAuth) {
    const token = getAdminToken();
    if (token) headers["Authorization"] = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    if (useAdminAuth && res.status === 401) {
      setAdminToken(null);
    }
    const err = await res.json().catch(() => ({ detail: `Erro HTTP ${res.status}` }));
    throw new Error(err.detail || `Erro HTTP ${res.status}`);
  }
  return res.json();
}

export const api = {
  // Public / Demo
  listPublicPresets: () => req<{ tenants: TenantSummary[] }>("/api/v1/tenants"),
  getTenant: (id: string) => req<TenantDetail>(`/api/v1/tenants/${id}`),
  updateTenantDemo: (
    id: string,
    body: Partial<{ name: string; city: string; mode: string; color: string }>
  ) => req<TenantDetail>(`/api/v1/tenants/${id}`, { method: "PATCH", body: JSON.stringify(body) }),
  addItem: (tenantId: string, body: { name: string; price: number; meta?: string }) =>
    req<TenantDetail>(`/api/v1/tenants/${tenantId}/items`, { method: "POST", body: JSON.stringify(body) }),
  deleteItem: (itemId: string) => req<TenantDetail>(`/api/v1/items/${itemId}`, { method: "DELETE" }),
  createOrder: (
    tenantId: string,
    body: { item_id: string; customer: string; phone: string; slot?: string; qty: number }
  ) => req<TenantDetail>(`/api/v1/tenants/${tenantId}/orders`, { method: "POST", body: JSON.stringify(body) }),
  cycleOrderStatus: (orderId: string) =>
    req<TenantDetail>(`/api/v1/orders/${orderId}/status`, { method: "PATCH" }),
  sendChat: (tenantId: string, body: { text: string; pending_booking: Record<string, unknown> | null }) =>
    req<{ tenant: TenantDetail; pendingBooking: Record<string, unknown> | null }>(
      `/api/v1/tenants/${tenantId}/chat`,
      { method: "POST", body: JSON.stringify(body) }
    ),
  resetChat: (tenantId: string) =>
    req<TenantDetail>(`/api/v1/tenants/${tenantId}/chat/reset`, { method: "POST" }),
  simulateReminder: (tenantId: string) =>
    req<TenantDetail>(`/api/v1/tenants/${tenantId}/reminders/simulate`, { method: "POST" }),

  // Admin SaaS (Protected)
  adminLogin: async (password: string) => {
    const data = await req<{ token: string; expiresIn: number }>("/api/v1/admin/login", {
      method: "POST",
      body: JSON.stringify({ password }),
    });
    setAdminToken(data.token);
    return data;
  },
  adminOverview: () => req<SaasOverview>("/api/v1/admin/overview", undefined, true),
  adminCreateTenant: (body: { name: string; city: string; mode: string; plan: string; mrr: number }) =>
    req<TenantDetail>("/api/v1/admin/tenants", { method: "POST", body: JSON.stringify(body) }, true),
  adminUpdateTenant: (id: string, body: Partial<{ wa_status: string; active: boolean }>) =>
    req<TenantSummary>(`/api/v1/admin/tenants/${id}`, { method: "PATCH", body: JSON.stringify(body) }, true),
  adminUpdateSettings: (body: Partial<{ wa_provider: string; ai_model: string; worker_active: boolean }>) =>
    req<{ waProvider: string; aiModel: string; workerActive: boolean; monthlyAttendances: number }>(
      "/api/v1/admin/settings",
      { method: "PATCH", body: JSON.stringify(body) },
      true
    ),
};

import React, { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Check,
  Eye,
  EyeOff,
  Lock,
  LogOut,
  MapPin,
  MessageCircle,
  Mic,
  Send,
  Trash2,
  X,
} from "lucide-react";
import { api, getAdminToken, SaasOverview, setAdminToken, TenantDetail, TenantSummary } from "./api";

type MainPage = "home" | "exemplos" | "admin" | "demo";
type DemoTab = "vitrine" | "whatsapp" | "painel";

function formatBRL(val: number) {
  return "R$ " + Number(val || 0).toLocaleString("pt-BR");
}

function renderFormattedText(text: string) {
  const parts = text.split(/(\*[^*]+\*|`[^`]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith("*") && part.endsWith("*") && part.length > 2) {
      return <strong key={idx}>{part.slice(1, -1)}</strong>;
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={idx} className="bg-zinc-100 px-1.5 py-0.5 rounded text-xs break-all">
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

export default function App() {
  const [mainPage, setMainPage] = useState<MainPage>("home");
  const [demoTab, setDemoTab] = useState<DemoTab>("vitrine");
  const [presets, setPresets] = useState<TenantSummary[]>([]);
  const [adminOverview, setAdminOverview] = useState<SaasOverview | null>(null);
  const [adminAuthed, setAdminAuthed] = useState<boolean>(Boolean(getAdminToken()));
  const [adminPassword, setAdminPassword] = useState("");
  const [showAdminPass, setShowAdminPass] = useState(false);
  const [adminAuthError, setAdminAuthError] = useState<string | null>(null);
  const [adminAuthLoading, setAdminAuthLoading] = useState(false);

  const [tenant, setTenant] = useState<TenantDetail | null>(null);
  const [pendingBooking, setPendingBooking] = useState<Record<string, unknown> | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [customModalOpen, setCustomModalOpen] = useState(false);

  // Vitrine form
  const [selectedItemId, setSelectedItemId] = useState("");
  const [formSlot, setFormSlot] = useState("Hoje, 14:30");
  const [formQty, setFormQty] = useState(1);
  const [formName, setFormName] = useState("");
  const [formPhone, setFormPhone] = useState("");

  // WhatsApp input
  const [waInput, setWaInput] = useState("");
  const waBoxRef = useRef<HTMLDivElement>(null);

  // Painel add item form
  const [newItemName, setNewItemName] = useState("");
  const [newItemPrice, setNewItemPrice] = useState("");

  // Admin new tenant form
  const [adminNewName, setAdminNewName] = useState("");
  const [adminNewCity, setAdminNewCity] = useState("");
  const [adminNewMode, setAdminNewMode] = useState<"services" | "catalog">("services");
  const [adminNewPlan, setAdminNewPlan] = useState("Pro IA|297");

  // Customize modal state
  const [custName, setCustName] = useState("");
  const [custCity, setCustCity] = useState("");
  const [custMode, setCustMode] = useState<"services" | "catalog">("services");
  const [custColor, setCustColor] = useState("#0f766e");

  const toastTimerRef = useRef<number | null>(null);
  function showToast(msg: string) {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 3200);
  }

  async function refreshPresets() {
    const data = await api.listPublicPresets();
    setPresets(data.tenants);
    return data.tenants;
  }

  async function refreshAdminOverview() {
    try {
      const data = await api.adminOverview();
      setAdminOverview(data);
      setAdminAuthed(true);
      return data;
    } catch {
      setAdminOverview(null);
      setAdminAuthed(false);
      return null;
    }
  }

  async function loadTenant(id: string) {
    const detail = await api.getTenant(id);
    setTenant(detail);
    if (detail.items.length > 0) {
      setSelectedItemId(detail.items[0].id);
    }
    return detail;
  }

  useEffect(() => {
    (async () => {
      try {
        const list = await refreshPresets();
        const defaultId = list[0]?.id || "clinica";
        await loadTenant(defaultId);
        if (getAdminToken()) {
          await refreshAdminOverview();
        }
      } catch (e: unknown) {
        showToast(e instanceof Error ? e.message : "Erro ao conectar ao servidor");
      }
    })();
  }, []);

  useEffect(() => {
    if (demoTab === "whatsapp" && waBoxRef.current) {
      waBoxRef.current.scrollTop = waBoxRef.current.scrollHeight;
    }
  }, [tenant?.chat, demoTab]);

  async function navigateMain(page: MainPage) {
    setMainPage(page);
    if (page === "admin" && getAdminToken()) {
      await refreshAdminOverview();
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  async function handleAdminLogin(e: React.FormEvent) {
    e.preventDefault();
    setAdminAuthError(null);
    setAdminAuthLoading(true);
    try {
      await api.adminLogin(adminPassword);
      setAdminPassword("");
      await refreshAdminOverview();
      showToast("Acesso Admin SaaS liberado.");
    } catch (err: unknown) {
      setAdminAuthError(err instanceof Error ? err.message : "Senha incorreta.");
    } finally {
      setAdminAuthLoading(false);
    }
  }

  function handleAdminLogout() {
    setAdminToken(null);
    setAdminAuthed(false);
    setAdminOverview(null);
    showToast("Sessão Admin SaaS encerrada.");
  }

  async function openDemo(tenantId: string, tab: DemoTab = "vitrine") {
    try {
      const detail = await loadTenant(tenantId);
      setPendingBooking(null);
      setDemoTab(tab);
      setMainPage("demo");
      window.scrollTo({ top: 0, behavior: "smooth" });
      showToast(`Demo aberta: ${detail.name}`);
    } catch (e: unknown) {
      showToast(e instanceof Error ? e.message : "Erro ao abrir demo");
    }
  }

  async function handleQuickOrder(e: React.FormEvent) {
    e.preventDefault();
    if (!tenant) return;
    try {
      const updated = await api.createOrder(tenant.id, {
        item_id: selectedItemId || tenant.items[0]?.id,
        customer: formName,
        phone: formPhone,
        slot: formSlot,
        qty: formQty,
      });
      setTenant(updated);
      setFormName("");
      setFormPhone("");
      setFormQty(1);
      setDemoTab("whatsapp");
      showToast("Registrado no Painel e enviado no WhatsApp.");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Erro ao registrar");
    }
  }

  async function handleSendWhatsApp(text: string) {
    if (!tenant || !text.trim()) return;
    try {
      const res = await api.sendChat(tenant.id, {
        text: text.trim(),
        pending_booking: pendingBooking,
      });
      setTenant(res.tenant);
      setPendingBooking(res.pendingBooking);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Erro no chat");
    }
  }

  async function handleSimulateReminder() {
    if (!tenant) return;
    try {
      const updated = await api.simulateReminder(tenant.id);
      setTenant(updated);
      showToast("Disparo simulado.");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Erro ao simular");
    }
  }

  async function handleResetChat() {
    if (!tenant) return;
    try {
      const updated = await api.resetChat(tenant.id);
      setTenant(updated);
      setPendingBooking(null);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Erro ao limpar conversa");
    }
  }

  async function handleCycleOrderStatus(orderId: string) {
    try {
      const updated = await api.cycleOrderStatus(orderId);
      setTenant(updated);
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Erro ao atualizar status");
    }
  }

  async function handleAddItem(e: React.FormEvent) {
    e.preventDefault();
    if (!tenant || !newItemName.trim() || !newItemPrice) return;
    try {
      const updated = await api.addItem(tenant.id, {
        name: newItemName.trim(),
        price: parseFloat(newItemPrice),
      });
      setTenant(updated);
      setNewItemName("");
      setNewItemPrice("");
      showToast("Item adicionado.");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Erro ao adicionar item");
    }
  }

  async function handleDeleteItem(itemId: string) {
    try {
      const updated = await api.deleteItem(itemId);
      setTenant(updated);
      showToast("Item removido.");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Mantenha pelo menos 1 item.");
    }
  }

  async function handleCreateTenant(e: React.FormEvent) {
    e.preventDefault();
    const [plan, mrrStr] = adminNewPlan.split("|");
    try {
      await api.adminCreateTenant({
        name: adminNewName.trim(),
        city: adminNewCity.trim(),
        mode: adminNewMode,
        plan,
        mrr: parseInt(mrrStr, 10),
      });
      await refreshAdminOverview();
      showToast(`Empresa "${adminNewName.trim()}" cadastrada.`);
      setAdminNewName("");
      setAdminNewCity("");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Erro ao cadastrar empresa");
    }
  }

  async function handleToggleTenantWa(id: string, current: string) {
    const next = current === "Conectado" ? "Pendente QR" : "Conectado";
    await api.adminUpdateTenant(id, { wa_status: next });
    await refreshAdminOverview();
  }

  async function handleToggleTenantActive(id: string, current: boolean) {
    await api.adminUpdateTenant(id, { active: !current });
    await refreshAdminOverview();
  }

  async function handleUpdateSettings(
    patch: Partial<{ wa_provider: string; ai_model: string; worker_active: boolean }>,
    msg?: string
  ) {
    await api.adminUpdateSettings(patch);
    await refreshAdminOverview();
    if (msg) showToast(msg);
  }

  function openCustomizeModal() {
    if (!tenant) return;
    setCustName(tenant.name);
    setCustCity(tenant.city);
    setCustMode(tenant.mode);
    setCustColor(tenant.color);
    setCustomModalOpen(true);
  }

  async function handleCustomizeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!tenant) return;
    try {
      const updated = await api.updateTenantDemo(tenant.id, {
        name: custName.trim(),
        city: custCity.trim(),
        mode: custMode,
        color: custColor,
      });
      setTenant(updated);
      await refreshPresets();
      setCustomModalOpen(false);
      setMainPage("demo");
      setDemoTab("vitrine");
      showToast("Demo personalizada.");
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : "Erro ao personalizar");
    }
  }

  const isServices = tenant?.mode === "services";
  const totalRev = (tenant?.orders || []).reduce((acc, o) => acc + Number(o.amount || 0), 0);
  const initials = (tenant?.name || "AJ")
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join("");

  return (
    <div className="min-h-screen flex flex-col">
      {/* HEADER PRINCIPAL DO SITE ATENDEJÁ */}
      {mainPage !== "demo" && (
        <header className="bg-white/95 backdrop-blur border-b border-zinc-200 sticky top-0 z-30">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
            <button
              type="button"
              onClick={() => navigateMain("home")}
              className="flex items-center gap-2.5 text-left shrink-0"
            >
              <svg
                width="36"
                height="36"
                viewBox="0 0 36 36"
                fill="none"
                xmlns="http://www.w3.org/2000/svg"
                aria-hidden="true"
              >
                <rect width="36" height="36" rx="10" fill="#15803D" />
                <path
                  d="M18 8.5C12.477 8.5 8 12.567 8 17.583C8 19.644 8.755 21.545 10.028 23.074L9.1 27.2L13.435 25.833C14.84 26.37 16.383 26.667 18 26.667C23.523 26.667 28 22.6 28 17.583C28 12.567 23.523 8.5 18 8.5Z"
                  fill="white"
                />
                <path
                  d="M19.2 13.2L14.8 18.2H18L16.8 22.2L21.2 17.2H18L19.2 13.2Z"
                  fill="#15803D"
                />
              </svg>
              <div className="leading-none">
                <span className="text-lg font-extrabold tracking-tight text-zinc-900">
                  Atende<span className="text-emerald-700">Já</span>
                </span>
                <span className="block text-[10px] font-medium text-zinc-500 mt-0.5">
                  WhatsApp &amp; Vendas Automáticas
                </span>
              </div>
            </button>

            <nav className="flex items-center gap-1 sm:gap-2">
              {(
                [
                  ["home", "Início"],
                  ["exemplos", "Exemplos"],
                  ["admin", "Admin SaaS"],
                ] as const
              ).map(([key, label]) => {
                const active = mainPage === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => navigateMain(key)}
                    className={`px-3 py-2 rounded-lg text-xs sm:text-sm font-semibold transition inline-flex items-center gap-1.5 ${
                      active ? "bg-zinc-100 text-zinc-900" : "text-zinc-500 hover:text-zinc-900"
                    }`}
                  >
                    {key === "admin" && !adminAuthed && <Lock className="w-3 h-3" />}
                    {label}
                  </button>
                );
              })}
            </nav>

            <div className="hidden sm:flex items-center gap-2">
              <button
                type="button"
                onClick={() => openDemo(tenant?.id || "clinica", "vitrine")}
                className="px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition"
              >
                Abrir Demo ao Vivo
              </button>
            </div>
          </div>
        </header>
      )}

      {/* SUB-HEADER EXCLUSIVO DO MODO DEMO */}
      {mainPage === "demo" && tenant && (
        <div className="bg-zinc-900 text-white border-b border-zinc-800 sticky top-0 z-40">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => navigateMain("home")}
                className="px-2.5 py-1.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 transition"
              >
                <ArrowLeft className="w-3.5 h-3.5" />
                Voltar ao site
              </button>
              <div className="h-4 w-px bg-zinc-700 hidden sm:block" />
              <div className="text-xs">
                <span className="text-zinc-400">Empresa:</span>
                <strong className="text-white ml-1">
                  {tenant.name} ({tenant.city})
                </strong>
              </div>
            </div>

            <div className="flex items-center gap-1 overflow-x-auto">
              <button
                type="button"
                onClick={() => setDemoTab("vitrine")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                  demoTab === "vitrine" ? "bg-white text-zinc-900" : "text-zinc-300"
                }`}
              >
                1. Vitrine
              </button>
              <button
                type="button"
                onClick={() => setDemoTab("whatsapp")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap ${
                  demoTab === "whatsapp" ? "bg-white text-zinc-900" : "text-zinc-300"
                }`}
              >
                2. WhatsApp IA
              </button>
              <button
                type="button"
                onClick={() => setDemoTab("painel")}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition whitespace-nowrap inline-flex items-center gap-1.5 ${
                  demoTab === "painel" ? "bg-white text-zinc-900" : "text-zinc-300"
                }`}
              >
                3. Painel{" "}
                <span className="px-1.5 py-0.5 text-[10px] rounded bg-emerald-500/20 text-emerald-300">
                  {tenant.orders.length}
                </span>
              </button>
              <button
                type="button"
                onClick={openCustomizeModal}
                className="ml-2 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold transition whitespace-nowrap"
              >
                Personalizar
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="flex-1">
        {/* PÁGINA 1: INÍCIO */}
        {mainPage === "home" && (
          <section className="pb-20">
            <div className="border-b border-zinc-200 bg-white">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 py-12 sm:py-16 grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
                <div className="lg:col-span-6 space-y-5">
                  <span className="inline-block text-xs font-semibold uppercase tracking-widest text-emerald-700">
                    Para comércios e clínicas em todo o Brasil
                  </span>
                  <h1 className="text-3xl sm:text-5xl font-extrabold tracking-tight text-zinc-900 leading-[1.12]">
                    Seu WhatsApp atendendo, agendando e vendendo no automático.
                  </h1>
                  <p className="text-base sm:text-lg text-zinc-600 leading-relaxed">
                    O AtendeJá responde clientes por texto e áudio, consulta sua agenda ou estoque
                    real, fecha o pedido com Pix e envia lembretes automáticos para zerar faltas.
                  </p>
                  <div className="flex flex-wrap items-center gap-3 pt-1">
                    <button
                      type="button"
                      onClick={() => navigateMain("exemplos")}
                      className="px-5 py-3 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm transition inline-flex items-center gap-2"
                    >
                      Ver exemplos prontos
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDemo("clinica", "whatsapp")}
                      className="px-5 py-3 rounded-xl bg-white hover:bg-zinc-50 text-zinc-900 font-semibold text-sm border border-zinc-300 transition"
                    >
                      Testar simulador ao vivo
                    </button>
                  </div>
                  <div className="pt-3 flex flex-wrap gap-x-6 gap-y-2 text-xs text-zinc-500">
                    <span className="inline-flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-700" /> Texto e áudio no WhatsApp
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-700" /> Pix e agenda integrados
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <Check className="w-3.5 h-3.5 text-emerald-700" /> Sem taxa por pedido
                    </span>
                  </div>
                </div>

                <div className="lg:col-span-6">
                  <div className="rounded-2xl overflow-hidden border border-zinc-200 shadow-sm bg-zinc-100">
                    <img
                      src="/images/hero.jpg"
                      alt="Empreendedor brasileiro atendendo clientes pelo celular no balcão da loja"
                      className="w-full h-auto object-cover"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Como Funciona */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 py-16 space-y-10">
              <div className="max-w-2xl">
                <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900">
                  Como funciona na prática
                </h2>
                <p className="text-sm sm:text-base text-zinc-600 mt-2">
                  Sem menus robóticos de "digite 1 ou 2". O sistema consulta sua base real e conduz
                  o cliente até a compra ou agendamento.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
                {[
                  [
                    "01",
                    "Vitrine com seu link",
                    "Página rápida com seus serviços ou produtos, preços atualizados e agendamento direto.",
                  ],
                  [
                    "02",
                    "IA que não inventa preço",
                    "Consulta sua tabela e horários no banco de dados antes de responder qualquer cliente.",
                  ],
                  [
                    "03",
                    "Lembretes e retorno",
                    "Confirma horários 24h antes e chama de volta quem pediu orçamento e não fechou.",
                  ],
                  [
                    "04",
                    "Controle em um painel",
                    "Acompanhe agendamentos, pedidos e quanto faturamento entrou pelo WhatsApp no mês.",
                  ],
                ].map(([num, title, desc]) => (
                  <div key={num} className="bg-white rounded-xl border border-zinc-200 p-5 space-y-2">
                    <span className="text-xs font-bold text-emerald-700">{num}</span>
                    <h3 className="font-bold text-zinc-900">{title}</h3>
                    <p className="text-xs text-zinc-600 leading-relaxed">{desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Exemplos por Segmento */}
            <div className="max-w-7xl mx-auto px-4 sm:px-6 pb-16 space-y-6">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div>
                  <h2 className="text-2xl font-extrabold tracking-tight text-zinc-900">
                    Exemplos funcionando por segmento
                  </h2>
                  <p className="text-sm text-zinc-600 mt-1">
                    Escolha um modelo para testar o site, a conversa no WhatsApp e o painel de
                    controle.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigateMain("exemplos")}
                  className="text-sm font-semibold text-emerald-700 hover:text-emerald-800 inline-flex items-center gap-1"
                >
                  Ver todos os segmentos <ArrowRight className="w-4 h-4" />
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {presets.map((p) => (
                  <div
                    key={p.id}
                    className="bg-white rounded-xl border border-zinc-200 overflow-hidden hover:border-zinc-400 transition flex flex-col justify-between"
                  >
                    <div>
                      <img src={p.image} alt={p.name} className="w-full h-44 object-cover" />
                      <div className="p-4 space-y-1">
                        <span className="text-[11px] font-semibold text-emerald-700">
                          {p.segment}
                        </span>
                        <h3 className="text-sm font-bold text-zinc-900">{p.name}</h3>
                        <p className="text-xs text-zinc-500">{p.city}</p>
                      </div>
                    </div>
                    <div className="px-4 pb-4">
                      <button
                        type="button"
                        onClick={() => openDemo(p.id, "vitrine")}
                        className="w-full py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold transition"
                      >
                        Abrir demonstração
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Planos */}
            <div className="border-t border-zinc-200 bg-white py-16">
              <div className="max-w-7xl mx-auto px-4 sm:px-6 space-y-8">
                <div className="max-w-xl">
                  <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-zinc-900">
                    Planos simples, sem taxa por pedido
                  </h2>
                  <p className="text-sm text-zinc-600 mt-1">
                    Comece no essencial ou ative o atendimento com IA 24 horas.
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                  <div className="bg-[#fafaf9] rounded-xl border border-zinc-200 p-6 flex flex-col justify-between space-y-6">
                    <div className="space-y-3">
                      <h3 className="text-base font-bold text-zinc-900">Essencial</h3>
                      <p className="text-xs text-zinc-500">
                        Organização de agenda/pedidos e lembretes automáticos.
                      </p>
                      <p className="text-3xl font-extrabold text-zinc-900">
                        R$ 147<span className="text-sm font-normal text-zinc-500">/mês</span>
                      </p>
                      <ul className="space-y-2 text-xs text-zinc-600 pt-2">
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-700" /> Vitrine online
                          personalizada
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-700" /> Agendamento ou pedido
                          online
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-700" /> Lembretes automáticos no
                          WhatsApp
                        </li>
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigateMain("admin");
                        showToast("Plano Essencial selecionado.");
                      }}
                      className="w-full py-2.5 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-semibold transition"
                    >
                      Simular no Admin
                    </button>
                  </div>

                  <div className="bg-white rounded-xl border-2 border-emerald-700 p-6 flex flex-col justify-between space-y-6 shadow-sm">
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <h3 className="text-base font-bold text-zinc-900">Pro IA</h3>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded bg-emerald-700 text-white">
                          Mais escolhido
                        </span>
                      </div>
                      <p className="text-xs text-zinc-500">
                        Atendimento completo com IA 24h e vendas diretas no WhatsApp.
                      </p>
                      <p className="text-3xl font-extrabold text-zinc-900">
                        R$ 297<span className="text-sm font-normal text-zinc-500">/mês</span>
                      </p>
                      <ul className="space-y-2 text-xs text-zinc-700 pt-2">
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-700" /> Tudo do plano Essencial
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-700" /> Assistente IA 24/7 (Texto
                          + Áudio)
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-700" /> Fechamento com Pix no
                          WhatsApp
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-700" /> Recuperação de orçamentos
                        </li>
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigateMain("admin");
                        showToast("Plano Pro IA selecionado.");
                      }}
                      className="w-full py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold transition"
                    >
                      Testar Plano Pro IA
                    </button>
                  </div>

                  <div className="bg-[#fafaf9] rounded-xl border border-zinc-200 p-6 flex flex-col justify-between space-y-6">
                    <div className="space-y-3">
                      <h3 className="text-base font-bold text-zinc-900">Escala</h3>
                      <p className="text-xs text-zinc-500">
                        Múltiplas unidades, equipe maior e campanhas segmentadas.
                      </p>
                      <p className="text-3xl font-extrabold text-zinc-900">
                        R$ 597<span className="text-sm font-normal text-zinc-500">/mês</span>
                      </p>
                      <ul className="space-y-2 text-xs text-zinc-600 pt-2">
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-700" /> Tudo do plano Pro IA
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-700" /> Múltiplos atendentes e
                          filiais
                        </li>
                        <li className="flex items-center gap-2">
                          <Check className="w-4 h-4 text-emerald-700" /> Campanhas de reativação e
                          API
                        </li>
                      </ul>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigateMain("admin");
                        showToast("Plano Escala selecionado.");
                      }}
                      className="w-full py-2.5 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-semibold transition"
                    >
                      Simular no Admin
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* PÁGINA 2: EXEMPLOS */}
        {mainPage === "exemplos" && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="text-2xl font-extrabold text-zinc-900">
                  Exemplos por Segmento (Brasil)
                </h1>
                <p className="text-sm text-zinc-600 mt-1">
                  Clique em qualquer empresa modelo para abrir a área de demonstração completa.
                </p>
              </div>
              <button
                type="button"
                onClick={openCustomizeModal}
                className="px-4 py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold transition"
              >
                + Personalizar para outra empresa
              </button>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {presets.map((p) => (
                <div
                  key={p.id}
                  className="bg-white rounded-xl border border-zinc-200 overflow-hidden flex flex-col justify-between"
                >
                  <div>
                    <img src={p.image} alt={p.name} className="w-full h-52 object-cover" />
                    <div className="p-5 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold px-2.5 py-0.5 rounded bg-zinc-100 text-zinc-800">
                          {p.segment}
                        </span>
                        <span className="text-xs text-zinc-500">{p.city}</span>
                      </div>
                      <h2 className="text-lg font-bold text-zinc-900">{p.name}</h2>
                      <p className="text-xs text-zinc-600 leading-relaxed">{p.subtitle}</p>
                    </div>
                  </div>
                  <div className="px-5 pb-5 flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => openDemo(p.id, "vitrine")}
                      className="flex-1 py-2 px-3 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold transition"
                    >
                      Abrir Vitrine
                    </button>
                    <button
                      type="button"
                      onClick={() => openDemo(p.id, "whatsapp")}
                      className="flex-1 py-2 px-3 rounded-lg border border-zinc-300 hover:bg-zinc-50 text-zinc-900 text-xs font-semibold transition"
                    >
                      Testar WhatsApp
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* PÁGINA 3: ADMIN SAAS (PROTEGIDA POR SENHA) */}
        {mainPage === "admin" && !adminAuthed && (
          <section className="max-w-md mx-auto px-4 py-16">
            <div className="bg-white rounded-2xl border border-zinc-200 p-6 sm:p-8 shadow-sm space-y-5">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <Lock className="w-5 h-5" />
                </div>
                <div>
                  <h1 className="text-lg font-extrabold text-zinc-900">Acesso Admin SaaS</h1>
                  <p className="text-xs text-zinc-500">
                    Digite a senha de administrador para gerenciar empresas e infraestrutura.
                  </p>
                </div>
              </div>

              <form onSubmit={handleAdminLogin} className="space-y-4">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">
                    Senha do administrador
                  </label>
                  <div className="relative">
                    <input
                      type={showAdminPass ? "text" : "password"}
                      required
                      autoFocus
                      value={adminPassword}
                      onChange={(e) => setAdminPassword(e.target.value)}
                      placeholder="Digite a senha"
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2.5 pr-10 text-sm focus:outline-none focus:border-emerald-700"
                    />
                    <button
                      type="button"
                      onClick={() => setShowAdminPass((v) => !v)}
                      aria-label="Mostrar ou ocultar senha"
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-zinc-700"
                    >
                      {showAdminPass ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                {adminAuthError && (
                  <p className="text-xs font-medium text-rose-600 bg-rose-50 border border-rose-200 rounded-lg px-3 py-2">
                    {adminAuthError}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={adminAuthLoading}
                  className="w-full py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 text-white text-sm font-semibold transition"
                >
                  {adminAuthLoading ? "Verificando..." : "Entrar no Admin SaaS"}
                </button>
              </form>
            </div>
          </section>
        )}

        {mainPage === "admin" && adminAuthed && adminOverview && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8 space-y-6">
            <div className="flex items-center justify-between">
              <div>
                <h1 className="text-xl font-extrabold text-zinc-900">Painel Admin SaaS</h1>
                <p className="text-xs text-zinc-500">
                  Gestão de assinantes, faturamento e provedores de IA/WhatsApp.
                </p>
              </div>
              <button
                type="button"
                onClick={handleAdminLogout}
                className="px-3 py-1.5 rounded-lg border border-zinc-300 bg-white hover:bg-zinc-50 text-xs font-semibold text-zinc-700 inline-flex items-center gap-1.5 transition"
              >
                <LogOut className="w-3.5 h-3.5" />
                Sair do Admin
              </button>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="bg-white rounded-xl border border-zinc-200 p-4">
                <p className="text-xs text-zinc-500 font-medium">MRR (Receita Mensal)</p>
                <p className="text-2xl font-extrabold text-zinc-900 mt-1">
                  {formatBRL(adminOverview.kpis.mrr)}
                </p>
              </div>
              <div className="bg-white rounded-xl border border-zinc-200 p-4">
                <p className="text-xs text-zinc-500 font-medium">Empresas ativas</p>
                <p className="text-2xl font-extrabold text-zinc-900 mt-1">
                  {adminOverview.kpis.activeTenants}
                </p>
              </div>
              <div className="bg-white rounded-xl border border-zinc-200 p-4">
                <p className="text-xs text-zinc-500 font-medium">Custo de APIs</p>
                <p className="text-2xl font-extrabold text-zinc-900 mt-1">
                  {formatBRL(adminOverview.kpis.apiCost)}
                </p>
                <p className="text-[11px] text-emerald-700 font-medium mt-1">
                  Margem: {adminOverview.kpis.marginPct}%
                </p>
              </div>
              <div className="bg-white rounded-xl border border-zinc-200 p-4">
                <p className="text-xs text-zinc-500 font-medium">Atendimentos no mês</p>
                <p className="text-2xl font-extrabold text-zinc-900 mt-1">
                  {adminOverview.kpis.monthlyAttendances.toLocaleString("pt-BR")}
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
              <div className="lg:col-span-8 bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
                <h2 className="text-base font-bold text-zinc-900">Empresas cadastradas</h2>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-200 text-[11px] uppercase text-zinc-500">
                        <th className="py-2 pr-3">Empresa</th>
                        <th className="py-2 pr-3">Plano</th>
                        <th className="py-2 pr-3">WhatsApp</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Ações</th>
                      </tr>
                    </thead>
                    <tbody className="text-sm divide-y divide-zinc-100">
                      {adminOverview.tenants.map((item) => {
                        const waCls =
                          item.waStatus === "Conectado"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800";
                        const stCls = item.active
                          ? "bg-sky-100 text-sky-800"
                          : "bg-zinc-200 text-zinc-600";
                        return (
                          <tr key={item.id}>
                            <td className="py-2.5 pr-3">
                              <div className="font-semibold text-zinc-900 text-xs sm:text-sm">
                                {item.name}
                              </div>
                              <div className="text-[11px] text-zinc-500">
                                {item.city} &bull;{" "}
                                {item.mode === "services" ? "Serviços" : "Catálogo"}
                              </div>
                            </td>
                            <td className="py-2.5 pr-3 text-xs font-medium text-zinc-700 whitespace-nowrap">
                              {item.plan} ({formatBRL(item.mrr)})
                            </td>
                            <td className="py-2.5 pr-3">
                              <button
                                type="button"
                                onClick={() => handleToggleTenantWa(item.id, item.waStatus)}
                                className={`px-2 py-1 rounded-full text-[11px] font-semibold ${waCls} whitespace-nowrap`}
                              >
                                {item.waStatus}
                              </button>
                            </td>
                            <td className="py-2.5 pr-3">
                              <button
                                type="button"
                                onClick={() => handleToggleTenantActive(item.id, item.active)}
                                className={`px-2 py-1 rounded-full text-[11px] font-semibold ${stCls} whitespace-nowrap`}
                              >
                                {item.active ? "Ativo" : "Pausado"}
                              </button>
                            </td>
                            <td className="py-2.5 text-right">
                              <button
                                type="button"
                                onClick={() => openDemo(item.id, "vitrine")}
                                className="px-2.5 py-1 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-[11px] font-semibold transition whitespace-nowrap"
                              >
                                Abrir Demo
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="lg:col-span-4 space-y-4">
                <div className="bg-white rounded-xl border border-zinc-200 p-5 space-y-3">
                  <h2 className="text-base font-bold text-zinc-900">Nova empresa</h2>
                  <form onSubmit={handleCreateTenant} className="space-y-2.5">
                    <input
                      type="text"
                      required
                      value={adminNewName}
                      onChange={(e) => setAdminNewName(e.target.value)}
                      placeholder="Nome da empresa"
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs"
                    />
                    <input
                      type="text"
                      required
                      value={adminNewCity}
                      onChange={(e) => setAdminNewCity(e.target.value)}
                      placeholder="Cidade, UF"
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-xs"
                    />
                    <div className="grid grid-cols-2 gap-2">
                      <select
                        value={adminNewMode}
                        onChange={(e) =>
                          setAdminNewMode(e.target.value as "services" | "catalog")
                        }
                        className="rounded-lg border border-zinc-300 px-2.5 py-2 text-xs bg-white"
                      >
                        <option value="services">Serviços / Agenda</option>
                        <option value="catalog">Catálogo / Pedidos</option>
                      </select>
                      <select
                        value={adminNewPlan}
                        onChange={(e) => setAdminNewPlan(e.target.value)}
                        className="rounded-lg border border-zinc-300 px-2.5 py-2 text-xs bg-white"
                      >
                        <option value="Essencial|147">Essencial (R$ 147)</option>
                        <option value="Pro IA|297">Pro IA (R$ 297)</option>
                        <option value="Escala|597">Escala (R$ 597)</option>
                      </select>
                    </div>
                    <button
                      type="submit"
                      className="w-full py-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold transition"
                    >
                      Cadastrar empresa
                    </button>
                  </form>
                </div>

                <div className="bg-white rounded-xl border border-zinc-200 p-5 space-y-3 text-xs">
                  <h2 className="text-base font-bold text-zinc-900">Infraestrutura</h2>
                  <div>
                    <label className="block font-medium text-zinc-700 mb-1">
                      Provedor WhatsApp
                    </label>
                    <select
                      value={adminOverview.settings.waProvider}
                      onChange={(e) =>
                        handleUpdateSettings(
                          { wa_provider: e.target.value },
                          `Provedor: ${e.target.options[e.target.selectedIndex].text}`
                        )
                      }
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 bg-white"
                    >
                      <option value="meta">WhatsApp Cloud API (Meta)</option>
                      <option value="evolution">Evolution API</option>
                    </select>
                  </div>
                  <div>
                    <label className="block font-medium text-zinc-700 mb-1">
                      Modelo de linguagem
                    </label>
                    <select
                      value={adminOverview.settings.aiModel}
                      onChange={(e) =>
                        handleUpdateSettings(
                          { ai_model: e.target.value },
                          `Modelo: ${e.target.options[e.target.selectedIndex].text}`
                        )
                      }
                      className="w-full rounded-lg border border-zinc-300 px-3 py-2 bg-white"
                    >
                      <option value="gemini-2.5-flash">Gemini 2.5 Flash</option>
                      <option value="gemini-2.5-pro">Gemini 2.5 Pro</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between pt-1">
                    <span className="font-medium text-zinc-700">Disparo de lembretes</span>
                    <button
                      type="button"
                      onClick={() =>
                        handleUpdateSettings({
                          worker_active: !adminOverview.settings.workerActive,
                        })
                      }
                      className={`px-3 py-1 rounded-full font-semibold transition ${
                        adminOverview.settings.workerActive
                          ? "bg-emerald-100 text-emerald-800"
                          : "bg-zinc-200 text-zinc-600"
                      }`}
                    >
                      {adminOverview.settings.workerActive ? "Ativo" : "Pausado"}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </section>
        )}

        {/* ÁREA DE DEMONSTRAÇÃO DO CLIENTE */}
        {mainPage === "demo" && tenant && (
          <section className="max-w-7xl mx-auto px-4 sm:px-6 py-8">
            {/* DEMO TAB 1: VITRINE */}
            {demoTab === "vitrine" && (
              <div className="space-y-6">
                <div className="rounded-2xl overflow-hidden text-white relative min-h-[240px] flex items-end p-6 sm:p-10">
                  <img
                    src={tenant.image || "/images/clinica.jpg"}
                    alt="Ambiente da empresa"
                    className="absolute inset-0 w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/90 via-zinc-950/60 to-zinc-950/25" />
                  <div className="max-w-2xl relative z-10 space-y-3">
                    <span className="inline-flex items-center gap-1.5 text-xs font-medium text-white/90">
                      <MapPin className="w-3.5 h-3.5" />
                      <span>{tenant.city}</span>
                    </span>
                    <h1 className="text-2xl sm:text-4xl font-extrabold tracking-tight">
                      {tenant.name}
                    </h1>
                    <p className="text-sm sm:text-base text-white/90 leading-relaxed">
                      {tenant.subtitle}
                    </p>
                    <div className="flex flex-wrap gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => setDemoTab("whatsapp")}
                        className="px-5 py-2.5 rounded-xl bg-white text-zinc-900 font-semibold text-sm hover:bg-zinc-100 transition inline-flex items-center gap-2"
                      >
                        <MessageCircle className="w-4 h-4" />
                        Atendimento no WhatsApp
                      </button>
                      <a
                        href="#catalogo-grid"
                        className="px-5 py-2.5 rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-sm transition"
                      >
                        Ver catálogo e valores
                      </a>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                  <div className="lg:col-span-2 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-lg font-bold text-zinc-900">
                        {isServices ? "Serviços e Procedimentos" : "Catálogo de Produtos"}
                      </h2>
                      <span className="text-xs text-zinc-500">Sincronizado com o Painel</span>
                    </div>
                    <div id="catalogo-grid" className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      {tenant.items.map((item) => (
                        <div
                          key={item.id}
                          className="bg-white rounded-xl border border-zinc-200 p-4 flex flex-col justify-between gap-3"
                        >
                          <div>
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-sm font-bold text-zinc-900">{item.name}</h3>
                              <span className="text-xs px-2 py-0.5 rounded bg-zinc-100 text-zinc-600 shrink-0">
                                {item.meta || "Disponível"}
                              </span>
                            </div>
                            <p
                              className="text-lg font-extrabold mt-2"
                              style={{ color: tenant.color }}
                            >
                              {formatBRL(item.price)}
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedItemId(item.id);
                              showToast("Item selecionado ao lado.");
                            }}
                            className="w-full py-2 rounded-lg border border-zinc-200 hover:bg-zinc-50 text-xs font-semibold text-zinc-700 transition"
                          >
                            {isServices ? "Selecionar horário" : "Pedir agora"}
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="bg-white rounded-xl border border-zinc-200 p-5 h-fit sticky top-20">
                    <h3 className="text-base font-bold text-zinc-900 mb-1">
                      {isServices ? "Agendamento Online" : "Pedido Rápido"}
                    </h3>
                    <p className="text-xs text-zinc-500 mb-4">
                      Preencha para testar o registro no painel e o envio no WhatsApp.
                    </p>
                    <form onSubmit={handleQuickOrder} className="space-y-3">
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 mb-1">
                          Item selecionado
                        </label>
                        <select
                          value={selectedItemId}
                          onChange={(e) => setSelectedItemId(e.target.value)}
                          className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm bg-white"
                        >
                          {tenant.items.map((item) => (
                            <option key={item.id} value={item.id}>
                              {item.name} ({formatBRL(item.price)})
                            </option>
                          ))}
                        </select>
                      </div>
                      {isServices ? (
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 mb-1">
                            Horário disponível
                          </label>
                          <select
                            value={formSlot}
                            onChange={(e) => setFormSlot(e.target.value)}
                            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm bg-white"
                          >
                            <option value="Hoje, 14:30">Hoje, 14:30</option>
                            <option value="Hoje, 16:00">Hoje, 16:00</option>
                            <option value="Amanhã, 09:00">Amanhã, 09:00</option>
                            <option value="Amanhã, 10:30">Amanhã, 10:30</option>
                          </select>
                        </div>
                      ) : (
                        <div>
                          <label className="block text-xs font-medium text-zinc-700 mb-1">
                            Quantidade
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={formQty}
                            onChange={(e) => setFormQty(Math.max(1, Number(e.target.value)))}
                            className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                          />
                        </div>
                      )}
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 mb-1">
                          Seu nome
                        </label>
                        <input
                          type="text"
                          required
                          value={formName}
                          onChange={(e) => setFormName(e.target.value)}
                          placeholder="Ex.: Maria Clara"
                          className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-zinc-700 mb-1">
                          WhatsApp
                        </label>
                        <input
                          type="tel"
                          required
                          value={formPhone}
                          onChange={(e) => setFormPhone(e.target.value)}
                          placeholder="(11) 99999-0000"
                          className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <button
                        type="submit"
                        style={{ backgroundColor: tenant.color }}
                        className="w-full py-2.5 rounded-lg text-white font-semibold text-sm transition"
                      >
                        Confirmar
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            )}

            {/* DEMO TAB 2: WHATSAPP IA */}
            {demoTab === "whatsapp" && (
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                <div className="lg:col-span-4 space-y-4">
                  <div className="bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
                    <div>
                      <h2 className="text-base font-bold text-zinc-900">
                        Simulador de Atendimento
                      </h2>
                      <p className="text-xs text-zinc-600 leading-relaxed mt-1">
                        Teste como o assistente consulta preços reais, agenda horários ou fecha
                        pedidos com Pix automático.
                      </p>
                    </div>
                    <div className="space-y-2">
                      <p className="text-xs font-semibold text-zinc-700">Mensagens rápidas:</p>
                      <div className="flex flex-col gap-2">
                        {tenant.quickPrompts.map((text, idx) => (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => handleSendWhatsApp(text)}
                            className="text-left px-3 py-2 rounded-lg bg-zinc-50 hover:bg-zinc-100 border border-zinc-200 text-xs text-zinc-700 transition"
                          >
                            &ldquo;{text}&rdquo;
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="pt-3 border-t border-zinc-200 space-y-2">
                      <p className="text-xs font-semibold text-zinc-700">Testar automações:</p>
                      <button
                        type="button"
                        onClick={() => {
                          const first = tenant.items[0];
                          if (first) {
                            handleSendWhatsApp(
                              `Áudio (0:07): "Oi, quanto tá ${first.name} e dá pra fechar hoje?"`
                            );
                          }
                        }}
                        className="w-full px-3 py-2 rounded-lg border border-zinc-200 hover:bg-zinc-50 text-xs font-medium text-zinc-700 flex items-center justify-center gap-2 transition"
                      >
                        <Mic className="w-3.5 h-3.5 text-emerald-700" />
                        Simular áudio do cliente
                      </button>
                      <button
                        type="button"
                        onClick={handleSimulateReminder}
                        className="w-full px-3 py-2 rounded-lg border border-zinc-200 hover:bg-zinc-50 text-xs font-medium text-zinc-700 flex items-center justify-center gap-2 transition"
                      >
                        <BellRing className="w-3.5 h-3.5 text-amber-600" />
                        Simular lembrete / retorno
                      </button>
                      <button
                        type="button"
                        onClick={handleResetChat}
                        className="w-full px-3 py-2 rounded-lg text-xs font-medium text-zinc-500 hover:text-zinc-900 transition"
                      >
                        Limpar conversa
                      </button>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-8">
                  <div className="bg-white rounded-xl border border-zinc-200 overflow-hidden flex flex-col h-[560px]">
                    <div className="bg-[#075e54] text-white px-4 py-3 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-9 h-9 rounded-full bg-white/20 text-white font-bold flex items-center justify-center text-sm">
                          {initials || "AJ"}
                        </div>
                        <div>
                          <p className="text-sm font-semibold leading-tight">{tenant.name}</p>
                          <p className="text-[11px] text-emerald-100">
                            Conta Comercial &bull; Online
                          </p>
                        </div>
                      </div>
                    </div>
                    <div
                      ref={waBoxRef}
                      className="flex-1 wa-bg p-4 overflow-y-auto space-y-3 scrollbar-thin"
                    >
                      {tenant.chat.map((m, idx) => (
                        <div
                          key={m.id || idx}
                          className={`flex ${m.sender === "user" ? "justify-end" : "justify-start"}`}
                        >
                          <div
                            className={
                              m.sender === "user"
                                ? "max-w-[82%] bg-[#d9fdd3] text-zinc-900 rounded-2xl rounded-tr-sm px-3.5 py-2 shadow-sm text-sm whitespace-pre-line"
                                : "max-w-[82%] bg-white text-zinc-900 rounded-2xl rounded-tl-sm px-3.5 py-2 shadow-sm text-sm whitespace-pre-line"
                            }
                          >
                            {renderFormattedText(m.text)}
                            <div className="text-[10px] text-zinc-400 text-right mt-1">
                              {m.time}
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const v = waInput;
                        setWaInput("");
                        handleSendWhatsApp(v);
                      }}
                      className="bg-[#f0f2f5] px-3 py-2.5 flex items-center gap-2 border-t border-zinc-200"
                    >
                      <input
                        type="text"
                        value={waInput}
                        onChange={(e) => setWaInput(e.target.value)}
                        placeholder="Digite uma mensagem..."
                        className="flex-1 bg-white rounded-full px-4 py-2 text-sm border border-zinc-200 focus:outline-none"
                      />
                      <button
                        type="submit"
                        aria-label="Enviar mensagem"
                        className="w-10 h-10 rounded-full bg-[#00a884] hover:bg-[#008f70] text-white flex items-center justify-center transition shrink-0"
                      >
                        <Send className="w-4 h-4" />
                      </button>
                    </form>
                  </div>
                </div>
              </div>
            )}

            {/* DEMO TAB 3: PAINEL DO LOJISTA */}
            {demoTab === "painel" && (
              <div className="space-y-6">
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                  <div className="bg-white rounded-xl border border-zinc-200 p-4">
                    <p className="text-xs text-zinc-500 font-medium">Faturamento no período</p>
                    <p className="text-2xl font-extrabold text-zinc-900 mt-1">
                      {formatBRL(totalRev)}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl border border-zinc-200 p-4">
                    <p className="text-xs text-zinc-500 font-medium">
                      {isServices ? "Agendamentos ativos" : "Pedidos realizados"}
                    </p>
                    <p className="text-2xl font-extrabold text-zinc-900 mt-1">
                      {tenant.orders.length}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl border border-zinc-200 p-4">
                    <p className="text-xs text-zinc-500 font-medium">Lembretes enviados</p>
                    <p className="text-2xl font-extrabold text-zinc-900 mt-1">
                      {tenant.remindersCount}
                    </p>
                  </div>
                  <div className="bg-white rounded-xl border border-zinc-200 p-4">
                    <p className="text-xs text-zinc-500 font-medium">Horas economizadas</p>
                    <p className="text-2xl font-extrabold text-zinc-900 mt-1">
                      {tenant.hoursSaved}h
                    </p>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
                  <div className="lg:col-span-7 bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h2 className="text-base font-bold text-zinc-900">Agenda e Vendas</h2>
                      <span className="text-xs text-zinc-500">
                        Clique no status para atualizar
                      </span>
                    </div>
                    <div className="overflow-x-auto">
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr className="border-b border-zinc-200 text-[11px] uppercase text-zinc-500">
                            <th className="py-2 pr-3">Cliente</th>
                            <th className="py-2 pr-3">Item</th>
                            <th className="py-2 pr-3">Quando / Qtd</th>
                            <th className="py-2 pr-3">Valor</th>
                            <th className="py-2">Status</th>
                          </tr>
                        </thead>
                        <tbody className="text-sm divide-y divide-zinc-100">
                          {tenant.orders.map((o) => {
                            const statusColor =
                              o.status === "Pago Pix"
                                ? "bg-emerald-100 text-emerald-800"
                                : o.status === "Lembrete Enviado"
                                  ? "bg-amber-100 text-amber-800"
                                  : "bg-sky-100 text-sky-800";
                            return (
                              <tr key={o.id}>
                                <td className="py-2.5 pr-3 font-medium text-zinc-900">
                                  {o.customer}
                                </td>
                                <td className="py-2.5 pr-3 text-zinc-600 text-xs">{o.item}</td>
                                <td className="py-2.5 pr-3 text-zinc-600 text-xs whitespace-nowrap">
                                  {o.detail}
                                </td>
                                <td className="py-2.5 pr-3 font-semibold text-zinc-900 whitespace-nowrap">
                                  {formatBRL(o.amount)}
                                </td>
                                <td className="py-2.5">
                                  <button
                                    type="button"
                                    onClick={() => handleCycleOrderStatus(o.id)}
                                    className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${statusColor} whitespace-nowrap`}
                                  >
                                    {o.status}
                                  </button>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="lg:col-span-5 bg-white rounded-xl border border-zinc-200 p-5 space-y-4">
                    <div>
                      <h2 className="text-base font-bold text-zinc-900">Catálogo de Preços</h2>
                      <p className="text-xs text-zinc-500 mt-0.5">
                        Alterações aqui refletem na Vitrine e no WhatsApp.
                      </p>
                    </div>
                    <form onSubmit={handleAddItem} className="grid grid-cols-12 gap-2">
                      <input
                        type="text"
                        required
                        value={newItemName}
                        onChange={(e) => setNewItemName(e.target.value)}
                        placeholder="Nome do item"
                        className="col-span-7 rounded-lg border border-zinc-300 px-3 py-2 text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        required
                        value={newItemPrice}
                        onChange={(e) => setNewItemPrice(e.target.value)}
                        placeholder="R$"
                        className="col-span-3 rounded-lg border border-zinc-300 px-3 py-2 text-xs"
                      />
                      <button
                        type="submit"
                        className="col-span-2 rounded-lg bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-semibold transition"
                      >
                        +
                      </button>
                    </form>
                    <div className="space-y-2 max-h-72 overflow-y-auto scrollbar-thin">
                      {tenant.items.map((item) => (
                        <div
                          key={item.id}
                          className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-zinc-50 border border-zinc-200 text-xs"
                        >
                          <span className="font-medium text-zinc-800 truncate">{item.name}</span>
                          <div className="flex items-center gap-2 shrink-0">
                            <span className="font-bold text-zinc-900">
                              {formatBRL(item.price)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteItem(item.id)}
                              aria-label="Remover"
                              className="text-zinc-400 hover:text-rose-600"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            )}
          </section>
        )}
      </main>

      {/* Modal Personalização */}
      {customModalOpen && (
        <div className="fixed inset-0 bg-zinc-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full p-6 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-zinc-900">Personalizar demonstração</h3>
              <button
                type="button"
                onClick={() => setCustomModalOpen(false)}
                className="text-zinc-400 hover:text-zinc-700"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleCustomizeSubmit} className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">
                  Nome da empresa
                </label>
                <input
                  type="text"
                  required
                  value={custName}
                  onChange={(e) => setCustName(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-zinc-700 mb-1">Cidade / UF</label>
                <input
                  type="text"
                  required
                  value={custCity}
                  onChange={(e) => setCustCity(e.target.value)}
                  className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Segmento</label>
                  <select
                    value={custMode}
                    onChange={(e) => setCustMode(e.target.value as "services" | "catalog")}
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="services">Serviços / Agenda</option>
                    <option value="catalog">Catálogo / Pedidos</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-zinc-700 mb-1">Cor</label>
                  <select
                    value={custColor}
                    onChange={(e) => setCustColor(e.target.value)}
                    className="w-full rounded-lg border border-zinc-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="#0f766e">Verde</option>
                    <option value="#1d4ed8">Azul</option>
                    <option value="#b45309">Âmbar</option>
                    <option value="#be123c">Vinho</option>
                  </select>
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white font-semibold text-sm transition"
              >
                Aplicar e abrir Vitrine
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Toast */}
      {toastMsg && (
        <div className="fixed bottom-4 right-4 z-50 bg-zinc-900 text-white text-xs font-medium px-4 py-3 rounded-lg shadow-lg flex items-center gap-2">
          <Check className="w-4 h-4 text-emerald-400" />
          <span>{toastMsg}</span>
        </div>
      )}
    </div>
  );
}

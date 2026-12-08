import hmac
import time
from contextlib import asynccontextmanager
from fastapi import Depends, FastAPI, HTTPException, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.agent import format_brl, process_chat_message
from app.auth import create_admin_token, require_admin
from app.core.config import settings
from app.core.database import Base, SessionLocal, engine, get_db
from app.models import CatalogItem, ChatMessage, Order, SaasSettings, Tenant
from app.pix import generate_pix_brcode
from app.seed import greeting_for, seed_db
from app.whatsapp import send_whatsapp_text

STATUS_CYCLE = ["Confirmado", "Pago Pix", "Lembrete Enviado"]


@asynccontextmanager
async def lifespan(_: FastAPI):
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_db(db)
    finally:
        db.close()
    yield


app = FastAPI(title="AtendeJá API", version="1.0.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class AdminLoginRequest(BaseModel):
    password: str


class TenantCreate(BaseModel):
    name: str
    city: str
    mode: str = "services"
    plan: str = "Pro IA"
    mrr: int = 297


class TenantUpdate(BaseModel):
    name: str | None = None
    city: str | None = None
    mode: str | None = None
    color: str | None = None


class AdminTenantUpdate(BaseModel):
    wa_status: str | None = None
    active: bool | None = None


class ItemCreate(BaseModel):
    name: str
    price: float
    meta: str | None = None


class OrderCreate(BaseModel):
    item_id: str
    customer: str
    phone: str = ""
    slot: str | None = None
    qty: int = 1


class ChatInput(BaseModel):
    text: str
    pending_booking: dict | None = None


class SettingsUpdate(BaseModel):
    wa_provider: str | None = None
    ai_model: str | None = None
    worker_active: bool | None = None


def serialize_tenant_summary(t: Tenant) -> dict:
    return {
        "id": t.id,
        "presetKey": t.preset_key,
        "name": t.name,
        "city": t.city,
        "segment": t.segment,
        "mode": t.mode,
        "color": t.color,
        "subtitle": t.subtitle,
        "image": t.image_url,
        "plan": t.plan,
        "mrr": t.mrr,
        "waStatus": t.wa_status,
        "active": t.active,
    }


def serialize_tenant_detail(t: Tenant) -> dict:
    return {
        **serialize_tenant_summary(t),
        "remindersCount": t.reminders_count,
        "hoursSaved": t.hours_saved,
        "quickPrompts": t.quick_prompts or [],
        "items": [
            {"id": i.id, "name": i.name, "price": i.price, "meta": i.meta}
            for i in t.items
            if i.active
        ],
        "orders": [
            {
                "id": o.id,
                "customer": o.customer,
                "phone": o.phone,
                "item": o.item_name,
                "detail": o.detail,
                "amount": o.amount,
                "status": o.status,
                "pixCode": o.pix_code,
            }
            for o in t.orders
        ],
        "chat": [
            {"id": m.id, "sender": m.sender, "text": m.text, "time": m.time_label}
            for m in t.messages
        ],
    }


@app.get("/health")
def health():
    return {"status": "ok"}


# --- ADMIN SAAS AUTH & ENDPOINTS ---

@app.post("/api/v1/admin/login")
def admin_login(payload: AdminLoginRequest):
    if not hmac.compare_digest(payload.password.encode("utf-8"), settings.ADMIN_PASSWORD.encode("utf-8")):
        raise HTTPException(status_code=401, detail="Senha incorreta.")
    return {"token": create_admin_token(), "expiresIn": 86400}


@app.get("/api/v1/admin/me")
def admin_me(_: dict = Depends(require_admin)):
    return {"authenticated": True}


@app.get("/api/v1/admin/overview")
def admin_overview(db: Session = Depends(get_db), _: dict = Depends(require_admin)):
    tenants = db.query(Tenant).order_by(Tenant.created_at.asc()).all()
    cfg = db.query(SaasSettings).filter(SaasSettings.id == 1).first()
    active_tenants = [t for t in tenants if t.active]
    total_mrr = sum(t.mrr for t in active_tenants)
    est_cost = len(active_tenants) * 42
    margin_pct = round(((total_mrr - est_cost) / total_mrr) * 100) if total_mrr > 0 else 0

    return {
        "tenants": [serialize_tenant_summary(t) for t in tenants],
        "kpis": {
            "mrr": total_mrr,
            "activeTenants": len(active_tenants),
            "apiCost": est_cost,
            "marginPct": margin_pct,
            "monthlyAttendances": cfg.monthly_attendances if cfg else 3840,
        },
        "settings": {
            "waProvider": cfg.wa_provider if cfg else "meta",
            "aiModel": cfg.ai_model if cfg else "gemini-2.5-flash",
            "workerActive": cfg.worker_active if cfg else True,
        },
    }


@app.post("/api/v1/admin/tenants")
def admin_create_tenant(
    payload: TenantCreate, db: Session = Depends(get_db), _: dict = Depends(require_admin)
):
    tid = f"t-{int(time.time() * 1000)}"
    is_services = payload.mode == "services"
    t = Tenant(
        id=tid,
        preset_key=None,
        name=payload.name.strip(),
        city=payload.city.strip(),
        segment="Serviços & Agenda" if is_services else "Catálogo & Vendas",
        mode=payload.mode,
        color="#0f766e" if is_services else "#1d4ed8",
        subtitle=(
            "Atendimento automatizado com agendamento online e confirmação no WhatsApp."
            if is_services
            else "Catálogo atualizado em tempo real, vendas pelo WhatsApp e pagamento via Pix."
        ),
        image_url="/images/clinica.jpg" if is_services else "/images/loja.jpg",
        plan=payload.plan,
        mrr=payload.mrr,
        wa_status="Conectado",
        active=True,
        reminders_count=0,
        hours_saved=4,
        quick_prompts=(
            ["Oi! Quais os valores e horários?", "Quero agendar para hoje", "Tem vaga amanhã de manhã?"]
            if is_services
            else ["Quais produtos vocês têm?", "Quero fazer um pedido", "Como funciona a entrega?"]
        ),
    )
    db.add(t)
    db.flush()

    default_item = CatalogItem(
        id=f"it-{int(time.time() * 1000)}",
        tenant_id=t.id,
        name="Atendimento / Serviço Padrão" if is_services else "Produto Destaque",
        price=120.0,
        meta="45 min" if is_services else "Em estoque",
        active=True,
    )
    db.add(default_item)
    db.add(ChatMessage(tenant_id=t.id, sender="bot", text=greeting_for(t), time_label="Agora"))
    db.commit()
    db.refresh(t)
    return serialize_tenant_detail(t)


@app.patch("/api/v1/admin/tenants/{tenant_id}")
def admin_update_tenant(
    tenant_id: str,
    payload: AdminTenantUpdate,
    db: Session = Depends(get_db),
    _: dict = Depends(require_admin),
):
    t = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Empresa não encontrada")
    if payload.wa_status is not None:
        t.wa_status = payload.wa_status
    if payload.active is not None:
        t.active = payload.active
    db.commit()
    db.refresh(t)
    return serialize_tenant_summary(t)


@app.patch("/api/v1/admin/settings")
def update_settings(
    payload: SettingsUpdate, db: Session = Depends(get_db), _: dict = Depends(require_admin)
):
    cfg = db.query(SaasSettings).filter(SaasSettings.id == 1).first()
    if not cfg:
        cfg = SaasSettings(id=1)
        db.add(cfg)
    if payload.wa_provider is not None:
        cfg.wa_provider = payload.wa_provider
    if payload.ai_model is not None:
        cfg.ai_model = payload.ai_model
    if payload.worker_active is not None:
        cfg.worker_active = payload.worker_active
    db.commit()
    return {
        "waProvider": cfg.wa_provider,
        "aiModel": cfg.ai_model,
        "workerActive": cfg.worker_active,
        "monthlyAttendances": cfg.monthly_attendances,
    }


# --- PUBLIC SITE & DEMO ENDPOINTS ---

@app.get("/api/v1/tenants")
def list_public_presets(db: Session = Depends(get_db)):
    tenants = db.query(Tenant).filter(Tenant.preset_key.isnot(None)).order_by(Tenant.created_at.asc()).all()
    return {"tenants": [serialize_tenant_summary(t) for t in tenants]}


@app.get("/api/v1/tenants/{tenant_id}")
def get_tenant(tenant_id: str, db: Session = Depends(get_db)):
    t = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Empresa não encontrada")
    return serialize_tenant_detail(t)


@app.patch("/api/v1/tenants/{tenant_id}")
def update_tenant_demo(tenant_id: str, payload: TenantUpdate, db: Session = Depends(get_db)):
    t = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Empresa não encontrada")
    if payload.name is not None:
        t.name = payload.name.strip()
    if payload.city is not None:
        t.city = payload.city.strip()
    if payload.mode is not None:
        t.mode = payload.mode
    if payload.color is not None:
        t.color = payload.color
    db.commit()
    db.refresh(t)
    return serialize_tenant_detail(t)


@app.post("/api/v1/tenants/{tenant_id}/items")
def add_item(tenant_id: str, payload: ItemCreate, db: Session = Depends(get_db)):
    t = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Empresa não encontrada")
    item = CatalogItem(
        id=f"it-{int(time.time() * 1000)}",
        tenant_id=t.id,
        name=payload.name.strip(),
        price=float(payload.price),
        meta=payload.meta or ("45 min" if t.mode == "services" else "Em estoque"),
        active=True,
    )
    db.add(item)
    db.commit()
    db.refresh(t)
    return serialize_tenant_detail(t)


@app.delete("/api/v1/items/{item_id}")
def delete_item(item_id: str, db: Session = Depends(get_db)):
    item = db.query(CatalogItem).filter(CatalogItem.id == item_id).first()
    if not item:
        raise HTTPException(status_code=404, detail="Item não encontrado")
    t = db.query(Tenant).filter(Tenant.id == item.tenant_id).first()
    active_count = sum(1 for i in t.items if i.active)
    if active_count <= 1:
        raise HTTPException(status_code=400, detail="Mantenha pelo menos 1 item.")
    db.delete(item)
    db.commit()
    db.refresh(t)
    return serialize_tenant_detail(t)


@app.post("/api/v1/tenants/{tenant_id}/orders")
def create_order(tenant_id: str, payload: OrderCreate, db: Session = Depends(get_db)):
    t = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Empresa não encontrada")
    item = db.query(CatalogItem).filter(CatalogItem.id == payload.item_id, CatalogItem.tenant_id == t.id).first()
    if not item:
        item = t.items[0]

    is_services = t.mode == "services"
    qty = max(1, payload.qty)
    detail = payload.slot or "Hoje, 14:30" if is_services else f"{qty} un. • Site"
    amount = item.price if is_services else item.price * qty
    order_id = f"web-{int(time.time() * 1000)}"
    pix_code = generate_pix_brcode(
        pix_key=settings.PIX_KEY_DEFAULT,
        merchant_name=t.name,
        merchant_city=t.city,
        amount=amount,
        txid=order_id[-10:],
    )
    order = Order(
        id=order_id,
        tenant_id=t.id,
        customer=payload.customer.strip(),
        phone=payload.phone.strip(),
        item_name=item.name,
        detail=detail,
        amount=amount,
        status="Confirmado",
        pix_code=pix_code,
    )
    db.add(order)

    bot_text = (
        f"Olá, *{order.customer}*! Recebemos seu {'agendamento' if is_services else 'pedido'}: "
        f"*{item.name}* ({detail}) — *{format_brl(amount)}*."
    )
    db.add(ChatMessage(tenant_id=t.id, sender="bot", text=bot_text, time_label="Agora"))
    db.commit()
    db.refresh(t)
    return serialize_tenant_detail(t)


@app.patch("/api/v1/orders/{order_id}/status")
def cycle_order_status(order_id: str, db: Session = Depends(get_db)):
    order = db.query(Order).filter(Order.id == order_id).first()
    if not order:
        raise HTTPException(status_code=404, detail="Pedido não encontrado")
    idx = STATUS_CYCLE.index(order.status) if order.status in STATUS_CYCLE else -1
    order.status = STATUS_CYCLE[(idx + 1) % len(STATUS_CYCLE)]
    db.commit()
    t = db.query(Tenant).filter(Tenant.id == order.tenant_id).first()
    return serialize_tenant_detail(t)


@app.post("/api/v1/tenants/{tenant_id}/chat")
def send_chat(tenant_id: str, payload: ChatInput, db: Session = Depends(get_db)):
    t = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Empresa não encontrada")
    clean = payload.text.strip()
    if not clean:
        raise HTTPException(status_code=400, detail="Mensagem vazia")

    db.add(ChatMessage(tenant_id=t.id, sender="user", text=clean, time_label="Agora"))
    cfg = db.query(SaasSettings).filter(SaasSettings.id == 1).first()
    if cfg:
        cfg.monthly_attendances += 1
    db.commit()

    result = process_chat_message(
        db=db,
        tenant=t,
        user_text=clean,
        pending_booking=payload.pending_booking,
        ai_model=cfg.ai_model if cfg else "gemini-2.5-flash",
    )
    db.add(ChatMessage(tenant_id=t.id, sender="bot", text=result.reply, time_label="Agora"))
    db.commit()
    db.refresh(t)

    return {
        "tenant": serialize_tenant_detail(t),
        "pendingBooking": result.pending_booking,
    }


@app.post("/api/v1/tenants/{tenant_id}/chat/reset")
def reset_chat(tenant_id: str, db: Session = Depends(get_db)):
    t = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Empresa não encontrada")
    db.query(ChatMessage).filter(ChatMessage.tenant_id == t.id).delete()
    db.add(ChatMessage(tenant_id=t.id, sender="bot", text=greeting_for(t), time_label="Agora"))
    db.commit()
    db.refresh(t)
    return serialize_tenant_detail(t)


@app.post("/api/v1/tenants/{tenant_id}/reminders/simulate")
def simulate_reminder(tenant_id: str, db: Session = Depends(get_db)):
    t = db.query(Tenant).filter(Tenant.id == tenant_id).first()
    if not t:
        raise HTTPException(status_code=404, detail="Empresa não encontrada")
    t.reminders_count += 1
    msg = (
        f"Lembrete automático (24h): Olá! Passando para confirmar seu horário na *{t.name}* amanhã. Responda *1 para Confirmar*."
        if t.mode == "services"
        else "Retorno automático: Olá! Vi que você consultou nossos produtos mais cedo. Se fechar agora pelo WhatsApp, já gero seu Pix!"
    )
    db.add(ChatMessage(tenant_id=t.id, sender="bot", text=msg, time_label="Agora"))
    db.commit()
    db.refresh(t)
    return serialize_tenant_detail(t)


@app.get("/webhook/whatsapp")
def verify_whatsapp_webhook(
    hub_mode: str = Query(default="", alias="hub.mode"),
    hub_verify_token: str = Query(default="", alias="hub.verify_token"),
    hub_challenge: str = Query(default="", alias="hub.challenge"),
):
    if hub_mode == "subscribe" and hub_verify_token == settings.WHATSAPP_VERIFY_TOKEN:
        return int(hub_challenge) if hub_challenge.isdigit() else hub_challenge
    raise HTTPException(status_code=403, detail="Token inválido")


@app.post("/webhook/whatsapp")
async def receive_whatsapp_webhook(request: Request, db: Session = Depends(get_db)):
    body = await request.json()
    try:
        entry = body["entry"][0]["changes"][0]["value"]
        messages = entry.get("messages", [])
        if not messages:
            return {"status": "ignored"}
        msg = messages[0]
        from_phone = msg.get("from", "")
        text = msg.get("text", {}).get("body", "")
        if not text:
            return {"status": "non_text"}

        tenant = db.query(Tenant).filter(Tenant.active.is_(True)).first()
        if not tenant:
            return {"status": "no_tenant"}

        db.add(ChatMessage(tenant_id=tenant.id, sender="user", text=text, time_label="WhatsApp"))
        result = process_chat_message(db=db, tenant=tenant, user_text=text)
        db.add(ChatMessage(tenant_id=tenant.id, sender="bot", text=result.reply, time_label="WhatsApp"))
        db.commit()
        if from_phone:
            await send_whatsapp_text(from_phone, result.reply)
        return {"status": "ok", "reply": result.reply}
    except Exception:
        return {"status": "ignored"}

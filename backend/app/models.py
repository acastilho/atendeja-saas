from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, JSON, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Tenant(Base):
    __tablename__ = "tenants"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    preset_key: Mapped[str | None] = mapped_column(String(32), nullable=True)
    name: Mapped[str] = mapped_column(String(160), nullable=False)
    city: Mapped[str] = mapped_column(String(100), nullable=False)
    segment: Mapped[str] = mapped_column(String(80), nullable=False, default="Comércio & Serviços")
    mode: Mapped[str] = mapped_column(String(20), nullable=False, default="services")  # services | catalog
    color: Mapped[str] = mapped_column(String(20), nullable=False, default="#0f766e")
    subtitle: Mapped[str] = mapped_column(Text, nullable=False, default="")
    image_url: Mapped[str] = mapped_column(String(255), nullable=False, default="/images/clinica.jpg")
    plan: Mapped[str] = mapped_column(String(40), nullable=False, default="Pro IA")
    mrr: Mapped[int] = mapped_column(Integer, nullable=False, default=297)
    wa_status: Mapped[str] = mapped_column(String(40), nullable=False, default="Conectado")
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    reminders_count: Mapped[int] = mapped_column(Integer, nullable=False, default=18)
    hours_saved: Mapped[int] = mapped_column(Integer, nullable=False, default=14)
    quick_prompts: Mapped[list] = mapped_column(JSON, nullable=False, default=list)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    items: Mapped[list["CatalogItem"]] = relationship(
        back_populates="tenant", cascade="all, delete-orphan", order_by="CatalogItem.id"
    )
    orders: Mapped[list["Order"]] = relationship(
        back_populates="tenant", cascade="all, delete-orphan", order_by="Order.created_at.desc()"
    )
    messages: Mapped[list["ChatMessage"]] = relationship(
        back_populates="tenant", cascade="all, delete-orphan", order_by="ChatMessage.created_at.asc()"
    )


class CatalogItem(Base):
    __tablename__ = "catalog_items"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True)
    name: Mapped[str] = mapped_column(String(180), nullable=False)
    price: Mapped[float] = mapped_column(Float, nullable=False)
    meta: Mapped[str] = mapped_column(String(80), nullable=False, default="Disponível")
    active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)

    tenant: Mapped["Tenant"] = relationship(back_populates="items")


class Order(Base):
    __tablename__ = "orders"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True)
    customer: Mapped[str] = mapped_column(String(120), nullable=False)
    phone: Mapped[str] = mapped_column(String(40), nullable=False, default="")
    item_name: Mapped[str] = mapped_column(String(180), nullable=False)
    detail: Mapped[str] = mapped_column(String(120), nullable=False)
    amount: Mapped[float] = mapped_column(Float, nullable=False)
    status: Mapped[str] = mapped_column(String(40), nullable=False, default="Confirmado")
    pix_code: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    tenant: Mapped["Tenant"] = relationship(back_populates="orders")


class ChatMessage(Base):
    __tablename__ = "chat_messages"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, autoincrement=True)
    tenant_id: Mapped[str] = mapped_column(ForeignKey("tenants.id", ondelete="CASCADE"), nullable=False, index=True)
    sender: Mapped[str] = mapped_column(String(16), nullable=False)  # bot | user
    text: Mapped[str] = mapped_column(Text, nullable=False)
    time_label: Mapped[str] = mapped_column(String(20), nullable=False, default="Agora")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)

    tenant: Mapped["Tenant"] = relationship(back_populates="messages")


class SaasSettings(Base):
    __tablename__ = "saas_settings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, default=1)
    wa_provider: Mapped[str] = mapped_column(String(40), nullable=False, default="meta")
    ai_model: Mapped[str] = mapped_column(String(60), nullable=False, default="gemini-2.5-flash")
    worker_active: Mapped[bool] = mapped_column(Boolean, nullable=False, default=True)
    monthly_attendances: Mapped[int] = mapped_column(Integer, nullable=False, default=3840)

import re
import time
from dataclasses import dataclass
from sqlalchemy.orm import Session

from app.core.config import settings
from app.models import CatalogItem, Order, Tenant
from app.pix import generate_pix_brcode


@dataclass
class AgentResult:
    reply: str
    pending_booking: dict | None = None
    created_order: Order | None = None


def format_brl(val: float) -> str:
    return f"R$ {int(val):,}".replace(",", ".") if float(val).is_integer() else f"R$ {val:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


def process_chat_message(
    db: Session,
    tenant: Tenant,
    user_text: str,
    pending_booking: dict | None = None,
    ai_model: str = "gemini-2.5-flash",
) -> AgentResult:
    lower = user_text.lower().strip()
    is_services = tenant.mode == "services"
    items: list[CatalogItem] = [i for i in tenant.items if i.active]

    # 1. Confirmação de agendamento / pedido pendente
    if pending_booking and any(k in lower for k in ["sim", "confirmo", "pode fechar", "quero", "fechado", "manda o pix"]):
        item_name = pending_booking["item_name"]
        detail = pending_booking["detail"]
        amount = float(pending_booking["amount"])
        order_id = f"ord-{int(time.time() * 1000)}"
        pix_code = generate_pix_brcode(
            pix_key=settings.PIX_KEY_DEFAULT,
            merchant_name=tenant.name,
            merchant_city=tenant.city,
            amount=amount,
            txid=order_id[-10:],
        )
        new_order = Order(
            id=order_id,
            tenant_id=tenant.id,
            customer="Cliente WhatsApp",
            phone="",
            item_name=item_name,
            detail=detail,
            amount=amount,
            status="Pago Pix",
            pix_code=pix_code,
        )
        db.add(new_order)
        db.commit()
        db.refresh(new_order)

        reply = (
            f"Confirmado! Seu {'agendamento' if is_services else 'pedido'} de *{item_name}* "
            f"({detail}) foi registrado no valor de *{format_brl(amount)}*.\n\n"
            f"Pix Copia e Cola:\n`{pix_code}`\n\n(Já apareceu no Painel)"
        )
        return AgentResult(reply=reply, pending_booking=None, created_order=new_order)

    # 2. Match de item do catálogo real no banco
    matched_item = None
    for item in items:
        words = [w for w in item.name.lower().split() if len(w) > 3]
        if any(w in lower for w in words):
            matched_item = item
            break

    if matched_item:
        if is_services:
            slot = "Amanhã, 09:00" if "amanh" in lower else "Hoje, 16:00"
            new_pending = {
                "item_id": matched_item.id,
                "item_name": matched_item.name,
                "detail": slot,
                "amount": matched_item.price,
            }
            reply = (
                f"*{matched_item.name}* está *{format_brl(matched_item.price)}* ({matched_item.meta}).\n\n"
                f"Temos horário livre para *{slot}*. Posso confirmar sua reserva? (Responda *Sim*)"
            )
            return AgentResult(reply=reply, pending_booking=new_pending)
        else:
            qty_match = re.search(r"\b(\d+)\b", lower)
            qty = max(1, int(qty_match.group(1))) if qty_match else 1
            total = matched_item.price * qty
            new_pending = {
                "item_id": matched_item.id,
                "item_name": matched_item.name,
                "detail": f"{qty} un. • WhatsApp",
                "amount": total,
            }
            reply = (
                f"Temos *{matched_item.name}* disponível. {qty}x fica em *{format_brl(total)}*.\n\n"
                f"Posso fechar o pedido e enviar o Pix? (Responda *Sim*)"
            )
            return AgentResult(reply=reply, pending_booking=new_pending)

    # 3. Consulta de preços / catálogo
    if any(k in lower for k in ["preço", "preco", "valor", "quanto", "produto", "serviço", "servico", "catálogo", "catalogo"]):
        lines = "\n".join(f"• *{i.name}* — {format_brl(i.price)}" for i in items)
        reply = f"Valores atualizados:\n\n{lines}\n\nQual deles você deseja {'agendar' if is_services else 'pedir'}?"
        return AgentResult(reply=reply, pending_booking=pending_booking)

    # 4. Consulta de horários
    if any(k in lower for k in ["horário", "horario", "hoje", "amanh"]):
        if items:
            first = items[0]
            new_pending = {
                "item_id": first.id,
                "item_name": first.name,
                "detail": "Hoje, 16:00",
                "amount": first.price,
            }
            reply = (
                f"Horários livres: *Hoje às 14:30 e 16:00*, ou *Amanhã às 09:00*.\n\n"
                f"Quer reservar *{first.name}* (*{format_brl(first.price)}*) para *Hoje às 16:00*? Responda *Sim*."
            )
            return AgentResult(reply=reply, pending_booking=new_pending)

    # 5. Entrega / região
    if any(k in lower for k in ["entrega", "região", "regiao", "frete"]):
        reply = f"Atendemos em *{tenant.city}* com entrega rápida ou retirada no local. Quer escolher um item do catálogo?"
        return AgentResult(reply=reply, pending_booking=pending_booking)

    # 6. Gemini opcional (se GEMINI_API_KEY estiver configurada)
    if settings.GEMINI_API_KEY:
        try:
            from google import genai

            client = genai.Client(api_key=settings.GEMINI_API_KEY)
            catalog_ctx = "\n".join(f"- {i.name}: {format_brl(i.price)} ({i.meta})" for i in items)
            prompt = (
                f"Você é o assistente de WhatsApp da empresa '{tenant.name}' ({tenant.city}). "
                f"Modo: {'Agendamento de serviços' if is_services else 'Vendas de catálogo'}.\n"
                f"Catálogo real (NUNCA invente preços ou itens fora desta lista):\n{catalog_ctx}\n\n"
                f"Responda em português do Brasil, curto e direto (estilo WhatsApp, use *negrito* para destaques).\n"
                f"Mensagem do cliente: {user_text}"
            )
            resp = client.models.generate_content(model=ai_model, contents=prompt)
            if resp and resp.text:
                return AgentResult(reply=resp.text.strip(), pending_booking=pending_booking)
        except Exception:
            pass

    first_name = items[0].name if items else "nosso atendimento"
    fallback = (
        f"Posso te passar nossos valores atuais ou "
        f"{'ver os horários livres de hoje' if is_services else 'fechar um pedido com Pix'}. "
        f"Digite o que procura (ex.: *{first_name}*)."
    )
    return AgentResult(reply=fallback, pending_booking=pending_booking)

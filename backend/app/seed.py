from sqlalchemy.orm import Session

from app.core.database import Base, SessionLocal, engine
from app.models import CatalogItem, ChatMessage, Order, SaasSettings, Tenant


def greeting_for(tenant: Tenant) -> str:
    if tenant.mode == "services":
        return (
            f"Olá! Aqui é da *{tenant.name}* ({tenant.city}). "
            "Posso passar valores, consultar horários livres ou já confirmar seu agendamento por aqui."
        )
    return (
        f"Olá! Aqui é da *{tenant.name}* ({tenant.city}). "
        "Posso enviar nosso catálogo, calcular seu pedido e gerar o Pix na hora."
    )


def seed_db(db: Session) -> None:
    if db.query(SaasSettings).filter(SaasSettings.id == 1).first() is None:
        db.add(
            SaasSettings(
                id=1,
                wa_provider="meta",
                ai_model="gemini-2.5-flash",
                worker_active=True,
                monthly_attendances=3840,
            )
        )

    if db.query(Tenant).count() > 0:
        db.commit()
        return

    presets = [
        {
            "id": "clinica",
            "preset_key": "clinica",
            "segment": "Saúde & Clínicas",
            "image_url": "/images/clinica.jpg",
            "name": "Clínica Odontológica Vida Sorriso",
            "city": "São Paulo, SP",
            "mode": "services",
            "color": "#0f766e",
            "plan": "Pro IA",
            "mrr": 297,
            "wa_status": "Conectado",
            "subtitle": "Atendimento odontológico completo com agendamento online, confirmação automática no WhatsApp e acompanhamento de retorno.",
            "quick_prompts": [
                "Oi! Quanto custa a limpeza dental?",
                "Quero agendar clareamento para amanhã às 09:00",
                "Vocês têm horário hoje à tarde?",
            ],
            "items": [
                {"id": "c1", "name": "Avaliação + Limpeza (Profilaxia)", "price": 180, "meta": "40 min"},
                {"id": "c2", "name": "Clareamento Dental a Laser", "price": 650, "meta": "60 min"},
                {"id": "c3", "name": "Restauração Estética", "price": 240, "meta": "45 min"},
                {"id": "c4", "name": "Consulta Ortodôntica", "price": 150, "meta": "30 min"},
            ],
            "orders": [
                {"id": "o1", "customer": "Mariana Silva", "item_name": "Avaliação + Limpeza (Profilaxia)", "detail": "Hoje, 10:00", "amount": 180, "status": "Confirmado"},
                {"id": "o2", "customer": "Carlos Eduardo", "item_name": "Clareamento Dental a Laser", "detail": "Hoje, 15:00", "amount": 650, "status": "Pago Pix"},
                {"id": "o3", "customer": "Fernanda Costa", "item_name": "Consulta Ortodôntica", "detail": "Amanhã, 09:30", "amount": 150, "status": "Lembrete Enviado"},
            ],
        },
        {
            "id": "loja",
            "preset_key": "loja",
            "segment": "Varejo & Moda",
            "image_url": "/images/loja.jpg",
            "name": "Empório & Moda Urbana",
            "city": "Curitiba, PR",
            "mode": "catalog",
            "color": "#1d4ed8",
            "plan": "Pro IA",
            "mrr": 297,
            "wa_status": "Conectado",
            "subtitle": "Catálogo atualizado em tempo real, vendas pelo WhatsApp e pagamento instantâneo via Pix.",
            "quick_prompts": [
                "Quais produtos vocês têm e preços?",
                "Quero pedir 2 Camisetas Algodão Pima",
                "Como funciona a entrega para minha região?",
            ],
            "items": [
                {"id": "l1", "name": "Camiseta Algodão Pima Premium", "price": 119, "meta": "Estoque: 18"},
                {"id": "l2", "name": "Jaqueta Corta-Vento Urban", "price": 249, "meta": "Estoque: 7"},
                {"id": "l3", "name": "Kit Presente Essencial", "price": 179, "meta": "Estoque: 12"},
            ],
            "orders": [
                {"id": "o6", "customer": "Juliana Mendes", "item_name": "Jaqueta Corta-Vento Urban", "detail": "1 un. • Entrega", "amount": 249, "status": "Pago Pix"},
                {"id": "o7", "customer": "Pedro Henrique", "item_name": "Camiseta Algodão Pima Premium", "detail": "2 un. • Retirada", "amount": 238, "status": "Confirmado"},
            ],
        },
        {
            "id": "barbearia",
            "preset_key": "barbearia",
            "segment": "Beleza & Serviços",
            "image_url": "/images/hero.jpg",
            "name": "Barbearia Navalha de Ouro",
            "city": "Belo Horizonte, MG",
            "mode": "services",
            "color": "#b45309",
            "plan": "Essencial",
            "mrr": 147,
            "wa_status": "Pendente QR",
            "subtitle": "Corte, barba e clube de assinatura com agendamento em poucos segundos direto pelo WhatsApp.",
            "quick_prompts": [
                "Qual o valor do corte + barba?",
                "Tem horário hoje às 16:00?",
                "Quero fechar o combo corte + barba amanhã",
            ],
            "items": [
                {"id": "b1", "name": "Corte Masculino + Acabamento", "price": 55, "meta": "35 min"},
                {"id": "b2", "name": "Combo Corte + Barba Terapia", "price": 90, "meta": "60 min"},
                {"id": "b3", "name": "Plano Mensal Ilimitado", "price": 159, "meta": "Mensal"},
            ],
            "orders": [
                {"id": "o4", "customer": "Lucas Andrade", "item_name": "Combo Corte + Barba Terapia", "detail": "Hoje, 17:00", "amount": 90, "status": "Confirmado"},
                {"id": "o5", "customer": "Rafael Souza", "item_name": "Plano Mensal Ilimitado", "detail": "Hoje, 18:30", "amount": 159, "status": "Pago Pix"},
            ],
        },
    ]

    for p in presets:
        t = Tenant(
            id=p["id"],
            preset_key=p["preset_key"],
            name=p["name"],
            city=p["city"],
            segment=p["segment"],
            mode=p["mode"],
            color=p["color"],
            subtitle=p["subtitle"],
            image_url=p["image_url"],
            plan=p["plan"],
            mrr=p["mrr"],
            wa_status=p["wa_status"],
            active=True,
            reminders_count=18,
            hours_saved=14,
            quick_prompts=p["quick_prompts"],
        )
        db.add(t)
        db.flush()

        for item in p["items"]:
            db.add(CatalogItem(id=item["id"], tenant_id=t.id, name=item["name"], price=item["price"], meta=item["meta"], active=True))

        for order in p["orders"]:
            db.add(
                Order(
                    id=order["id"],
                    tenant_id=t.id,
                    customer=order["customer"],
                    phone="",
                    item_name=order["item_name"],
                    detail=order["detail"],
                    amount=order["amount"],
                    status=order["status"],
                )
            )

        db.add(ChatMessage(tenant_id=t.id, sender="bot", text=greeting_for(t), time_label="Agora"))

    db.commit()


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        seed_db(db)
        print("Seed AtendeJá concluído.")
    finally:
        db.close()

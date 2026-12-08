import httpx
from app.core.config import settings


async def send_whatsapp_text(to_phone: str, text: str) -> dict:
    """Envia mensagem real via WhatsApp Cloud API quando credenciais estiverem configuradas."""
    if not settings.WHATSAPP_ACCESS_TOKEN or not settings.WHATSAPP_PHONE_NUMBER_ID:
        return {"status": "simulated", "reason": "Credenciais Meta não configuradas no .env"}

    url = f"https://graph.facebook.com/v21.0/{settings.WHATSAPP_PHONE_NUMBER_ID}/messages"
    headers = {
        "Authorization": f"Bearer {settings.WHATSAPP_ACCESS_TOKEN}",
        "Content-Type": "application/json",
    }
    payload = {
        "messaging_product": "whatsapp",
        "to": to_phone,
        "type": "text",
        "text": {"body": text},
    }
    async with httpx.AsyncClient(timeout=15) as client:
        resp = await client.post(url, headers=headers, json=payload)
        resp.raise_for_status()
        return {"status": "sent", "response": resp.json()}

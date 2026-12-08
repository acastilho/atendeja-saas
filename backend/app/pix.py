def _tlv(tag: str, value: str) -> str:
    return f"{tag}{len(value):02d}{value}"


def _crc16_ccitt(payload: str) -> str:
    crc = 0xFFFF
    for ch in payload.encode("utf-8"):
        crc ^= ch << 8
        for _ in range(8):
            if crc & 0x8000:
                crc = ((crc << 1) ^ 0x1021) & 0xFFFF
            else:
                crc = (crc << 1) & 0xFFFF
    return f"{crc:04X}"


def generate_pix_brcode(
    pix_key: str,
    merchant_name: str,
    merchant_city: str,
    amount: float,
    txid: str = "ATENDEJA01",
) -> str:
    clean_name = (merchant_name or "ATENDEJA")[:25].upper()
    clean_city = (merchant_city.split(",")[0] if merchant_city else "SAO PAULO")[:15].upper()
    clean_txid = "".join(c for c in txid if c.isalnum())[:25] or "ATENDEJA01"

    merchant_account = _tlv("00", "br.gov.bcb.pix") + _tlv("01", pix_key[:77])
    payload = (
        _tlv("00", "01")
        + _tlv("26", merchant_account)
        + _tlv("52", "0000")
        + _tlv("53", "986")
        + _tlv("54", f"{amount:.2f}")
        + _tlv("58", "BR")
        + _tlv("59", clean_name)
        + _tlv("60", clean_city)
        + _tlv("62", _tlv("05", clean_txid))
        + "6304"
    )
    return payload + _crc16_ccitt(payload)

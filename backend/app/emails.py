def clean_email(raw: str) -> str:
    return "".join(raw.split()).lower()

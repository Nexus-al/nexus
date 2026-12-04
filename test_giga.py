"""Проверка GigaChat в обход Streamlit: py test_giga.py"""
import uuid
import requests
import urllib3

urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)

KEY = "MDFhMWU1OWUtMjI0OC03ODg5LTk1OTctNmZiY2I3MTVkNzYxOjA3ODQ1YTk1LWRjMzktNGUyNC05MWRmLWJmMWUzNjhhY2JlMQ=="  # та строка из secrets.toml

# 1) Получаем токен
print("1. Получаю токен...")
r = requests.post(
    "https://ngw.devices.sberbank.ru:9443/api/v2/oauth",
    headers={
        "Authorization": f"Basic {KEY}",
        "RqUID": str(uuid.uuid4()),
        "Content-Type": "application/x-www-form-urlencoded",
    },
    data="scope=GIGACHAT_API_PERS",
    timeout=30, verify=False,
)
print("   статус:", r.status_code)
if r.status_code != 200:
    print("   ответ:", r.text[:300])
    raise SystemExit(1)
token = r.json()["access_token"]
print("   OK, токен получен")

# 2) Пробуем диалог
print("2. Спрашиваю у GigaChat...")
r2 = requests.post(
    "https://gigachat.devices.sberbank.ru/api/v1/chat/completions",
    headers={"Authorization": f"Bearer {token}"},
    json={
        "model": "GigaChat",
        "messages": [{"role": "user", "content": "Скажи коротко: планка полезна?"}],
        "temperature": 0.7, "max_tokens": 100,
    },
    timeout=60, verify=False,
)
print("   статус:", r2.status_code)
if r2.status_code == 200:
    print("   ОТВЕТ:", r2.json()["choices"][0]["message"]["content"][:200])
else:
    print("   ответ:", r2.text[:300])

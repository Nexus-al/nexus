"""Быстрая проверка SMTP в обход Streamlit: py test_smtp.py"""
import smtplib
from email.mime.text import MIMEText

SENDER = "sanchezes353@yandex.ru"
APP_PASSWORD = "gxvbonlymfaitxow"  # 16 символов, без пробелов

msg = MIMEText("Тестовая проверка SMTP для Nexus Fitness.", "plain", "utf-8")
msg["Subject"] = "Тест Nexus"
msg["From"] = SENDER
msg["To"] = SENDER

try:
    with smtplib.SMTP_SSL("smtp.yandex.ru", 465, timeout=30) as server:
        server.login(SENDER, APP_PASSWORD)
        server.send_message(msg)
    print("OK: письмо отправлено, SMTP работает")
except Exception as e:
    print(f"ОШИБКА: {type(e).__name__}: {e}")

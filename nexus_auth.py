"""Nexus Fitness — вход и регистрация: Google (Streamlit Auth) или свой e-mail.

База: Supabase (Postgres). Подключение — через psycopg2,
адрес базы хранится в st.secrets["supabase"]["db_url"].
Рекомендуется Session pooler (host ...pooler.supabase.com, порт 5432) —
прямое соединение в некоторых сетях нестабильно.

Подход к соединениям: новое на каждый запрос + автоповтор до 3 раз.
Так мы переживаем внезапные обрывы канала («server closed the connection
unexpectedly»), которые случаются и с простаивающими, и с активными
соединениями. Цена — десятки миллисекунд на открытие, для наших коротких
запросов это незаметно.
"""

import hashlib
import os
import re
import secrets
import smtplib
import time
from datetime import datetime, timedelta, timezone
from email.mime.text import MIMEText

import psycopg2
import streamlit as st

_EMAIL_RE = re.compile(r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9.-]+$")

# Колонки профиля: добавляются к таблице users мягкой миграцией.
_PROFILE_COLUMNS = [
    "height", "weight", "age", "gender", "goal", "level",
    "equipment", "days_per_week", "profile_done",
]

# Время жизни кода восстановления пароля и лимит попыток его ввода.
_RESET_CODE_TTL = timedelta(minutes=15)
_RESET_MAX_ATTEMPTS = 5

# Признак «схема в этом процессе уже проверена» — одна на весь процесс.
_MIGRATED = False


def _new_conn():
    """Открывает НОВОЕ соединение на каждый запрос.

    В сетях с неустойчивым маршрутом к Supabase соединения обрываются
    внезапно — и простаивающие, и активные (симптом: «server closed the
    connection unexpectedly»). Поэтому держать одно долгоживущее соединение
    рискованно: короткая жизнь + автоповтор переживают обрывы незаметно.
    """
    try:
        url = st.secrets["supabase"]["db_url"]
    except KeyError:
        raise RuntimeError(
            "Нет секрета supabase.db_url. Добавьте его в "
            ".streamlit/secrets.toml (локально) или в Secrets приложения "
            "(на Streamlit Cloud)."
        )
    kwargs = {
        "connect_timeout": 10,
        "keepalives_idle": 30,
        "keepalives_interval": 5,
        "keepalives_count": 3,
    }
    try:
        conn = psycopg2.connect(url, **kwargs)
    except (TypeError, psycopg2.Error):
        # Старый psycopg2 без keepalive-параметров или сеть их не приняла
        conn = psycopg2.connect(url, connect_timeout=10)
    # autocommit: каждая команда фиксируется сама — не остаётся «зависших»
    # транзакций после обрыва.
    conn.autocommit = True
    try:
        # prepared statements ломают протокол с transaction-пулером (порт 6543)
        conn.prepare_threshold = None
    except Exception:
        pass
    return conn


def _ensure_schema():
    """Создаёт таблицы и колонки, если их нет. Максимум один раз за процесс.

    Флаг _MIGRATED ставится только при успехе: если миграция не прошла
    из-за обрыва сети, следующая попытка её повторит.
    """
    global _MIGRATED
    if _MIGRATED:
        return
    conn = None
    try:
        conn = _new_conn()
        with conn.cursor() as cur:
            cur.execute(
                """CREATE TABLE IF NOT EXISTS users (
                       email TEXT PRIMARY KEY,
                       name TEXT,
                       salt TEXT NOT NULL DEFAULT '',
                       password_hash TEXT NOT NULL DEFAULT ''
                   )"""
            )
            cur.execute(
                """SELECT column_name FROM information_schema.columns
                   WHERE table_name = 'users'"""
            )
            existing = {row[0] for row in cur.fetchall()}
            for col in _PROFILE_COLUMNS:
                if col not in existing:
                    cur.execute(f"ALTER TABLE users ADD COLUMN {col} TEXT")
            # Коды восстановления пароля: хеш вместо самого кода, срок жизни
            # и счётчик попыток ввода — чтобы перебором код не подобрать.
            cur.execute(
                """CREATE TABLE IF NOT EXISTS reset_codes (
                       email TEXT PRIMARY KEY,
                       code_hash TEXT NOT NULL,
                       expires_at TIMESTAMPTZ NOT NULL,
                       attempts INT NOT NULL DEFAULT 0,
                       created_at TIMESTAMPTZ NOT NULL DEFAULT now()
                   )"""
            )
        _MIGRATED = True
    except psycopg2.Error:
        # Таблицы, скорее всего, уже готовы, либо миграцию доделает
        # следующий запрос — не роняем приложение.
        pass
    finally:
        if conn is not None:
            try:
                conn.close()
            except psycopg2.Error:
                pass


def _run(sql, params=(), fetch=None):
    """Выполняет запрос на СВЕЖЕМ соединении; при обрыве — повтор до 3 раз.

    fetch: None | 'one' | 'all' | 'count'.
    Каждая попытка открывает новое соединение и закрывает его после запроса.
    Это дороже долгоживущего соединения на десятки миллисекунд, зато
    внезапный обрыв канала больше не роняет приложение. Если не сработали
    три попытки подряд — это реальная проблема сети или базы, её прятать
    нельзя: пробрасываем наверх.
    """
    _ensure_schema()
    last_err = None
    for attempt in range(3):
        conn = None
        try:
            conn = _new_conn()
            with conn.cursor() as cur:
                cur.execute(sql, params)
                if fetch == "one":
                    return cur.fetchone()
                if fetch == "all":
                    return cur.fetchall()
                if fetch == "count":
                    return cur.rowcount
                return None
        except psycopg2.OperationalError as e:
            last_err = e
            if attempt < 2:
                time.sleep(0.7)  # пауза: даём сети «прийти в себя»
        finally:
            if conn is not None:
                try:
                    conn.close()
                except psycopg2.Error:
                    pass
    raise last_err


def _hash_password(password: str, salt: str) -> str:
    """PBKDF2-SHA256, 200 000 итераций. Пароль в открытом виде нигде не хранится."""
    return hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), bytes.fromhex(salt), 200_000
    ).hex()


def _has_password(stored) -> bool:
    """Есть ли у аккаунта настоящий пароль.

    Настоящий хеш — непустая hex-строка. Всё остальное (пустая строка,
    NULL или заглушки вроде 'EMPTY', оставшиеся от старых версий и ручного
    заполнения таблицы) считается «пароля нет». Без этой нормализации
    строка 'EMPTY' выглядела бы для логики входа как настоящий пароль.
    """
    if not stored:
        return False
    return str(stored).strip().lower() not in ("empty", "null", "none")


def register(email: str, name: str, password: str):
    """Создаёт пользователя. Возвращает None при успехе или текст ошибки."""
    email = email.strip().lower()
    if not _EMAIL_RE.match(email):
        return "Похоже, это не email — проверь адрес."
    if len(password) < 6:
        return "Пароль слишком короткий — минимум 6 символов."
    if _run("SELECT 1 FROM users WHERE email=%s", (email,), fetch="one"):
        return "Пользователь с такой почтой уже зарегистрирован."
    salt = secrets.token_hex(16)
    try:
        _run(
            """INSERT INTO users (email, name, salt, password_hash)
               VALUES (%s, %s, %s, %s)""",
            (email, name.strip() or email.split("@")[0],
             salt, _hash_password(password, salt)),
        )
    except psycopg2.errors.UniqueViolation:
        # Страховка гонки: два окна одновременно. Первым всё равно победит INSERT.
        return "Пользователь с такой почтой уже зарегистрирован."
    return None


def login(email: str, password: str) -> bool:
    email = email.strip().lower()
    row = _run(
        "SELECT salt, password_hash FROM users WHERE email=%s", (email,), fetch="one"
    )
    if not row:
        return False
    salt, stored = row
    if not _has_password(stored):
        # Аккаунт есть, но пароля у него нет (создан через Google или
        # с заглушкой в базе) — сравнение всегда ложно, отсекаем явно.
        return False
    return secrets.compare_digest(_hash_password(password, salt), stored)


def account_state(email: str) -> str:
    """Состояние аккаунта по email: 'missing', 'no_password' или 'password'.

    Нужно, чтобы неудачный вход объяснялся понятно: аккаунт без пароля —
    это Google-пользователь, которому стоит войти через Google или
    задать пароль, а не «неверный пароль».
    """
    email = email.strip().lower()
    if not _EMAIL_RE.match(email):
        return "missing"
    row = _run(
        "SELECT salt, password_hash FROM users WHERE email=%s", (email,), fetch="one"
    )
    if not row:
        return "missing"
    return "password" if _has_password(row[1]) else "no_password"


def set_password(email: str, password: str):
    """Задаёт пароль аккаунту, у которого пароля ещё нет.

    Например, Google-пользователь хочет входить и без Google.
    Возвращает None при успехе или текст ошибки.

    Предохранитель: UPDATE срабатывает только если у аккаунта нет
    настоящего пароля (пустая строка, NULL или заглушка 'EMPTY'),
    поэтому задать пароль поверх существующего невозможно.
    """
    email = email.strip().lower()
    if not _EMAIL_RE.match(email):
        return "Похоже, это не email — проверь адрес."
    if len(password) < 6:
        return "Пароль слишком короткий — минимум 6 символов."
    new_salt = secrets.token_hex(16)
    updated = _run(
        """UPDATE users SET salt=%s, password_hash=%s
           WHERE email=%s
             AND (password_hash IS NULL
                  OR password_hash = ''
                  OR LOWER(TRIM(password_hash)) IN ('empty', 'null', 'none'))""",
        (new_salt, _hash_password(password, new_salt), email),
        fetch="count",
    )
    if not updated:
        return ("У этого аккаунта уже есть пароль. Если вы забыли его — "
                "воспользуйтесь восстановлением пароля ниже.")
    return None


# ---------- Восстановление пароля ----------

def smtp_configured() -> bool:
    """Восстановление работает, если в secrets заполнен блок [smtp]."""
    try:
        s = st.secrets["smtp"]
        return bool(s.get("host") and s.get("sender") and s.get("app_password"))
    except Exception:
        return False


def _send_email(to: str, subject: str, body: str):
    """Отправляет письмо через SMTP из secrets. Бросает исключение при сбое.

    Порт 465 — SSL сразу (Яндекс), порт 587 — STARTTLS (Gmail).
    """
    cfg = st.secrets["smtp"]
    msg = MIMEText(body, "plain", "utf-8")
    msg["Subject"] = subject
    msg["From"] = cfg["sender"]
    msg["To"] = to
    if int(cfg.get("port", 587)) == 465:
        with smtplib.SMTP_SSL(cfg["host"], 465, timeout=30) as server:
            server.login(cfg["sender"], cfg["app_password"])
            server.send_message(msg)
    else:
        with smtplib.SMTP(cfg["host"], 587, timeout=30) as server:
            server.starttls()
            server.login(cfg["sender"], cfg["app_password"])
            server.send_message(msg)


def send_reset_code(email: str):
    """Отправляет код восстановления на почту. None при успехе, текст при ошибке.

    Код хранится в базе только в виде SHA-256 хеша: перебрать 6 цифр по хешу
    нельзя, а 5 попыток ввода отсекают подбор через саму форму.
    """
    email = email.strip().lower()
    if not _EMAIL_RE.match(email):
        return "Похоже, это не email — проверь адрес."
    state = account_state(email)
    if state == "missing":
        return "Аккаунт с такой почтой не найден. Проверьте адрес или зарегистрируйтесь."
    if state == "no_password":
        return ("У этого аккаунта нет пароля — он создан через Google. "
                "Просто войдите через Google или задайте пароль в секции "
                "«Задать пароль» выше.")
    # Заодно чистим просроченные коды других пользователей — таблица не растёт
    _run("DELETE FROM reset_codes WHERE expires_at < now()")
    # Защита от спама: не чаще одного письма в минуту на адрес
    prev = _run(
        "SELECT created_at FROM reset_codes WHERE email=%s", (email,), fetch="one"
    )
    if prev and datetime.now(timezone.utc) - prev[0] < timedelta(seconds=60):
        return "Код уже отправлен недавно. Подождите минуту и попробуйте снова."
    code = f"{secrets.randbelow(1_000_000):06d}"
    _run(
        """INSERT INTO reset_codes (email, code_hash, expires_at, attempts, created_at)
           VALUES (%s, %s, %s, 0, now())
           ON CONFLICT (email) DO UPDATE
               SET code_hash = EXCLUDED.code_hash,
                   expires_at = EXCLUDED.expires_at,
                   attempts = 0,
                   created_at = EXCLUDED.created_at""",
        (email, hashlib.sha256(code.encode()).hexdigest(),
         datetime.now(timezone.utc) + _RESET_CODE_TTL),
    )
    try:
        _send_email(
            email,
            "Nexus Fitness: код для сброса пароля",
            f"Код для сброса пароля: {code}\n\n"
            f"Он действует 15 минут и работает только один раз.\n"
            f"Если вы не запрашивали сброс — просто проигнорируйте это письмо.",
        )
    except Exception as e:
        # Показываем причину прямо в интерфейсе: 535 — неверный пароль
        # приложения, timeout — блокировка порта, и т. п. Без этого
        # диагностика SMTP превращается в гадание.
        return (f"Не удалось отправить письмо. Причина: "
                f"{type(e).__name__}: {e}. Проверьте настройки [smtp] в secrets.")
    return None


def reset_password(email: str, code: str, new_password: str):
    """Проверяет код восстановления и задаёт новый пароль.

    Возвращает None при успехе или текст ошибки.
    """
    email = email.strip().lower()
    if not _EMAIL_RE.match(email):
        return "Похоже, это не email — проверь адрес."
    if len(new_password) < 6:
        return "Новый пароль слишком короткий — минимум 6 символов."
    code = (code or "").strip()
    if not code:
        return "Введите код из письма."
    row = _run(
        "SELECT code_hash, expires_at, attempts FROM reset_codes WHERE email=%s",
        (email,), fetch="one",
    )
    if not row:
        return "Код не запрашивался или уже использован. Запросите новый."
    code_hash, expires_at, attempts = row
    if expires_at and expires_at < datetime.now(timezone.utc):
        _run("DELETE FROM reset_codes WHERE email=%s", (email,))
        return "Код устарел. Запросите новый."
    if attempts >= _RESET_MAX_ATTEMPTS:
        _run("DELETE FROM reset_codes WHERE email=%s", (email,))
        return "Слишком много неверных попыток. Запросите новый код."
    if not secrets.compare_digest(
        hashlib.sha256(code.encode()).hexdigest(), code_hash
    ):
        _run("UPDATE reset_codes SET attempts = attempts + 1 WHERE email=%s", (email,))
        return f"Неверный код. Осталось попыток: {_RESET_MAX_ATTEMPTS - attempts - 1}."
    # Код верный: обновляем пароль со свежей солью и убираем код совсем
    new_salt = secrets.token_hex(16)
    _run(
        "UPDATE users SET salt=%s, password_hash=%s WHERE email=%s",
        (new_salt, _hash_password(new_password, new_salt), email),
    )
    _run("DELETE FROM reset_codes WHERE email=%s", (email,))
    return None


def change_password(email: str, old_password: str, new_password: str):
    """Меняет пароль аккаунта, у которого пароль уже есть.

    Требует знания текущего пароля — это защита от смены пароля
    посторонним, оставшимся у открытого экрана.
    Возвращает None при успехе или текст ошибки.
    """
    email = email.strip().lower()
    if not _EMAIL_RE.match(email):
        return "Похоже, это не email — проверь адрес."
    if len(new_password) < 6:
        return "Новый пароль слишком короткий — минимум 6 символов."
    row = _run(
        "SELECT salt, password_hash FROM users WHERE email=%s", (email,), fetch="one"
    )
    if not row:
        return "Аккаунт не найден."
    salt, stored = row
    if not _has_password(stored):
        return ("У вашего аккаунта нет пароля — он создан через Google. "
                "Задайте пароль без указания текущего.")
    if not secrets.compare_digest(_hash_password(old_password, salt), stored):
        return "Текущий пароль неверный."
    # Новая соль — обязательная практика: повторное использование соли
    # снижает стойкость хеша при утечке старого.
    new_salt = secrets.token_hex(16)
    _run(
        "UPDATE users SET salt=%s, password_hash=%s WHERE email=%s",
        (new_salt, _hash_password(new_password, new_salt), email),
    )
    return None


def change_password_section(user: dict) -> None:
    """Секция смены/задания пароля в профиле залогиненного пользователя.

    Для аккаунтов с паролем требует текущий пароль, для Google-аккаунтов
    без пароля — просто задаёт новый: личность уже подтверждена Google.
    """
    email = user["email"]
    state = account_state(email)
    if state == "missing":
        # Теоретически невозможно (пользователь залогинен), но лучше перебдеть
        return
    with st.expander("🔒 Пароль для входа без Google"):
        if state == "no_password":
            st.caption(
                "У вашего аккаунта пока нет пароля — вы входите через Google. "
                "Задайте пароль, чтобы иметь возможность входить и без него."
            )
            with st.form("set_password_logged_form"):
                new_pass = st.text_input("Новый пароль (минимум 6 символов)",
                                         type="password", key="cpl1")
                new_pass2 = st.text_input("Повторите пароль",
                                          type="password", key="cpl2")
                ok = st.form_submit_button("Задать пароль",
                                           use_container_width=True)
            if ok:
                if new_pass != new_pass2:
                    st.error("Пароли не совпадают.")
                else:
                    err = set_password(email, new_pass)
                    if err:
                        st.error(err)
                    else:
                        st.success(
                            "Пароль задан! Теперь можно входить и по email, "
                            "и через Google."
                        )
        else:
            with st.form("change_password_form"):
                old_pass = st.text_input("Текущий пароль",
                                         type="password", key="cpo")
                new_pass = st.text_input("Новый пароль (минимум 6 символов)",
                                         type="password", key="cp1")
                new_pass2 = st.text_input("Повторите новый пароль",
                                          type="password", key="cp2")
                ok = st.form_submit_button("Сменить пароль",
                                           use_container_width=True)
            if ok:
                if new_pass != new_pass2:
                    st.error("Новые пароли не совпадают.")
                elif new_pass == old_pass:
                    st.error("Новый пароль совпадает с текущим — в этом нет смысла.")
                else:
                    err = change_password(email, old_pass, new_pass)
                    if err:
                        st.error(err)
                    else:
                        st.success(
                            "Пароль изменён! Со следующего входа используйте новый."
                        )


# ---------- Профиль пользователя ----------

def ensure_user_row(email: str, name: str) -> None:
    """Для Google-пользователей создаём строку в users, если её нет.

    Без неё save_profile() при онбординге сделает UPDATE «в пустоту»,
    и экран настройки профиля будет показываться бесконечно.
    salt и password_hash пустые: войти по паролю с этим email нельзя,
    что корректно — такой пользователь ходит только через Google.
    Если строка уже есть (email-регистрация или миграция из users.db),
    ничего не перезаписываем — это один аккаунт с двумя способами входа.
    """
    email = email.strip().lower()
    if _run("SELECT 1 FROM users WHERE email=%s", (email,), fetch="one"):
        return
    _run(
        """INSERT INTO users (email, name, salt, password_hash)
           VALUES (%s, %s, '', '')
           ON CONFLICT (email) DO NOTHING""",
        (email, name),
    )


def is_profile_complete(email: str) -> bool:
    """True, если пользователь уже заполнил профиль."""
    row = _run(
        "SELECT profile_done FROM users WHERE email=%s",
        (email.strip().lower(),),
        fetch="one",
    )
    return bool(row and row[0] == "1")


def save_profile(email: str, height: int, weight: float, age: int,
                 gender: str, goal: str, level: str,
                 equipment: str = "", days_per_week: int = 0):
    """Сохраняет параметры профиля и помечает, что он заполнен.

    equipment и days_per_week необязательны: старые вызовы (онбординг,
    старые версии app.py) работают как раньше — эти поля просто не меняются.
    """
    email = email.strip().lower()
    if equipment:
        _run("UPDATE users SET equipment=%s WHERE email=%s", (equipment, email))
    if days_per_week:
        _run("UPDATE users SET days_per_week=%s WHERE email=%s",
             (str(days_per_week), email))
    _run(
        """UPDATE users SET height=%s, weight=%s, age=%s, gender=%s,
                             goal=%s, level=%s, profile_done='1'
           WHERE email=%s""",
        (str(height), str(weight), str(age), gender, goal, level, email),
    )


def get_profile(email: str) -> dict:
    """Возвращает данные профиля (или пустой словарь, если пользователя нет).

    equipment и days_per_week могут быть None у старых пользователей —
    app.py сам решает, что делать с пустыми значениями.
    """
    row = _run(
        """SELECT name, height, weight, age, gender, goal, level,
                  equipment, days_per_week
           FROM users WHERE email=%s""",
        (email.strip().lower(),),
        fetch="one",
    )
    if not row:
        return {}
    keys = ["name", "height", "weight", "age", "gender", "goal", "level",
            "equipment", "days_per_week"]
    return dict(zip(keys, row))


# ---------- Вход через Google ----------

def google_configured() -> bool:
    """Google-вход настроен, если в secrets заполнен [auth.google]."""
    try:
        g = st.secrets["auth"]["google"]
        return bool(g.get("client_id") and g.get("client_secret"))
    except Exception:
        return False


def google_available() -> bool:
    """Вход через Google возможен: настроены secrets И установлена authlib."""
    if not google_configured():
        return False
    try:
        import authlib  # noqa: F401
        return True
    except ImportError:
        return False


# ---------- Сессия ----------

def current_user():
    """Текущий пользователь: сначала Google, затем свой e-mail из сессии."""
    # 1) Google через Streamlit Auth
    try:
        if st.user.is_logged_in:
            email = str(st.user.email or "").lower()
            if email:
                return {"email": email, "name": st.user.name or email}
    except Exception:
        pass
    # 2) свой e-mail
    if st.session_state.get("auth_user"):
        return st.session_state["auth_user"]
    return None


def logout_button():
    if st.button("🚪 Выйти", use_container_width=True):
        st.session_state["auth_user"] = None
        # st.logout() делает редирект сам — не оборачиваем в try/except,
        # чтобы не «проглотить» переход и не сломать выход из Google-сессии
        if hasattr(st, "logout"):
            st.logout()
        st.rerun()


# ---------- Экраны ----------

def _show_header():
    """Шапка экрана входа: логотип, если он есть, иначе эмодзи-запаска."""
    logo_path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "nexus_logo.png")
    if os.path.exists(logo_path):
        col_logo, col_title = st.columns([1, 4])
        with col_logo:
            st.image(logo_path, width=72)
        with col_title:
            st.markdown("## Nexus Fitness")
    else:
        st.markdown("## 💪 Nexus Fitness")


def _finish_login(email: str) -> None:
    """Записывает пользователя в сессию и перерисовывает страницу.

    Общая точка входа для всех способов входа (форма, Google, задание
    пароля, восстановление) — чтобы нигде не расползалась логика сессии.
    """
    row = _run(
        "SELECT name FROM users WHERE email=%s",
        (email.strip().lower(),),
        fetch="one",
    )
    st.session_state["auth_user"] = {
        "email": email.strip().lower(),
        "name": row[0] if row else "Атлет",
    }
    st.rerun()


def _reset_password_block():
    """Блок «Забыли пароль?»: письмо с кодом → ввод кода + новый пароль → вход."""
    with st.expander("🔑 Забыли пароль? Восстановление по почте"):
        if not smtp_configured():
            st.caption(
                "Восстановление ещё не настроено: добавьте блок [smtp] в secrets "
                "(пароль приложения Яндекс- или Gmail-почты). Пока можно войти "
                "через Google или задать пароль в секции выше."
            )
            return
        with st.form("reset_send_form"):
            rs_email = st.text_input("Email", key="rs_email")
            ok3 = st.form_submit_button("Отправить код на почту",
                                        use_container_width=True)
        if ok3:
            err = send_reset_code(rs_email)
            if err:
                st.error(err)
            else:
                st.session_state["reset_email"] = rs_email.strip().lower()
                st.success(
                    "Код отправлен на почту. Проверьте входящие "
                    "(а если его нет — папку «Спам»)."
                )
        reset_for = st.session_state.get("reset_email")
        if reset_for:
            st.caption(f"Ожидаем код для {reset_for}")
            with st.form("reset_confirm_form"):
                code_in = st.text_input("Код из письма (6 цифр)")
                npw = st.text_input("Новый пароль (минимум 6 символов)",
                                    type="password", key="rp1")
                npw2 = st.text_input("Повторите пароль",
                                     type="password", key="rp2")
                ok4 = st.form_submit_button("Сменить пароль и войти",
                                            use_container_width=True)
            if ok4:
                if npw != npw2:
                    st.error("Пароли не совпадают.")
                else:
                    err = reset_password(reset_for, code_in, npw)
                    if err:
                        st.error(err)
                    else:
                        st.session_state.pop("reset_email", None)
                        # Автоматический вход после успешного сброса
                        _finish_login(reset_for)


def auth_screen():
    """Экран входа/регистрации. Показывается, когда пользователь не залогинен."""
    _show_header()
    st.caption("Войдите, чтобы сохранить свой профиль, план и прогресс")

    tab_login, tab_reg = st.tabs(["Вход", "Регистрация"])

    with tab_login:
        with st.form("login_form"):
            email = st.text_input("Email")
            password = st.text_input("Пароль", type="password")
            ok = st.form_submit_button("Войти", use_container_width=True)
        if ok:
            if login(email, password):
                _finish_login(email)
            else:
                # Объясняем неудачу честно: аккаунт без пароля — это
                # Google-аккаунт, а не «неверный пароль»
                state = account_state(email)
                if state == "no_password":
                    st.warning(
                        "У этого аккаунта нет пароля — он создан через Google. "
                        "Войдите через Google или задайте пароль в секции ниже, "
                        "чтобы входить и без Google."
                    )
                else:
                    st.error("Неверный email или пароль.")

        st.divider()
        # Секция «задать пароль» живёт ПОСТОЯННО и не зависит от session_state:
        # редирект Google-входа стирает сессию, но эта форма обязана пережить
        # его. После сохранения пароля — автоматический вход в приложение.
        with st.expander("🔐 Аккаунт создан через Google? Задайте пароль для входа без Google"):
            with st.form("set_password_form"):
                sp_email = st.text_input("Ваша почта (та же, что в Google)",
                                         key="sp_email")
                new_pass = st.text_input("Новый пароль (минимум 6 символов)",
                                         type="password", key="np1")
                new_pass2 = st.text_input("Повторите пароль",
                                          type="password", key="np2")
                ok2 = st.form_submit_button("Сохранить пароль и войти",
                                            use_container_width=True)
            if ok2:
                if new_pass != new_pass2:
                    st.error("Пароли не совпадают.")
                else:
                    err = set_password(sp_email, new_pass)
                    if err:
                        st.error(err)
                    else:
                        # Автоматический вход сразу после задания пароля —
                        # не заставляем пользователя нажимать «Войти» ещё раз
                        _finish_login(sp_email)

        st.divider()
        _reset_password_block()

    with tab_reg:
        with st.form("reg_form"):
            r_email = st.text_input("Email", key="reg_email")
            r_name = st.text_input("Имя", key="reg_name", placeholder="Как к вам обращаться")
            r_pass = st.text_input("Пароль (минимум 6 символов)", type="password", key="reg_pass")
            ok = st.form_submit_button("Создать аккаунт", use_container_width=True)
        if ok:
            err = register(r_email, r_name, r_pass)
            if err:
                st.error(err)
            else:
                st.session_state["auth_user"] = {
                    "email": r_email.strip().lower(),
                    "name": r_name.strip() or r_email.split("@")[0],
                }
                st.rerun()

    st.divider()

    if google_available():
        st.caption("Или войдите через Google:")
        # st.login() сам выполняет редирект — вызываем напрямую, без try/except
        if st.button("🔵 Продолжить с Google", use_container_width=True):
            st.login("google")
    elif google_configured():
        # Секреты настроены, но библиотека не установлена — говорим прямо,
        # а не прячем кнопку молча
        st.caption("Или войдите через Google:")
        st.button("🔵 Продолжить с Google", use_container_width=True, disabled=True)
        st.error(
            "Для входа через Google нужна библиотека authlib. "
            "Добавьте строку `authlib` в requirements.txt и перезапустите приложение."
        )
    # если секретов нет вовсе — блок Google не показываем (email-вход работает)


def profile_setup_screen(user: dict):
    """Экран настройки профиля после регистрации или первого входа."""
    _show_header()

    st.markdown(
        """
        **Nexus Fitness** — твой персональный ИИ-тренер: он подберёт тренировки
        и питание под твои цели, уровень и инвентарь, который есть под рукой.
        """
    )
    st.caption(
        "Чтобы план был точным с первого дня, ответьте на несколько простых вопросов ниже. "
        "Это займёт меньше минуты."
    )

    st.title("👋 Настроим ваш профиль")
    st.markdown("Пара минут — и ИИ-тренер подберёт план именно под вас:")
    st.markdown(
        """
- **Рост и вес** — чтобы рассчитать норму калорий и безопасную нагрузку.
- **Возраст** — от него зависит интенсивность тренировок и восстановление.
- **Цель** — похудение, набор массы или поддержание формы: от этого зависит план.
- **Уровень подготовки** — чтобы первые тренировки были по силам, а не «на износ».
        """
    )
    st.caption("💬 Не переживайте — всё это можно будет изменить в любой момент во вкладке **«Профиль»**.")

    with st.form("profile_setup"):
        col1, col2 = st.columns(2)
        with col1:
            height = st.number_input("Рост, см", min_value=120, max_value=230, value=175)
            age = st.number_input("Возраст", min_value=12, max_value=100, value=30)
        with col2:
            weight = st.number_input("Вес, кг", min_value=30.0, max_value=300.0, value=75.0, step=0.5)
            gender = st.radio("Пол", ["Мужской", "Женский"], horizontal=True)
        goal = st.selectbox(
            "Ваша цель",
            ["Похудеть", "Набрать мышечную массу", "Поддерживать форму", "Повысить выносливость"],
            help="ИИ-тренер составит план именно под эту цель",
        )
        level = st.select_slider(
            "Уровень подготовки",
            options=["Новичок", "Средний", "Продвинутый"],
            help="Честно! Иначе план будет либо скучным, либо слишком тяжёлым 🙂",
        )
        st.caption(
            "💡 Все параметры можно позже изменить в разделе «Профиль». "
            "План и рекомендации автоматически подстроятся под новые данные."
        )
        ok = st.form_submit_button("Начать тренировки 💪", use_container_width=True)

    if ok:
        save_profile(
            user["email"], int(height), float(weight), int(age),
            gender, goal, level,
        )
        # Флаг для app.py: онбординг пройден, чтобы не спрашивать базу повторно.
        st.session_state["profile_complete"] = True
        # Флаг для app.py: после перезапуска на стартовом экране показать
        # приветственное обучение «что здесь есть» — ровно один раз
        st.session_state["show_welcome"] = True
        st.rerun()

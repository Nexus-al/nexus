"""Nexus Fitness — вход и регистрация: Google (Streamlit Auth) или свой e-mail."""

import hashlib
import os
import re
import secrets
import sqlite3

import streamlit as st

DB_PATH = "users.db"

_EMAIL_RE = re.compile(r"^[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9.-]+$")

# Колонки профиля: добавляются к таблице users мягкой миграцией.
# equipment и days_per_week — то, что нужно для плана тренировок
# (неделя и инвентарь): теперь база хранит профиль целиком.
_PROFILE_COLUMNS = [
    "height", "weight", "age", "gender", "goal", "level",
    "equipment", "days_per_week", "profile_done",
]


def _db():
    conn = sqlite3.connect(DB_PATH)
    conn.execute(
        """CREATE TABLE IF NOT EXISTS users (
               email TEXT PRIMARY KEY,
               name TEXT,
               salt TEXT,
               password_hash TEXT
           )"""
    )
    # мягкая миграция: добавляем колонки профиля, если их ещё нет
    for col in _PROFILE_COLUMNS:
        try:
            conn.execute(f"ALTER TABLE users ADD COLUMN {col} TEXT")
        except sqlite3.OperationalError:
            pass  # колонка уже существует
    return conn


def _hash_password(password: str, salt: str) -> str:
    """PBKDF2-SHA256, 200 000 итераций. Пароль в открытом виде нигде не хранится."""
    return hashlib.pbkdf2_hmac(
        "sha256", password.encode("utf-8"), bytes.fromhex(salt), 200_000
    ).hex()


def register(email: str, name: str, password: str):
    """Создаёт пользователя. Возвращает None при успехе или текст ошибки."""
    email = email.strip().lower()
    if not _EMAIL_RE.match(email):
        return "Похоже, это не email — проверь адрес."
    if len(password) < 6:
        return "Пароль слишком короткий — минимум 6 символов."
    conn = _db()
    if conn.execute("SELECT 1 FROM users WHERE email=?", (email,)).fetchone():
        conn.close()
        return "Пользователь с такой почтой уже зарегистрирован."
    salt = secrets.token_hex(16)
    # Явно перечисляем колонки: у таблицы после миграции их больше четырёх
    conn.execute(
        "INSERT INTO users (email, name, salt, password_hash) VALUES (?, ?, ?, ?)",
        (email, name.strip() or email.split("@")[0], salt, _hash_password(password, salt)),
    )
    conn.commit()
    conn.close()
    return None


def login(email: str, password: str) -> bool:
    email = email.strip().lower()
    conn = _db()
    row = conn.execute(
        "SELECT salt, password_hash FROM users WHERE email=?", (email,)
    ).fetchone()
    conn.close()
    if not row:
        return False
    salt, stored = row
    return secrets.compare_digest(_hash_password(password, salt), stored)


# ---------- Профиль пользователя ----------

def is_profile_complete(email: str) -> bool:
    """True, если пользователь уже заполнил профиль."""
    conn = _db()
    row = conn.execute(
        "SELECT profile_done FROM users WHERE email=?", (email.strip().lower(),)
    ).fetchone()
    conn.close()
    return bool(row and row[0] == "1")


def save_profile(email: str, height: int, weight: float, age: int,
                 gender: str, goal: str, level: str,
                 equipment: str = "", days_per_week: int = 0):
    """Сохраняет параметры профиля и помечает, что он заполнен.

    equipment и days_per_week необязательны: старые вызовы (онбординг,
    старые версии app.py) работают как раньше — эти поля просто не меняются.
    """
    conn = _db()
    if equipment:
        conn.execute("UPDATE users SET equipment=? WHERE email=?",
                     (equipment, email.strip().lower()))
    if days_per_week:
        conn.execute("UPDATE users SET days_per_week=? WHERE email=?",
                     (str(days_per_week), email.strip().lower()))
    conn.execute(
        """UPDATE users SET height=?, weight=?, age=?, gender=?,
                             goal=?, level=?, profile_done='1'
           WHERE email=?""",
        (str(height), str(weight), str(age), gender, goal, level,
         email.strip().lower()),
    )
    conn.commit()
    conn.close()


def get_profile(email: str) -> dict:
    """Возвращает данные профиля (или пустой словарь, если пользователя нет).

    equipment и days_per_week могут быть None у старых пользователей —
    app.py сам решает, что делать с пустыми значениями.
    """
    conn = _db()
    row = conn.execute(
        """SELECT name, height, weight, age, gender, goal, level,
                  equipment, days_per_week
           FROM users WHERE email=?""",
        (email.strip().lower(),),
    ).fetchone()
    conn.close()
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
                conn = _db()
                row = conn.execute(
                    "SELECT name FROM users WHERE email=?", (email.strip().lower(),)
                ).fetchone()
                conn.close()
                st.session_state["auth_user"] = {
                    "email": email.strip().lower(),
                    "name": row[0] if row else "Атлет",
                }
                st.rerun()
            else:
                st.error("Неверный email или пароль.")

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

    # Приветственное описание: коротко, что за приложение и зачем нужен профиль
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
        # 👇 Вариант 1: подсказка перед кнопкой сохранения 👇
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
        # Флаг для app.py: после перезапуска на стартовом экране показать
        # приветственное обучение «что здесь есть» — ровно один раз
        st.session_state["show_welcome"] = True
        st.rerun()

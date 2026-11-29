"""Nexus Fitness — интерфейс на Streamlit. Запуск: streamlit run app.py"""

import json
import os
import re
import shutil
import time
from datetime import datetime

import pandas as pd
import streamlit as st
import streamlit.components.v1 as components

from nexus_core import (MALE, FEMALE, GOALS, LEVELS, EQUIPMENT,
                        Profile, bmi, bmi_category, calories, macros,
                        weekly_plan, meal_plan)
from nexus_ai import chat_tab
from nexus_auth import (auth_screen, current_user, logout_button,
                        is_profile_complete, profile_setup_screen,
                        get_profile, save_profile as save_profile_db)

# Файлы по умолчанию — после входа заменяются на персональные
PROFILE_FILE = "profile.json"
WORKOUTS_FILE = "workouts.json"
PROGRESS_FILE = "progress.json"

st.set_page_config(page_title="Nexus Fitness", page_icon="nexus_logo.png", layout="wide")

# ---------- Состояние интерфейса ----------
if "page" not in st.session_state:
    st.session_state["page"] = "ai"          # стартовый экран — ИИ-тренер
if "menu_open" not in st.session_state:
    st.session_state["menu_open"] = False    # панель по умолчанию закрыта

# ---------- Авторизация ----------
user = current_user()
if user is None:
    auth_screen()
    st.stop()

SAFE_EMAIL = re.sub(r"[^a-z0-9_.@-]", "_", user["email"].lower())
PROFILE_FILE = f"profile_{SAFE_EMAIL}.json"
WORKOUTS_FILE = f"workouts_{SAFE_EMAIL}.json"
PROGRESS_FILE = f"progress_{SAFE_EMAIL}.json"


def _migrate_old_files():
    """Первый вход: старые общие файлы переезжают этому пользователю."""
    for old, new in (("profile.json", PROFILE_FILE),
                     ("workouts.json", WORKOUTS_FILE),
                     ("progress.json", PROGRESS_FILE)):
        if os.path.exists(old) and not os.path.exists(new):
            try:
                shutil.copy(old, new)
            except Exception:
                pass


_migrate_old_files()


def _ensure_user_row():
    """Для Google-пользователей создаём строку в users.db, если её нет.

    Без неё save_profile() при онбординге сделает UPDATE «в пустоту»,
    и экран настройки профиля будет показываться бесконечно.
    salt и password_hash пустые: войти по паролю с этим email нельзя,
    что корректно — такой пользователь ходит только через Google.
    """
    from nexus_auth import _db
    conn = _db()
    exists = conn.execute(
        "SELECT 1 FROM users WHERE email=?", (user["email"],)
    ).fetchone()
    if not exists:
        conn.execute(
            "INSERT OR IGNORE INTO users (email, name, salt, password_hash) VALUES (?, ?, '', '')",
            (user["email"], user["name"]),
        )
        conn.commit()
    conn.close()


_ensure_user_row()

# ---------- Онбординг: настройка профиля после входа ----------
# Пропускают экран те, кто уже заполнял профиль в базе,
# и «старые» пользователи с перенесённым profile.json.
if not (is_profile_complete(user["email"]) or os.path.exists(PROFILE_FILE)):
    profile_setup_screen(user)
    st.stop()


def _match(value: str, options, default):
    """Подбирает значение из набора nexus_core, похожее на сохранённое в базе.

    Нужен потому, что формулировки целей/уровней в онбординге и в nexus_core
    могут немного различаться — а невалидное значение сломало бы расчёты.
    """
    v = (value or "").strip().lower()
    for opt in options:
        o = str(opt).strip().lower()
        if v == o or v in o or o in v:
            return opt
    return default


def load_profile() -> Profile:
    if os.path.exists(PROFILE_FILE):
        try:
            with open(PROFILE_FILE, encoding="utf-8") as f:
                return Profile(**json.load(f))
        except Exception:
            pass
    # JSON ещё нет (онбординг только что пройден) — собираем профиль из базы
    data = get_profile(user["email"])
    p_new = Profile(name=(data.get("name") or user["name"]))
    if data:
        try:
            if data.get("height"):
                p_new.height = int(float(data["height"]))
        except Exception:
            pass
        try:
            if data.get("weight"):
                p_new.weight = float(data["weight"])
        except Exception:
            pass
        try:
            if data.get("age"):
                p_new.age = int(float(data["age"]))
        except Exception:
            pass
        g = (data.get("gender") or "").strip().lower()
        p_new.sex = FEMALE if "жен" in g else MALE
        p_new.goal = _match(data.get("goal"), GOALS, p_new.goal)
        p_new.level = _match(data.get("level"), LEVELS, p_new.level)
        # Инвентарь и недельная нагрузка появились в базе недавно:
        # у старых пользователей там None — тогда остаются значения по умолчанию
        try:
            if data.get("equipment"):
                p_new.equipment = _match(data["equipment"], EQUIPMENT, p_new.equipment)
        except Exception:
            pass
        try:
            if data.get("days_per_week"):
                dpw = int(float(data["days_per_week"]))
                if 1 <= dpw <= 7:
                    p_new.days_per_week = dpw
        except Exception:
            pass
    save_profile(p_new)
    return p_new


def save_profile(p: Profile) -> None:
    with open(PROFILE_FILE, "w", encoding="utf-8") as f:
        json.dump(p.__dict__, f, ensure_ascii=False, indent=2)


def load_plan():
    if os.path.exists(WORKOUTS_FILE):
        try:
            with open(WORKOUTS_FILE, encoding="utf-8") as f:
                plan = json.load(f)
        except Exception:
            return None
        # План с английскими названиями остался от версии с датасетом — пересобираем
        try:
            first_day = next(iter(plan.values()))
            if not first_day or any(str(ex.get("name", "")).isascii() for ex in first_day):
                return None
        except Exception:
            return None
        return plan
    return None


def save_plan(plan):
    with open(WORKOUTS_FILE, "w", encoding="utf-8") as f:
        json.dump(plan, f, ensure_ascii=False, indent=2)


def load_progress():
    if os.path.exists(PROGRESS_FILE):
        try:
            with open(PROGRESS_FILE, encoding="utf-8") as f:
                return set(json.load(f))
        except Exception:
            pass
    return set()


def save_progress(completed):
    with open(PROGRESS_FILE, "w", encoding="utf-8") as f:
        json.dump(list(completed), f, ensure_ascii=False)


p = load_profile()

# Прогресс сбрасываем при смене пользователя в рамках одной сессии
if st.session_state.get("completed_for") != SAFE_EMAIL:
    st.session_state["completed_exercises"] = load_progress()
    st.session_state["completed_for"] = SAFE_EMAIL


# ---------- CSS: плавно выдвижная панель на 75% экрана ----------
# Состояние панели задаёт Python (transform в CSS), затемнение — чисто визуальный
# слой без pointer-events: он ничего не перехватывает. Закрытие по клику «мимо
# панели» делает JavaScript: любой клик вне панели при открытой панели её закрывает.
def _inject_css(menu_open: bool) -> None:
    transform = "translateX(0)" if menu_open else "translateX(-100%)"
    css = (
        "<style>"
        'section[data-testid="stSidebar"]{width:75vw !important;min-width:75vw !important;'
        'max-width:75vw !important;position:fixed !important;top:0 !important;left:0 !important;'
        'height:100vh !important;z-index:100000 !important;'
        f'transform:{transform} !important;'
        'transition:transform 0.35s cubic-bezier(0.4,0,0.2,1) !important;'
        'box-shadow:8px 0 40px rgba(0,0,0,0.25);}'
        'section[data-testid="stSidebar"] + div{margin-left:0 !important;}'
        'section[data-testid="stSidebar"] ~ div{margin-left:0 !important;}'
        'div[data-testid="stMain"]{margin-left:0 !important;}'
        '[data-testid="stSidebarCollapseButton"],[data-testid="stSidebarCollapsedControl"]'
        '{display:none !important;}'
        '.nexus-overlay{position:fixed;top:0;left:0;width:100vw;height:100vh;'
        'background:rgba(0,0,0,0.4);z-index:99999;opacity:0;'
        'transition:opacity 0.35s ease;pointer-events:none;}'
        "</style>"
        # Невидимый маркер: JavaScript по нему понимает, открыта панель или закрыта
        f'<div id="nexus-panel-state" data-open="{1 if menu_open else 0}" style="display:none"></div>'
    )
    st.markdown(css, unsafe_allow_html=True)


_MENU_SCRIPT = """
<script>
(function() {
    var doc = window.parent.document;
    // Скрипт должен выполниться ровно один раз: документ живёт постоянно,
    // а его обработчики переживают любые перерисовки Streamlit.
    if (window.__nexusMenuBound) return;
    window.__nexusMenuBound = true;

    function ensureBurger() {
        var b = doc.getElementById('nexus-burger');
        if (b) return b;
        b = doc.createElement('div');
        b.id = 'nexus-burger';
        b.textContent = '☰';
        b.setAttribute('style', [
            'position:fixed','top:12px','left:12px','width:44px','height:44px',
            'border-radius:999px','background:#1f2430',
            'border:1px solid rgba(255,255,255,0.15)',
            'box-shadow:0 2px 10px rgba(0,0,0,0.25)',
            'display:flex','align-items:center','justify-content:center',
            'font-size:20px','line-height:1','cursor:pointer',
            'color:#ffffff','user-select:none','pointer-events:auto','z-index:2147483000'
        ].join(';'));
        doc.body.appendChild(b);
        return b;
    }

    function findMenuButton() {
        var btns = doc.querySelectorAll('button');
        for (var i = 0; i < btns.length; i++) {
            var t = btns[i].textContent || '';
            if (t.indexOf('☰') !== -1) return btns[i];
        }
        return null;
    }

    function toggleMenu() {
        var btn = findMenuButton();
        if (btn) { btn.click(); return; }
        // Кнопка ещё не отрисовалась — пробуем ещё несколько раз
        var tries = 0;
        var iv = setInterval(function() {
            tries++;
            var b = findMenuButton();
            if (b) { clearInterval(iv); b.click(); }
            else if (tries > 25) clearInterval(iv);
        }, 100);
    }

    function isOpen() {
        var marker = doc.getElementById('nexus-panel-state');
        if (marker) return marker.getAttribute('data-open') === '1';
        // Резервная проверка: вычисленный transform панели
        var sb = doc.querySelector('section[data-testid="stSidebar"]');
        if (!sb) return false;
        try {
            return new DOMMatrix(getComputedStyle(sb).transform).m41 === 0;
        } catch (err) {
            return false;
        }
    }

    function ensureOverlay() {
        var ov = doc.querySelector('.nexus-overlay');
        if (!ov) {
            ov = doc.createElement('div');
            ov.className = 'nexus-overlay';
            ov.style.opacity = '0';
            doc.body.appendChild(ov);
            requestAnimationFrame(function() { ov.style.opacity = '1'; });
        } else if (ov._closing) {
            // Пользователь успел снова открыть панель до конца анимации закрытия
            ov._closing = false;
            if (ov._t) { clearTimeout(ov._t); ov._t = null; }
            ov.style.opacity = '1';
        }
        return ov;
    }

    function closeOverlay() {
        var ov = doc.querySelector('.nexus-overlay');
        if (ov && !ov._closing) {
            ov._closing = true;
            ov.style.opacity = '0';
            ov._t = setTimeout(function() {
                if (ov.parentNode) ov.parentNode.removeChild(ov);
            }, 400);
        }
    }

    function sync() {
        ensureBurger();
        if (isOpen()) {
            ensureOverlay();
        } else {
            closeOverlay();
        }
        var btn = findMenuButton();
        if (!btn) return;
        var col = btn.closest('div[data-testid="stColumn"]');
        if (col && col.style.visibility !== 'hidden') {
            col.style.visibility = 'hidden';
        }
    }

    // Один обработчик на весь документ:
    // - клик по гамбургеру — переключает панель;
    // - любой другой клик при открытой панели и вне самой панели — закрывает её.
    // Затемнение чисто визуальное (pointer-events:none), клики сквозь него
    // доходят до страницы, и логика закрытия от него не зависит совсем.
    doc.addEventListener('click', function(e) {
        var t = e.target;
        if (t && (t.id === 'nexus-burger' || (t.closest && t.closest('#nexus-burger')))) {
            toggleMenu();
            return;
        }
        if (!isOpen()) return;
        if (!t || !t.closest) return;
        if (t.closest('section[data-testid="stSidebar"]')) return;
        toggleMenu();
    }, true);

    // Следим за перерисовками: обновляем затемнение и прячем оригинальную кнопку.
    var obs = new MutationObserver(sync);
    obs.observe(doc.body, {childList: true, subtree: true});
    sync();
})();
</script>
"""


def _mount_menu_script() -> None:
    components.html(_MENU_SCRIPT, height=0)


_inject_css(st.session_state["menu_open"])
_mount_menu_script()

# ---------- Кнопка-гамбургер в левом верхнем углу ----------
# Оригинал рендерим, но прячем скриптом; видимая кнопка — плавающий гамбургер.
col_btn, col_rest = st.columns([0.06, 0.94])
with col_btn:
    if st.button("☰", key="menu_btn"):
        st.session_state["menu_open"] = not st.session_state["menu_open"]
        st.rerun()

# ---------- Навигация ----------
NAV = [
    ("ai",       "🤖 ИИ-тренер"),
    ("workouts", "🏋️ Тренировки"),
    ("nutrition", "🥗 Питание"),
    ("progress", "📈 Прогресс"),
    ("profile",  "👤 Профиль"),
    ("help",     "❓ Помощь"),
]

# Содержимое панели рисуем ВСЕГДА: при закрытой панели она уехана за левый край
# экрана (translateX(-100%)) и не видна, зато элемент панели не пересоздаётся
# при закрытии — анимация работает плавно на всех вкладках.
with st.sidebar:
    st.markdown("### Nexus Fitness")
    st.caption(f"{user['name']} · {user['email']}")
    logout_button()
    st.divider()
    for key, label in NAV:
        if st.button(label, key=f"nav_{key}", use_container_width=True):
            st.session_state["page"] = key
            st.session_state["menu_open"] = False
            st.rerun()

page = st.session_state["page"]

# ---------- Стартовый экран: ИИ-тренер на весь экран ----------
if page == "ai":
    h = datetime.now().hour
    if h < 5:
        hello = "Доброй ночи"
    elif h < 12:
        hello = "Доброе утро"
    elif h < 18:
        hello = "Добрый день"
    else:
        hello = "Добрый вечер"
    first_name = user["name"].split()[0]

    st.markdown(
        f"""
        <div style="text-align:center; margin-top: 8vh;">
            <h1 style="font-weight: 700; margin-bottom: 0.2em;">{hello}, {first_name}!</h1>
            <p style="font-size: 1.1rem; opacity: 0.7;">
                Чем займёмся сегодня — тренировка, питание или пара вопросов?
            </p>
        </div>
        """,
        unsafe_allow_html=True,
    )

    # Приветственное обучение: показывается один раз — сразу после онбординга.
    # pop() стирает флаг, поэтому при переходах между вкладками блок не повторяется.
    if st.session_state.pop("show_welcome", False):
        st.subheader("🧭 Коротко о том, что здесь есть")
        with st.expander("🤖 ИИ-тренер (вы сейчас здесь)"):
            st.write(
                "Твой персональный тренер. Спроси: «Как заменить отжимания?», "
                "«Что съесть после тренировки?» или «Составь план на 30 минут». "
                "Он учитывает твою цель, уровень и инвентарь."
            )
        with st.expander("🏋️ Тренировки"):
            st.write(
                "Готовый недельный план под твои параметры. Ставь галочки напротив "
                "выполненных упражнений — прогресс сохраняется. Кнопка «Пересобрать план» "
                "даст новый вариант."
            )
        with st.expander("🥗 Питание"):
            st.write(
                "Суточная норма калорий и макронутриентов (белки/жиры/углеводы) "
                "и примерное меню на день."
            )
        with st.expander("📈 Прогресс"):
            st.write(
                "График динамики веса и ИМТ. Добавь замер: дата + вес → «Записать замер»."
            )
        with st.expander("👤 Профиль"):
            st.write(
                "Здесь меняются параметры: рост, вес, цель, уровень, инвентарь. "
                "После изменений нажми «Сохранить профиль» — план пересчитается."
            )
        st.caption("💡 Совет: выдвижная панель открывается кнопкой ☰ в левом верхнем углу. "
                   "Подробная инструкция всегда живёт во вкладке «Помощь».")

    chat_tab(p)

# ---------- Страница «Тренировки» ----------
elif page == "workouts":
    st.subheader(f"План недели: {p.goal}, {p.level.lower()}")
    st.caption(f"Целевая нагрузка: {p.days_per_week} тренировки в неделю · инвентарь: {p.equipment.lower()}")

    plan = load_plan()
    if plan is None:
        plan = weekly_plan(p)
        save_plan(plan)

    if st.button("🔄 Пересобрать план", use_container_width=True):
        plan = weekly_plan(p)
        save_plan(plan)
        st.rerun()

    for day, exercises in plan.items():
        with st.expander(f"📅 {day}", expanded=(day == list(plan)[0])):
            total = len(exercises)

            for ex in exercises:
                name = ex["name"]
                sets_txt = f"{ex['sets']} подхода × {ex['reps']} повторений, отдых {ex['rest']}"
                checked = st.checkbox(
                    f"**{name}** — {sets_txt}",
                    key=f"chk_{day}_{name}",
                    value=name in st.session_state["completed_exercises"],
                )
                if checked:
                    st.session_state["completed_exercises"].add(name)
                else:
                    st.session_state["completed_exercises"].discard(name)

            done = sum(1 for ex in exercises if ex["name"] in st.session_state["completed_exercises"])
            st.progress(done / total, text=f"Выполнено {done} из {total}")

    save_progress(st.session_state["completed_exercises"])

    with st.expander("⏱️ Таймер отдыха"):
        if st.button("Отдых 60 секунд", use_container_width=True):
            bar = st.progress(0)
            for i in range(60):
                bar.progress((i + 1) / 60, text=f"Осталось {60 - i} с")
                time.sleep(1)
            st.success("Отдых закончен — вперёд!")

# ---------- Страница «Питание» ----------
elif page == "nutrition":
    kcal = calories(p)
    st.subheader(f"Цель: {kcal} ккал в день")
    m = macros(p, kcal)
    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Калории", f"{kcal}")
    c2.metric("Белки", f"{m['белки']} г")
    c3.metric("Жиры", f"{m['жиры']} г")
    c4.metric("Углеводы", f"{m['углеводы']} г")
    st.bar_chart(pd.DataFrame({"ккал": {"Белки": m["белки"] * 4,
                                        "Жиры": m["жиры"] * 9,
                                        "Углеводы": m["углеводы"] * 4}}))
    st.subheader("Примерное меню на день")
    for meal, dish in meal_plan(p).items():
        st.markdown(f"**{meal}:** {dish}")

# ---------- Страница «Прогресс» ----------
elif page == "progress":
    bmi_v = bmi(p)
    st.subheader("Динамика веса")
    if p.weight_history:
        df = pd.DataFrame(p.weight_history, columns=["Дата", "Вес"])
        df = df.set_index("Дата")
        st.line_chart(df)
        first, last = df["Вес"].iloc[0], df["Вес"].iloc[-1]
        diff = last - first
        arrow = "📈" if diff > 0 else "📉" if diff < 0 else "➡️"
        st.metric("Изменение", f"{diff:+.1f} кг", f"{arrow}")
    else:
        st.info("Пока нет замеров — добавьте первый ниже")
    col1, col2 = st.columns([2, 1])
    d = col1.text_input("Дата (дд.мм.гггг)", datetime.now().strftime("%d.%m.%Y"))
    w = col2.number_input("Вес, кг", 35.0, 200.0, p.weight, 0.5)
    if st.button("Записать замер"):
        p.weight_history = p.weight_history + [(d, w)]
        save_profile(p)
        st.rerun()
    st.subheader("ИМТ")
    st.metric("ИМТ", f"{bmi_v:.1f}", bmi_category(bmi_v))

# ---------- Страница «Профиль» ----------
elif page == "profile":
    st.subheader("Ваш профиль")
    p.name = st.text_input("Имя", p.name or "Атлет")
    p.sex = st.radio("Пол", [MALE, FEMALE], index=[MALE, FEMALE].index(p.sex))
    p.age = st.slider("Возраст", 14, 90, p.age)
    p.height = st.slider("Рост, см", 130, 220, p.height)
    p.weight = st.slider("Вес, кг", 35.0, 200.0, p.weight, 0.5)
    p.goal = st.select_slider("Цель", GOALS, value=_match(p.goal, GOALS, GOALS[0]))
    p.level = st.select_slider("Уровень", LEVELS, value=_match(p.level, LEVELS, LEVELS[0]))
    p.days_per_week = st.select_slider("Тренировок в неделю", list(range(2, 6)), value=min(p.days_per_week, 5))
    p.equipment = st.select_slider("Инвентарь", EQUIPMENT, value=_match(p.equipment, EQUIPMENT, EQUIPMENT[0]))
    if st.button("💾 Сохранить профиль", use_container_width=True):
        save_profile(p)
        # Дублируем все параметры в базу в формате онбординга,
        # чтобы данные JSON и users.db совпадали один в один
        try:
            gender_txt = "Мужской" if p.sex == MALE else "Женский"
            save_profile_db(user["email"], p.height, p.weight, p.age,
                            gender_txt, p.goal, p.level,
                            equipment=p.equipment, days_per_week=p.days_per_week)
        except Exception:
            pass
        st.success("Профиль сохранён")
    bmi_v = bmi(p)
    st.metric("ИМТ", f"{bmi_v:.1f}", bmi_category(bmi_v))

# ---------- Страница «Помощь» ----------
elif page == "help":
    st.subheader("🧭 Твой навигатор по Nexus Fitness")
    st.caption("Коротко и по делу: что умеет каждая вкладка и как извлечь максимум.")

    st.markdown("### 🤖 ИИ-тренер — твой персональный советчик")
    st.write(
        "Задай любой вопрос про тренировки или питание — тренер сразу даст совет "
        "под твои параметры. Хочешь заменить упражнение? Нужна идея на 20 минут? "
        "Просто скажи — он всё подстроит под твой уровень и инвентарь."
    )

    st.markdown("### 🏋️ Тренировки — готовый план на неделю")
    st.write(
        "Здесь — твой персональный недельный план: дни, упражнения, подходы и повторения. "
        "Ставь галочки напротив выполненных — прогресс сохраняется автоматически. "
        "Если план не нравится, жми «Пересобрать план» — получишь новый вариант."
    )

    st.markdown("### 🥗 Питание — твоя норма и меню на день")
    st.write(
        "Система считает твою норму калорий и макронутриентов (белки, жиры, углеводы) "
        "на основе роста, веса, возраста и цели. Ниже — примерное меню: бери идеи "
        "или адаптируй под свои продукты."
    )

    st.markdown("### 📈 Прогресс — динамика и ИМТ")
    st.write(
        "Следи за динамикой веса на графике и смотри свой ИМТ. Чтобы добавить замер, "
        "укажи дату и вес, затем нажми «Записать замер». Чем чаще фиксируешь — тем точнее "
        "картина прогресса."
    )

    st.markdown("### 👤 Профиль — твои параметры и настройки")
    st.write(
        "Меняй имя, пол, возраст, рост, вес, цель, уровень, количество тренировок в неделю "
        "и инвентарь. После правок обязательно нажми «Сохранить профиль» — иначе "
        "изменения не применятся, а план останется прежним."
    )

    st.divider()
    st.info(
        "ℹ️ Лайфхак: панель меню открывается кнопкой ☰ в левом верхнем углу. "
        "Закрывается простым кликом мимо панели — удобно переключаться между вкладками."
    )

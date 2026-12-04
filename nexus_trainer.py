"""Nexus Fitness — ИИ-тренер: план тренировок, питание и комментарии GigaChat.

Два слоя:
1. Правила (всегда работают без сети): калории по Миффлину — Сан Жеору,
   БЖУ по цели, недельный план упражнений под уровень и инвентарь.
   План детерминирован (seed = email): у одного пользователя он стабилен
   от открытия к открытию, у разных — различается.
2. GigaChat (опционально): персональный комментарий к плану. Если API
   недоступен, секция просто не показывается — приложение не зависит от него.

Профиль читается через nexus_auth.get_profile() (пустые поля допустимы —
используются значения по умолчанию).
"""

import hashlib
import random
from datetime import datetime

import streamlit as st

# ---------- Справочники ----------

# Уровень инвентаря: 0 — ничего, 1 — гантели, 2 — полный зал.
# В план попадают упражнения, чей tier не выше инвентаря пользователя.
_EQUIPMENT_TIERS = {"": 0, "без инвентаря": 0, "гантели": 1, "полный зал": 2}

_LEVEL_SETS = {"Новичок": (2, 3), "Средний": (3, 3), "Продвинутый": (3, 4)}

# Упражнения: (название, группа, минимальный tier инвентаря).
_LIBRARY = [
    # Push (грудь, плечи, трицепс)
    ("Отжимания", "push", 0),
    ("Отжимания с широкой постановкой рук", "push", 0),
    ("Pike-отжимания на плечи", "push", 0),
    ("Жим гантелей лёжа", "push", 1),
    ("Жим гантелей сидя", "push", 1),
    ("Разведение гантелей в стороны", "push", 1),
    ("Жим штанги лёжа", "push", 2),
    ("Отжимания на брусьях", "push", 2),
    # Pull (спина, бицепс)
    ("Тяга в наклоне без веса / «супермен»", "pull", 0),
    ("Подтягивания на турнике", "pull", 0),
    ("Тяга гантели в наклоне", "pull", 1),
    ("Сгибания рук с гантелями", "pull", 1),
    ("Тяга верхнего блока", "pull", 2),
    ("Тяга штанги в наклоне", "pull", 2),
    # Legs
    ("Приседания", "legs", 0),
    ("Выпады", "legs", 0),
    ("Ягодичный мостик", "legs", 0),
    ("Приседания с гантелями", "legs", 1),
    ("Румынская тяга с гантелями", "legs", 1),
    ("Приседания со штангой", "legs", 2),
    ("Жим ногами в тренажёре", "legs", 2),
    # Core
    ("Планка", "core", 0),
    ("Скручивания", "core", 0),
    ("Подъёмы ног лёжа", "core", 0),
    ("Боковая планка", "core", 0),
    # Fullbody / кардио
    ("Бёрпи", "cardio", 0),
    ("Джампинг-джек", "cardio", 0),
    ("Бег на месте / скакалка", "cardio", 0),
    ("Гребной тренажёр", "cardio", 2),
]

_DAY_TITLES = {
    "push": "Push: грудь, плечи, трицепс",
    "pull": "Pull: спина, бицепс",
    "legs": "Ноги и ягодицы",
    "core": "Кор и общая выносливость",
    "fullbody": "Всё тело",
}

_GOAL_REPS = {
    "Похудеть": "12–15",
    "Набрать мышечную массу": "8–12",
    "Поддерживать форму": "10–12",
    "Повысить выносливость": "15–20",
}

_GOAL_REST = {
    "Похудеть": "45–60 сек",
    "Набрать мышечную массу": "90 сек",
    "Поддерживать форму": "60–75 сек",
    "Повысить выносливость": "30–45 сек",
}


def _eq_tier(equipment) -> int:
    text = (equipment or "").strip().lower()
    for key, tier in _EQUIPMENT_TIERS.items():
        if key and key in text:
            return tier
    return 0


def _pool(group: str, tier: int):
    return [name for name, g, t in _LIBRARY if g == group and t <= tier]


# ---------- Расчёты питания ----------

def _num(value, default):
    try:
        v = float(value)
        return v if v > 0 else default
    except (TypeError, ValueError):
        return default


def calc_bmr(profile: dict) -> float:
    """Формула Миффлина — Сан Жеора. Пустые поля профиля заменяются средними."""
    weight = _num(profile.get("weight"), 75)
    height = _num(profile.get("height"), 175)
    age = _num(profile.get("age"), 30)
    base = 10 * weight + 6.25 * height - 5 * age
    return base + (5 if profile.get("gender") == "Мужской" else -161)


def calc_tdee(bmr: float, days_per_week) -> float:
    days = _num(days_per_week, 3)
    if days <= 1:
        k = 1.2
    elif days <= 3:
        k = 1.375
    elif days <= 5:
        k = 1.55
    else:
        k = 1.725
    return bmr * k


def calorie_target(profile: dict) -> dict:
    """Целевые калории и БЖУ. Возвращает словарь для страницы «Питание»."""
    bmr = calc_bmr(profile)
    tdee = calc_tdee(bmr, profile.get("days_per_week"))
    goal = profile.get("goal") or "Поддерживать форму"
    if goal == "Похудеть":
        kcal = tdee * 0.80          # дефицит 20% — безопасный темп ~0,5 кг/нед
    elif goal == "Набрать мышечную массу":
        kcal = tdee * 1.15          # профицит 15% — набор без лишнего жира
    else:
        kcal = tdee
    weight = _num(profile.get("weight"), 75)
    protein_per_kg = 2.2 if goal == "Похудеть" else 2.0
    protein = weight * protein_per_kg
    fat = weight * (0.9 if goal == "Похудеть" else 1.0)
    carbs = max((kcal - protein * 4 - fat * 9) / 4, 50)  # минимум 50 г углеводов
    water = weight * 33  # мл в день, ориентир 30–35 мл/кг
    return {
        "bmr": round(bmr), "tdee": round(tdee), "kcal": round(kcal / 10) * 10,
        "protein": round(protein), "fat": round(fat),
        "carbs": round(carbs / 5) * 5, "goal": goal, "water_ml": round(water, -2),
    }


# ---------- План тренировок ----------

def build_week_plan(profile: dict) -> list:
    """Недельный план: список дней с упражнениями.

    Сплит зависит от days_per_week, повторения — от цели, подходы — от уровня.
    Seed от email делает план стабильным для пользователя.
    """
    tier = _eq_tier(profile.get("equipment"))
    level = profile.get("level") or "Новичок"
    goal = profile.get("goal") or "Поддерживать форму"
    days_n = int(_num(profile.get("days_per_week"), 3))
    days_n = max(1, min(days_n, 6))

    min_sets, max_sets = _LEVEL_SETS.get(level, (3, 3))
    rng = random.Random(hashlib.sha256(
        (str(profile.get("email", "")).lower() + goal + str(days_n) + level).encode()
    ).hexdigest())

    if goal == "Повысить выносливость":
        split = ["fullbody"] * days_n
    elif days_n <= 2:
        split = ["fullbody"] * days_n
    elif days_n == 3:
        split = ["push", "legs", "pull"]
    elif days_n == 4:
        split = ["push", "legs", "pull", "core"]
    elif days_n == 5:
        split = ["push", "legs", "pull", "push", "legs"]
    else:
        split = ["push", "legs", "pull", "push", "legs", "pull"]

    plan = []
    for i, focus in enumerate(split, start=1):
        if focus == "fullbody":
            groups = ["legs", "push", "pull", "core"]
            count = 5 if level != "Новичок" else 4
        elif focus == "push":
            groups = ["push", "push", "push"]
            count = 4 if level != "Новичок" else 3
        elif focus == "pull":
            groups = ["pull", "pull", "core"]
            count = 4 if level != "Новичок" else 3
        else:  # legs
            groups = ["legs", "legs", "core"]
            count = 4 if level != "Новичок" else 3

        # Кардио добавляем в конец дня при похудении и выносливости
        if goal in ("Похудеть", "Повысить выносливость"):
            groups = groups + ["cardio"]

        exercises, used = [], set()
        for group in groups:
            options = [n for n in _pool(group, tier) if n not in used]
            if not options:
                options = _pool(group, tier)
            if options:
                pick = rng.choice(options)
                used.add(pick)
                exercises.append({
                    "name": pick, "group": group,
                    "sets": rng.randint(min_sets, max_sets),
                    "reps": _GOAL_REPS.get(goal, "10–12"),
                    "rest": _GOAL_REST.get(goal, "60 сек"),
                })

        plan.append({
            "day": f"День {i}",
            "title": _DAY_TITLES.get(focus, "Тренировка"),
            "exercises": exercises,
        })
    return plan


def plan_table(plan: list):
    """Рисует план в Streamlit по дням (вызывать внутри страницы)."""
    for day in plan:
        with st.expander(f"🗓 {day['day']} — {day['title']}"):
            for ex in day["exercises"]:
                st.markdown(
                    f"**{ex['name']}** — {ex['sets']} × {ex['reps']} "
                    f"(отдых {ex['rest']})"
                )


# ---------- GigaChat (опционально) ----------

def ai_available() -> bool:
    try:
        return bool(st.secrets.get("GIGA_AUTH_KEY"))
    except Exception:
        return False


@st.cache_resource(ttl=3300)
def _giga_token():
    """Токен GigaChat живёт ~30 минут — кэшируем на 55 минут с запасом.

    ВАЖНО: у GigaChat сертификаты российского удостоверяющего центра,
    которые не входят в стандартные хранилища, поэтому verify=False.
    Это стандартная практика для GigaChat API; на сервере можно установить
    сертификат Минцифры и вернуть verify=True.
    """
    import uuid
    import requests
    import urllib3
    urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
    r = requests.post(
        "https://ngw.devices.sberbank.ru:9443/api/v2/oauth",
        headers={
            "Authorization": f"Basic {st.secrets['GIGA_AUTH_KEY']}",
            "RqUID": str(uuid.uuid4()),
            "Content-Type": "application/x-www-form-urlencoded",
        },
        data="scope=GIGACHAT_API_PERS",
        timeout=30, verify=False,
    )
    r.raise_for_status()
    return r.json()["access_token"]


def ai_comment(profile: dict, plan: list) -> str | None:
    """Короткий персональный комментарий ИИ к плану. None, если не получилось."""
    if not ai_available():
        return None
    import requests
    import urllib3
    urllib3.disable_warnings(urllib3.exceptions.InsecureRequestWarning)
    try:
        token = _giga_token()
        goal = profile.get("goal") or "Поддерживать форму"
        level = profile.get("level") or "Новичок"
        days = int(_num(profile.get("days_per_week"), 3))
        prompt = (
            f"Ты дружелюбный фитнес-тренер. Пользователь: цель «{goal}», "
            f"уровень «{level}», {days} тренировки в неделю. "
            f"Дай 3 коротких совета (по одному предложению) на первую неделю: "
            f"на что обратить внимание, чтобы не бросить и не получить травму. "
            f"Без приветствий и вступлений, сразу советы списком."
        )
        r = requests.post(
            "https://gigachat.devices.sberbank.ru/api/v1/chat/completions",
            headers={"Authorization": f"Bearer {token}"},
            json={
                "model": "GigaChat",
                "messages": [{"role": "user", "content": prompt}],
                "temperature": 0.7, "max_tokens": 300,
            },
            timeout=60, verify=False,
        )
        r.raise_for_status()
        return r.json()["choices"][0]["message"]["content"].strip()
    except Exception as e:
        # ИИ — приятный бонус, а не критичный путь. Причину сбоя пишем
        # в терминал Streamlit: без неё отладка превращается в гадание.
        print(f"[nexus_trainer] ai_comment failed: {type(e).__name__}: {e}")
        return None


# ---------- Страницы приложения ----------

def training_page(profile: dict):
    """Страница «Тренировки». profile — результат nexus_auth.get_profile()."""
    st.title("🏋️ Твой план тренировок")
    if not profile:
        st.warning("Сначала заполни профиль — план строится под твои параметры.")
        return
    st.caption(
        f"Цель: **{profile.get('goal') or '—'}** · Уровень: "
        f"**{profile.get('level') or '—'}** · "
        f"Инвентарь: **{profile.get('equipment') or 'не указан'}** · "
        f"{int(_num(profile.get('days_per_week'), 3))} тренировки в неделю"
    )
    plan = build_week_plan(profile)
    plan_table(plan)
    st.caption(
        "💡 Разминка 5–7 минут перед каждой тренировкой. Если упражнение даётся "
        "слишком легко — добавь подход. Слишком тяжело — уменьши."
    )
    if ai_available():
        with st.expander("🤖 Комментарий ИИ-тренера"):
            if st.button("Получить советы", key="ai_advice_btn"):
                with st.spinner("ИИ-тренер думает…"):
                    comment = ai_comment(profile, plan)
                if comment:
                    st.markdown(comment)
                else:
                    st.info("ИИ сейчас недоступен — план и так готов к работе.")


def nutrition_page(profile: dict):
    """Страница «Питание»: калории, БЖУ, вода."""
    st.title("🍎 Твоё питание")
    if not profile:
        st.warning("Сначала заполни профиль — нормы считаются под твои параметры.")
        return
    n = calorie_target(profile)
    c1, c2, c3 = st.columns(3)
    c1.metric("Калории в день", f"{n['kcal']} ккал")
    c2.metric("Белки", f"{n['protein']} г")
    c3.metric("Жиры", f"{n['fat']} г")
    c4, c5, _ = st.columns(3)
    c4.metric("Углеводы", f"{n['carbs']} г")
    c5.metric("Вода", f"~{n['water_ml']} мл")
    st.divider()
    st.markdown(
        f"**Как это устроено.** Базовый обмен — {n['bmr']} ккал, с учётом "
        f"тренировок — {n['tdee']} ккал. Цель «{n['goal']}» даёт "
        f"{'дефицит 20%' if n['goal'] == 'Похудеть' else 'профицит 15%' if n['goal'] == 'Набрать мышечную массу' else 'поддержание'}. "
        f"Белок считается от веса тела, остальное добирается углеводами."
    )
    st.caption(
        "📉 Питание — это привычки, а не диеты: начни с одного изменения "
        "(например, белок в каждый приём пищи) и держи его 2 недели."
    )

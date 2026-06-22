"""Turkey Explorer backend - FastAPI + MongoDB."""
from fastapi import FastAPI, APIRouter, HTTPException, Header, Request
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
import os
import logging
from pathlib import Path
from pydantic import BaseModel, Field, EmailStr
from typing import List, Optional
import uuid
from datetime import datetime, timezone, timedelta
import bcrypt
import jwt
import httpx
from emergentintegrations.llm.chat import LlmChat, UserMessage

ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / '.env')

JWT_SECRET = os.environ.get('JWT_SECRET', 'turkey-explorer-dev-secret-please-change')
JWT_ALG = 'HS256'
JWT_EXP_DAYS = 30

mongo_url = os.environ['MONGO_URL']
client = AsyncIOMotorClient(mongo_url)
db = client[os.environ['DB_NAME']]

app = FastAPI(title="Turkey Explorer API")
api_router = APIRouter(prefix="/api")

logger = logging.getLogger("turkey-explorer")
logging.basicConfig(level=logging.INFO, format='%(asctime)s %(levelname)s %(name)s: %(message)s')


# ---------- Models ----------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str
    name: str

class LoginIn(BaseModel):
    email: EmailStr
    password: str

class GoogleSessionIn(BaseModel):
    session_token: str

class ReviewIn(BaseModel):
    place_id: str
    rating: int
    comment: str
    images: Optional[List[str]] = None  # base64-encoded images
    source_lang: Optional[str] = None  # 'en' | 'tr' | 'bg' | 'ru'

class FavoriteIn(BaseModel):
    place_id: str

class SuggestPlaceIn(BaseModel):
    name: str
    category: str  # attraction | hotel | restaurant
    city: str
    description: str
    latitude: float
    longitude: float
    image: Optional[str] = None  # base64 or URL
    tips: Optional[str] = None
    price_level: Optional[str] = None
    source_lang: Optional[str] = None  # 'en' | 'tr' | 'bg' | 'ru'

ADMIN_EMAILS = {e.strip().lower() for e in os.environ.get("ADMIN_EMAILS", "").split(",") if e.strip()}


# ---------- Auth helpers ----------
def make_jwt(user_id: str) -> str:
    payload = {
        "sub": user_id,
        "exp": datetime.now(timezone.utc) + timedelta(days=JWT_EXP_DAYS),
        "iat": datetime.now(timezone.utc),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALG)


async def get_user_from_token(authorization: Optional[str]) -> Optional[dict]:
    if not authorization or not authorization.lower().startswith("bearer "):
        return None
    token = authorization.split(" ", 1)[1].strip()
    # Try JWT first
    try:
        payload = jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALG])
        user_id = payload.get("sub")
        if user_id:
            user = await db.users.find_one({"user_id": user_id}, {"_id": 0, "password_hash": 0})
            if user:
                return user
    except Exception:
        pass
    # Try session_token (Emergent Google)
    session = await db.user_sessions.find_one({"session_token": token}, {"_id": 0})
    if not session:
        return None
    expires_at = session.get("expires_at")
    if expires_at:
        if expires_at.tzinfo is None:
            expires_at = expires_at.replace(tzinfo=timezone.utc)
        if expires_at < datetime.now(timezone.utc):
            return None
    user = await db.users.find_one({"user_id": session["user_id"]}, {"_id": 0, "password_hash": 0})
    return user


async def require_user(authorization: Optional[str]) -> dict:
    user = await get_user_from_token(authorization)
    if not user:
        raise HTTPException(status_code=401, detail="Not authenticated")
    return user


# ---------- Auth routes ----------
@api_router.post("/auth/register")
async def register(body: RegisterIn):
    email = body.email.lower().strip()
    existing = await db.users.find_one({"email": email}, {"_id": 0})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = f"user_{uuid.uuid4().hex[:12]}"
    password_hash = bcrypt.hashpw(body.password.encode(), bcrypt.gensalt()).decode()
    user_doc = {
        "user_id": user_id,
        "email": email,
        "name": body.name,
        "picture": None,
        "password_hash": password_hash,
        "auth_provider": "email",
        "created_at": datetime.now(timezone.utc),
    }
    await db.users.insert_one(user_doc)
    token = make_jwt(user_id)
    return {"token": token, "user": {"user_id": user_id, "email": email, "name": body.name, "picture": None}}


@api_router.post("/auth/login")
async def login(body: LoginIn):
    email = body.email.lower().strip()
    user = await db.users.find_one({"email": email})
    if not user or not user.get("password_hash"):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    if not bcrypt.checkpw(body.password.encode(), user["password_hash"].encode()):
        raise HTTPException(status_code=401, detail="Invalid credentials")
    token = make_jwt(user["user_id"])
    return {
        "token": token,
        "user": {
            "user_id": user["user_id"],
            "email": user["email"],
            "name": user.get("name"),
            "picture": user.get("picture"),
        },
    }


@api_router.post("/auth/google-session")
async def google_session(body: GoogleSessionIn):
    """Exchange Emergent session_token for our session record."""
    async with httpx.AsyncClient(timeout=15) as hc:
        try:
            resp = await hc.get(
                "https://demobackend.emergentagent.com/auth/v1/env/oauth/session-data",
                headers={"X-Session-ID": body.session_token},
            )
        except Exception as e:
            raise HTTPException(status_code=502, detail=f"Auth provider error: {e}")
    if resp.status_code != 200:
        raise HTTPException(status_code=401, detail="Invalid session_token")
    data = resp.json()
    email = data["email"].lower().strip()
    existing = await db.users.find_one({"email": email})
    if existing:
        user_id = existing["user_id"]
        await db.users.update_one(
            {"user_id": user_id},
            {"$set": {"name": data.get("name"), "picture": data.get("picture")}},
        )
    else:
        user_id = f"user_{uuid.uuid4().hex[:12]}"
        await db.users.insert_one({
            "user_id": user_id,
            "email": email,
            "name": data.get("name"),
            "picture": data.get("picture"),
            "auth_provider": "google",
            "created_at": datetime.now(timezone.utc),
        })
    await db.user_sessions.insert_one({
        "session_token": data["session_token"],
        "user_id": user_id,
        "created_at": datetime.now(timezone.utc),
        "expires_at": datetime.now(timezone.utc) + timedelta(days=7),
    })
    return {
        "token": data["session_token"],
        "user": {"user_id": user_id, "email": email, "name": data.get("name"), "picture": data.get("picture")},
    }


@api_router.get("/auth/me")
async def auth_me(authorization: Optional[str] = Header(None)):
    user = await require_user(authorization)
    user["is_admin"] = _is_admin(user)
    return user


@api_router.post("/auth/logout")
async def logout(authorization: Optional[str] = Header(None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        await db.user_sessions.delete_one({"session_token": token})
    return {"ok": True}


# ---------- Places ----------
@api_router.get("/places")
async def list_places(category: Optional[str] = None, city: Optional[str] = None):
    q: dict = {"$or": [{"status": {"$exists": False}}, {"status": "approved"}]}
    if category and category != "all":
        q["category"] = category
    if city:
        q["city"] = city
    items = await db.places.find(q, {"_id": 0}).to_list(500)
    return items


@api_router.post("/places/suggest")
async def suggest_place(body: SuggestPlaceIn, authorization: Optional[str] = Header(None)):
    user = await require_user(authorization)
    if body.category not in {"attraction", "hotel", "restaurant"}:
        raise HTTPException(status_code=400, detail="Invalid category")
    src = body.source_lang if body.source_lang in LANG_NAMES else "en"
    # Auto-translate description/tips/city into the other 3 languages
    targets = [l for l in LANG_NAMES.keys() if l != src]
    translations: dict = {src: {"description": body.description, "city": body.city, "tips": body.tips or ""}}
    for tgt in targets:
        translations[tgt] = {
            "description": await _translate_text(body.description, tgt) or body.description,
            "city": await _translate_text(body.city, tgt) or body.city,
            "tips": await _translate_text(body.tips, tgt) if body.tips else "",
        }
    place_id = f"p_user_{uuid.uuid4().hex[:10]}"
    doc = {
        "place_id": place_id,
        "name": body.name.strip(),
        "category": body.category,
        "city": body.city.strip(),
        "description": body.description.strip(),
        "latitude": body.latitude,
        "longitude": body.longitude,
        "image": body.image or "https://images.unsplash.com/photo-1545158539-1709fed12bcf?crop=entropy&cs=srgb&fm=jpg&w=940",
        "tips": body.tips,
        "price_level": body.price_level,
        "translations": translations,
        "source_lang": src,
        "status": "pending",
        "suggested_by": user["user_id"],
        "suggested_by_name": user.get("name") or "Anonymous",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.places.insert_one(doc.copy())
    doc.pop("_id", None)
    return doc


@api_router.get("/places/mine")
async def my_suggestions(authorization: Optional[str] = Header(None)):
    user = await require_user(authorization)
    items = await db.places.find(
        {"suggested_by": user["user_id"]}, {"_id": 0}
    ).to_list(200)
    return items


def _is_admin(user: dict) -> bool:
    return (user.get("email") or "").lower() in ADMIN_EMAILS


@api_router.get("/admin/suggestions")
async def admin_list_suggestions(authorization: Optional[str] = Header(None)):
    user = await require_user(authorization)
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    items = await db.places.find({"status": "pending"}, {"_id": 0}).to_list(200)
    return items


@api_router.post("/admin/places/{place_id}/approve")
async def admin_approve(place_id: str, authorization: Optional[str] = Header(None)):
    user = await require_user(authorization)
    if not _is_admin(user):
        raise HTTPException(status_code=403, detail="Admin only")
    res = await db.places.update_one({"place_id": place_id}, {"$set": {"status": "approved"}})
    if res.matched_count == 0:
        raise HTTPException(status_code=404, detail="Place not found")
    return {"ok": True}


@api_router.get("/places/{place_id}")
async def get_place(place_id: str):
    place = await db.places.find_one({"place_id": place_id}, {"_id": 0})
    if not place:
        raise HTTPException(status_code=404, detail="Place not found")
    # Aggregate rating
    pipeline = [
        {"$match": {"place_id": place_id}},
        {"$group": {"_id": "$place_id", "avg": {"$avg": "$rating"}, "count": {"$sum": 1}}},
    ]
    cur = db.reviews.aggregate(pipeline)
    stats = await cur.to_list(1)
    if stats:
        place["avg_rating"] = round(stats[0]["avg"], 1)
        place["review_count"] = stats[0]["count"]
    else:
        place["avg_rating"] = place.get("avg_rating", 0)
        place["review_count"] = 0
    return place


# ---------- Reviews ----------
@api_router.get("/places/{place_id}/reviews")
async def list_reviews(place_id: str):
    items = await db.reviews.find({"place_id": place_id}, {"_id": 0}).sort("created_at", -1).to_list(200)
    return items


@api_router.post("/reviews")
async def create_review(body: ReviewIn, authorization: Optional[str] = Header(None)):
    user = await require_user(authorization)
    if body.rating < 1 or body.rating > 5:
        raise HTTPException(status_code=400, detail="Rating must be 1-5")
    place = await db.places.find_one({"place_id": body.place_id}, {"_id": 0})
    if not place:
        raise HTTPException(status_code=404, detail="Place not found")
    images = body.images or []
    if len(images) > 3:
        raise HTTPException(status_code=400, detail="Max 3 images per review")
    review = {
        "review_id": f"rev_{uuid.uuid4().hex[:12]}",
        "place_id": body.place_id,
        "user_id": user["user_id"],
        "user_name": user.get("name") or "Anonymous",
        "user_picture": user.get("picture"),
        "rating": body.rating,
        "comment": body.comment,
        "images": images,
        "source_lang": body.source_lang or "en",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    await db.reviews.insert_one(review.copy())
    review.pop("_id", None)
    return review


# ---------- Favorites ----------
@api_router.get("/favorites")
async def list_favorites(authorization: Optional[str] = Header(None)):
    user = await require_user(authorization)
    favs = await db.favorites.find({"user_id": user["user_id"]}, {"_id": 0}).to_list(500)
    place_ids = [f["place_id"] for f in favs]
    places = await db.places.find({"place_id": {"$in": place_ids}}, {"_id": 0}).to_list(500)
    return places


@api_router.post("/favorites")
async def add_favorite(body: FavoriteIn, authorization: Optional[str] = Header(None)):
    user = await require_user(authorization)
    await db.favorites.update_one(
        {"user_id": user["user_id"], "place_id": body.place_id},
        {"$set": {"user_id": user["user_id"], "place_id": body.place_id, "created_at": datetime.now(timezone.utc)}},
        upsert=True,
    )
    return {"ok": True}


@api_router.delete("/favorites/{place_id}")
async def remove_favorite(place_id: str, authorization: Optional[str] = Header(None)):
    user = await require_user(authorization)
    await db.favorites.delete_one({"user_id": user["user_id"], "place_id": place_id})
    return {"ok": True}


# ---------- Travel Tips ----------
@api_router.get("/tips")
async def list_tips(category: Optional[str] = None):
    q = {}
    if category and category != "all":
        q["category"] = category
    items = await db.tips.find(q, {"_id": 0}).to_list(200)
    return items


# ---------- Weather (Open-Meteo, no key required) ----------
@api_router.get("/weather")
async def weather(lat: float, lon: float):
    url = (
        f"https://api.open-meteo.com/v1/forecast?latitude={lat}&longitude={lon}"
        "&current=temperature_2m,weather_code,wind_speed_10m"
    )
    async with httpx.AsyncClient(timeout=10) as hc:
        try:
            r = await hc.get(url)
            r.raise_for_status()
            return r.json()
        except Exception as e:
            raise HTTPException(status_code=502, detail=str(e))


# ---------- Translation (Emergent LLM, Claude Haiku) ----------
class TranslateIn(BaseModel):
    text: str
    target_lang: str  # en | tr | bg | ru

LANG_NAMES = {"en": "English", "tr": "Turkish", "bg": "Bulgarian", "ru": "Russian"}


async def _translate_text(text: str, target_lang: str) -> Optional[str]:
    """Translate a string via Claude Haiku. Returns None on failure."""
    key = os.environ.get("EMERGENT_LLM_KEY")
    if not key or target_lang not in LANG_NAMES or not text.strip():
        return None
    try:
        chat = LlmChat(
            api_key=key,
            session_id=f"tx_{uuid.uuid4().hex[:8]}",
            system_message=(
                f"You are a translator. Translate the user's text into {LANG_NAMES[target_lang]}. "
                "Output ONLY the translation, no commentary, no quotes."
            ),
        ).with_model("anthropic", "claude-haiku-4-5")
        resp = await chat.send_message(UserMessage(text=text.strip()))
        return (resp if isinstance(resp, str) else str(resp)).strip()
    except Exception as e:
        logger.warning("Translation failed: %s", e)
        return None


@api_router.post("/translate")
async def translate(body: TranslateIn):
    if body.target_lang not in LANG_NAMES:
        raise HTTPException(status_code=400, detail="Unsupported language")
    out = await _translate_text(body.text, body.target_lang)
    if out is None:
        raise HTTPException(status_code=502, detail="Translation failed")
    return {"translation": out}


# ---------- Seed ----------
def _p(place_id, name, category, city, lat, lon, image, avg_rating, price_level, translations):
    """Build a place doc. translations = {lang: {description, tips, city}}"""
    en = translations["en"]
    return {
        "place_id": place_id, "name": name, "category": category, "city": city,
        "latitude": lat, "longitude": lon, "image": image,
        "avg_rating": avg_rating, "price_level": price_level,
        "description": en["description"], "tips": en["tips"],
        "translations": translations,
    }


SEED_PLACES = [
    _p("p_hagia_sophia", "Hagia Sophia", "attraction", "Istanbul",
       41.0086, 28.9802,
       "https://images.unsplash.com/photo-1646408326744-aa11d9f12dc8?crop=entropy&cs=srgb&fm=jpg&w=940",
       4.8, "free",
       {
         "en": {"city": "Istanbul",
                "description": "An architectural marvel that has been a church, a mosque, a museum, and now a mosque again. Its massive dome and Byzantine mosaics make it a must-visit.",
                "tips": "Go early to avoid queues. Cover shoulders & knees. Closed during prayer times."},
         "tr": {"city": "İstanbul",
                "description": "Hem kilise, hem cami, hem müze, hem de yine cami olan mimari bir başyapıt. Devasa kubbesi ve Bizans mozaikleri görülmeye değer.",
                "tips": "Sıralardan kaçınmak için erken gidin. Omuzları ve dizleri örtün. Namaz saatlerinde kapalıdır."},
         "bg": {"city": "Истанбул",
                "description": "Архитектурно чудо, което е било църква, джамия, музей и отново джамия. Огромният му купол и византийските мозайки го правят задължителен за посещение.",
                "tips": "Идете рано, за да избегнете опашките. Покрийте раменете и коленете. Затворено по време на молитва."},
         "ru": {"city": "Стамбул",
                "description": "Архитектурное чудо: церковь, мечеть, музей, а теперь снова мечеть. Огромный купол и византийские мозаики обязательны к просмотру.",
                "tips": "Приходите рано, чтобы избежать очередей. Прикройте плечи и колени. Закрыто во время молитвы."},
       }),
    _p("p_blue_mosque", "Blue Mosque (Sultanahmet)", "attraction", "Istanbul",
       41.0054, 28.9768,
       "https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?crop=entropy&cs=srgb&fm=jpg&w=940",
       4.7, "free",
       {
         "en": {"city": "Istanbul",
                "description": "Iconic 17th-century mosque famous for its six minarets and blue Iznik tiles. Free to visit outside prayer times.",
                "tips": "Bring a scarf if you are a woman. Shoes off at entrance."},
         "tr": {"city": "İstanbul",
                "description": "Altı minaresi ve mavi İznik çinileriyle ünlü 17. yüzyıldan kalma simge cami. Namaz saatleri dışında ücretsiz ziyaret edilebilir.",
                "tips": "Kadınsanız bir eşarp getirin. Girişte ayakkabılar çıkarılır."},
         "bg": {"city": "Истанбул",
                "description": "Знакова джамия от 17 век, известна с шестте си минарета и сините изникски плочки. Безплатно посещение извън времето за молитва.",
                "tips": "Ако сте жена, носете шал. На входа събуйте обувките."},
         "ru": {"city": "Стамбул",
                "description": "Знаковая мечеть XVII века, известная шестью минаретами и синими изникскими изразцами. Свободный вход вне времени молитв.",
                "tips": "Женщинам — взять платок. У входа снимите обувь."},
       }),
    _p("p_grand_bazaar", "Grand Bazaar", "attraction", "Istanbul",
       41.0106, 28.9681,
       "https://images.unsplash.com/photo-1545158539-1709fed12bcf?crop=entropy&cs=srgb&fm=jpg&w=940",
       4.5, "free",
       {
         "en": {"city": "Istanbul",
                "description": "One of the world's largest and oldest covered markets with 4,000+ shops. Lose yourself in spices, lamps, ceramics, and carpets.",
                "tips": "Bargain hard - start at 40% of the asking price."},
         "tr": {"city": "İstanbul",
                "description": "4.000'den fazla dükkânıyla dünyanın en büyük ve en eski kapalı çarşılarından biri. Baharat, lamba, seramik ve halılar arasında kaybolun.",
                "tips": "Sıkı pazarlık yapın — istenilen fiyatın %40'ından başlayın."},
         "bg": {"city": "Истанбул",
                "description": "Един от най-големите и най-стари покрити пазари в света с над 4 000 магазина. Изгубете се сред подправки, лампи, керамика и килими.",
                "tips": "Пазарете се здраво — започнете от 40% от исканата цена."},
         "ru": {"city": "Стамбул",
                "description": "Один из крупнейших и старейших крытых рынков мира с 4000+ лавок. Затеряйтесь среди специй, ламп, керамики и ковров.",
                "tips": "Торгуйтесь жёстко — начинайте с 40% от запрошенной цены."},
       }),
    _p("p_four_seasons_sultanahmet", "Four Seasons Sultanahmet", "hotel", "Istanbul",
       41.0080, 28.9776,
       "https://images.pexels.com/photos/24877193/pexels-photo-24877193.jpeg?auto=compress&cs=tinysrgb&w=940",
       4.9, "$$$$",
       {
         "en": {"city": "Istanbul",
                "description": "Luxury hotel in a converted Ottoman prison building, steps from Hagia Sophia.",
                "tips": "Book the courtyard suites for the best Ottoman vibe."},
         "tr": {"city": "İstanbul",
                "description": "Eski bir Osmanlı hapishanesinden dönüştürülmüş lüks otel, Ayasofya'nın hemen yanı başında.",
                "tips": "En iyi Osmanlı atmosferi için avlu süitlerini rezerve edin."},
         "bg": {"city": "Истанбул",
                "description": "Луксозен хотел в преустроена османска затворническа сграда, на крачки от Света София.",
                "tips": "Резервирайте апартаментите към двора за най-добра османска атмосфера."},
         "ru": {"city": "Стамбул",
                "description": "Роскошный отель в здании бывшей османской тюрьмы, в двух шагах от Айя-Софии.",
                "tips": "Бронируйте сьюты с видом во двор — лучшая османская атмосфера."},
       }),
    _p("p_karakoy_lokantasi", "Karakoy Lokantasi", "restaurant", "Istanbul",
       41.0258, 28.9755,
       "https://images.pexels.com/photos/7624683/pexels-photo-7624683.jpeg?auto=compress&cs=tinysrgb&w=940",
       4.6, "$$",
       {
         "en": {"city": "Istanbul",
                "description": "Beloved meyhane with classic Turkish meze, fresh fish, and tile-clad interiors.",
                "tips": "Book ahead for dinner. Try the lamb tandir."},
         "tr": {"city": "İstanbul",
                "description": "Klasik mezeler, taze balık ve çini kaplı iç mekânlarıyla sevilen bir meyhane.",
                "tips": "Akşam yemeği için önceden rezervasyon yaptırın. Kuzu tandır mutlaka denenmeli."},
         "bg": {"city": "Истанбул",
                "description": "Любима механе с класически турски мезета, прясна риба и интериор с плочки.",
                "tips": "Резервирайте за вечеря. Опитайте агнешко тандър."},
         "ru": {"city": "Стамбул",
                "description": "Любимый мейхане с классическими мезе, свежей рыбой и интерьером в изразцах.",
                "tips": "Бронируйте ужин заранее. Обязательно попробуйте баранину тандыр."},
       }),
    _p("p_goreme_balloon", "Goreme Hot Air Balloons", "attraction", "Cappadocia",
       38.6431, 34.8289,
       "https://images.unsplash.com/photo-1580514120049-74dd27aa9262?crop=entropy&cs=srgb&fm=jpg&w=940",
       4.9, "$$$",
       {
         "en": {"city": "Cappadocia",
                "description": "World-famous sunrise balloon flights over the fairy chimneys of Goreme National Park.",
                "tips": "Flights are cancelled in bad weather; book a 2-3 day buffer."},
         "tr": {"city": "Kapadokya",
                "description": "Göreme Milli Parkı'nın peri bacaları üzerinde dünyaca ünlü gün doğumu balon turları.",
                "tips": "Kötü havada uçuşlar iptal edilir; 2-3 günlük bir tampon süre bırakın."},
         "bg": {"city": "Кападокия",
                "description": "Световноизвестни полети с балон при изгрев над комините на феите в национален парк Гьореме.",
                "tips": "При лошо време полетите се отменят; оставете си 2-3 дни резерв."},
         "ru": {"city": "Каппадокия",
                "description": "Всемирно известные рассветные полёты на воздушных шарах над сказочными скалами Гёреме.",
                "tips": "В плохую погоду полёты отменяют — закладывайте 2–3 запасных дня."},
       }),
    _p("p_museum_hotel", "Museum Hotel Cappadocia", "hotel", "Cappadocia",
       38.6500, 34.8284,
       "https://images.pexels.com/photos/24877193/pexels-photo-24877193.jpeg?auto=compress&cs=tinysrgb&w=940",
       4.8, "$$$$",
       {
         "en": {"city": "Cappadocia",
                "description": "Cave hotel with antique-filled suites and a famous infinity pool overlooking the valley.",
                "tips": "Request a balloon-view terrace room for sunrise."},
         "tr": {"city": "Kapadokya",
                "description": "Antika dolu süitleri ve vadiye bakan ünlü sonsuzluk havuzuyla mağara otel.",
                "tips": "Gün doğumu için balon manzaralı teraslı bir oda isteyin."},
         "bg": {"city": "Кападокия",
                "description": "Пещерен хотел с апартаменти, пълни с антики, и прочут безкраен басейн с гледка към долината.",
                "tips": "Поискайте стая с тераса и изглед към балоните за изгрев."},
         "ru": {"city": "Каппадокия",
                "description": "Пещерный отель с антикварными сьютами и знаменитым бесконечным бассейном с видом на долину.",
                "tips": "Просите номер с террасой и видом на шары к восходу."},
       }),
    _p("p_topdeck_cave", "Topdeck Cave Restaurant", "restaurant", "Cappadocia",
       38.6433, 34.8288,
       "https://images.pexels.com/photos/7624683/pexels-photo-7624683.jpeg?auto=compress&cs=tinysrgb&w=940",
       4.7, "$$",
       {
         "en": {"city": "Cappadocia",
                "description": "Tiny family-run restaurant serving slow-cooked testi kebab in a cave dining room.",
                "tips": "Reservations essential, only ~30 seats."},
         "tr": {"city": "Kapadokya",
                "description": "Mağara salonunda ağır pişmiş testi kebabı sunan, aile işletmesi küçük bir restoran.",
                "tips": "Rezervasyon şart, sadece ~30 koltuk var."},
         "bg": {"city": "Кападокия",
                "description": "Малък семеен ресторант с бавно приготвен тести-кебап в пещерна зала.",
                "tips": "Резервация е задължителна — около 30 места."},
         "ru": {"city": "Каппадокия",
                "description": "Маленький семейный ресторан с томлёным тести-кебабом в пещерном зале.",
                "tips": "Бронь обязательна — всего ~30 мест."},
       }),
    _p("p_kaleici", "Kaleici Old Town", "attraction", "Antalya",
       36.8845, 30.7036,
       "https://images.unsplash.com/photo-1545158539-1709fed12bcf?crop=entropy&cs=srgb&fm=jpg&w=940",
       4.6, "free",
       {
         "en": {"city": "Antalya",
                "description": "Charming Ottoman quarter of narrow lanes, boutique hotels, and Roman gates by the Mediterranean.",
                "tips": "Walkable; combine with Hadrian's Gate and Antalya Harbor."},
         "tr": {"city": "Antalya",
                "description": "Akdeniz kıyısında dar sokakları, butik otelleri ve Roma kapılarıyla şirin bir Osmanlı mahallesi.",
                "tips": "Yürüyerek gezilir; Hadrian Kapısı ve Antalya Limanı ile birleştirin."},
         "bg": {"city": "Анталия",
                "description": "Очарователен османски квартал с тесни улички, бутикови хотели и римски порти край Средиземно море.",
                "tips": "Удобно за разходка; комбинирайте с портата на Адриан и пристанището."},
         "ru": {"city": "Анталия",
                "description": "Очаровательный османский квартал с узкими улочками, бутик-отелями и римскими воротами у Средиземного моря.",
                "tips": "Идеально для пешей прогулки; объедините с воротами Адриана и портом."},
       }),
    _p("p_tuvana_hotel", "Tuvana Hotel", "hotel", "Antalya",
       36.8841, 30.7050,
       "https://images.pexels.com/photos/24877193/pexels-photo-24877193.jpeg?auto=compress&cs=tinysrgb&w=940",
       4.7, "$$$",
       {
         "en": {"city": "Antalya",
                "description": "Restored Ottoman mansion hotel hidden in Kaleici with a stunning pool courtyard.",
                "tips": "Ask for room 11 - private terrace overlooking the courtyard."},
         "tr": {"city": "Antalya",
                "description": "Kaleiçi'nde gizli, restore edilmiş Osmanlı konağı oteli ve etkileyici havuzlu avlusu.",
                "tips": "11 numaralı odayı isteyin — avluya bakan özel teras."},
         "bg": {"city": "Анталия",
                "description": "Реставриран хотел в османска къща, скрит в Калеичи, със зашеметяващ двор с басейн.",
                "tips": "Поискайте стая 11 — частна тераса с изглед към двора."},
         "ru": {"city": "Анталия",
                "description": "Отреставрированный отель в османском особняке, спрятанный в Калеичи, с потрясающим двором и бассейном.",
                "tips": "Просите комнату 11 — отдельная терраса во двор."},
       }),
    _p("p_7mehmet", "7 Mehmet Restaurant", "restaurant", "Antalya",
       36.8521, 30.6383,
       "https://images.pexels.com/photos/7624683/pexels-photo-7624683.jpeg?auto=compress&cs=tinysrgb&w=940",
       4.5, "$$$",
       {
         "en": {"city": "Antalya",
                "description": "Antalya institution since 1955 serving Mediterranean Turkish cuisine with sea views.",
                "tips": "Order the kashk-e bademjan and fish of the day."},
         "tr": {"city": "Antalya",
                "description": "1955'ten beri faaliyette olan, deniz manzaralı Akdeniz-Türk mutfağı sunan Antalya'nın klasiklerinden.",
                "tips": "Patlıcanlı keşke ve günün balığını mutlaka sipariş edin."},
         "bg": {"city": "Анталия",
                "description": "Институция в Анталия от 1955 г. с средиземноморска турска кухня и морски изглед.",
                "tips": "Поръчайте кашке бадемджан и рибата на деня."},
         "ru": {"city": "Анталия",
                "description": "Институция Антальи с 1955 года — средиземноморская турецкая кухня с видом на море.",
                "tips": "Закажите кашк-э бадемджан и рыбу дня."},
       }),
    _p("p_bodrum_castle", "Bodrum Castle", "attraction", "Bodrum",
       37.0317, 27.4297,
       "https://images.unsplash.com/photo-1621873129944-8d88a5328a0c?crop=entropy&cs=srgb&fm=jpg&w=940",
       4.5, "$",
       {
         "en": {"city": "Bodrum",
                "description": "Crusader-era castle housing the Museum of Underwater Archaeology on the Aegean coast.",
                "tips": "Allow 2 hours. Great sunset views from the ramparts."},
         "tr": {"city": "Bodrum",
                "description": "Ege kıyısında, Sualtı Arkeolojisi Müzesi'ne ev sahipliği yapan Haçlı dönemi kalesi.",
                "tips": "2 saat ayırın. Surlardan harika gün batımı manzarası."},
         "bg": {"city": "Бодрум",
                "description": "Кръстоносна крепост, в която се помещава Музеят на подводната археология на Егейско крайбрежие.",
                "tips": "Отделете 2 часа. Прекрасен изглед към залеза от бойниците."},
         "ru": {"city": "Бодрум",
                "description": "Крепость крестоносцев на эгейском побережье, в которой находится Музей подводной археологии.",
                "tips": "Заложите 2 часа. Со стен — отличные виды на закат."},
       }),
]


def _t(tip_id, category, icon, translations):
    en = translations["en"]
    return {
        "tip_id": tip_id, "category": category, "icon": icon,
        "title": en["title"], "summary": en["summary"], "body": en["body"],
        "translations": translations,
    }


SEED_TIPS = [
    _t("t_istanbulkart", "transport", "card-outline", {
        "en": {"title": "Get an Istanbulkart",
               "summary": "The single transit card for metro, tram, bus, ferry and funicular in Istanbul.",
               "body": "Buy at any kiosk or yellow machine in metro stations (about 130 TL deposit + load). One tap works on every line and you get cheap transfers within 2 hours. Also accepted in Izmir and Antalya now under similar names (Izmirim Kart, Antalyakart)."},
        "tr": {"title": "İstanbulkart edinin",
               "summary": "İstanbul'da metro, tramvay, otobüs, vapur ve füniküler için tek transit kart.",
               "body": "Herhangi bir büfeden veya metro istasyonlarındaki sarı makinelerden alın (yaklaşık 130 TL depozito + yükleme). Tek dokunuş tüm hatlarda geçerli ve 2 saat içinde ucuz aktarma yapabilirsiniz. İzmir ve Antalya'da da benzer isimlerle (İzmirim Kart, Antalyakart) kabul ediliyor."},
        "bg": {"title": "Вземете Istanbulkart",
               "summary": "Единната транспортна карта за метро, трамвай, автобус, ферибот и фуникуляр в Истанбул.",
               "body": "Купете я от всеки павилион или жълт автомат на метростанциите (около 130 TL депозит + зареждане). Едно докосване работи на всички линии и получавате евтини прекачвания в рамките на 2 часа. Приема се и в Измир и Анталия под подобни имена (Izmirim Kart, Antalyakart)."},
        "ru": {"title": "Получите Istanbulkart",
               "summary": "Единая транспортная карта на метро, трамвай, автобус, паром и фуникулёр в Стамбуле.",
               "body": "Купите в любом киоске или жёлтом автомате в метро (примерно 130 TL залог + пополнение). Одно касание работает на всех линиях, дешёвые пересадки в течение 2 часов. Также принимается в Измире и Анталье под похожими именами (Izmirim Kart, Antalyakart)."},
    }),
    _t("t_walking", "walking", "walk-outline", {
        "en": {"title": "Walking the Old City",
               "summary": "Most Sultanahmet sights are within a 15-minute walk of each other.",
               "body": "Wear comfortable shoes — Istanbul is hilly and cobbled. Use the tram between Sultanahmet and Karakoy if your feet are tired. Cross the Galata Bridge on foot for the best harbor views."},
        "tr": {"title": "Eski Şehir'de yürüyüş",
               "summary": "Sultanahmet'teki çoğu yer birbirine 15 dakikalık yürüme mesafesinde.",
               "body": "Rahat ayakkabı giyin — İstanbul tepelik ve arnavut kaldırımlı. Ayaklarınız yorulursa Sultanahmet-Karaköy arasında tramvayı kullanın. En güzel liman manzarası için Galata Köprüsü'nü yürüyerek geçin."},
        "bg": {"title": "Разходка из Стария град",
               "summary": "Повечето забележителности в Султанахмет са на 15 минути една от друга.",
               "body": "Носете удобни обувки — Истанбул е хълмист и павиран. Ако сте уморени, използвайте трамвая между Султанахмет и Каракьой. Преминете моста Галата пеша за най-добрия изглед към пристанището."},
        "ru": {"title": "Пешком по Старому городу",
               "summary": "Большинство достопримечательностей Султанахмета — в 15 минутах пешком друг от друга.",
               "body": "Носите удобную обувь — Стамбул холмистый и с брусчаткой. Между Султанахметом и Каракёем используйте трамвай, если устали. Перейдите Галатский мост пешком — лучшие виды на бухту."},
    }),
    _t("t_taxi", "transport", "car-outline", {
        "en": {"title": "Taxis: always use BiTaksi or Uber",
               "summary": "Avoid hailing street taxis. Use BiTaksi or Uber Taxi for fair, metered rides.",
               "body": "Street taxis in tourist areas sometimes refuse the meter or take long routes. The BiTaksi and Uber apps give you a fixed quote and driver rating, with credit card payment built-in."},
        "tr": {"title": "Taksi: her zaman BiTaksi veya Uber kullanın",
               "summary": "Sokaktan taksi çağırmaktan kaçının. Adil, taksimetreli yolculuklar için BiTaksi veya Uber Taxi kullanın.",
               "body": "Turistik bölgelerde sokak taksileri bazen taksimetreyi reddeder veya uzun yolları kullanır. BiTaksi ve Uber uygulamaları sabit fiyat teklifi, sürücü puanı ve entegre kart ödemesi sunar."},
        "bg": {"title": "Таксита: винаги BiTaksi или Uber",
               "summary": "Избягвайте такситата от улицата. Използвайте BiTaksi или Uber Taxi за честни возки по таксиметър.",
               "body": "Уличните таксита в туристическите зони понякога отказват таксиметър или избират дълги маршрути. Приложенията BiTaksi и Uber дават фиксирана цена, рейтинг на шофьора и плащане с карта."},
        "ru": {"title": "Такси: только BiTaksi или Uber",
               "summary": "Не ловите такси с улицы. BiTaksi или Uber Taxi — честная цена по счётчику.",
               "body": "В туристических районах уличные таксисты иногда отказывают в счётчике или едут длинной дорогой. Приложения BiTaksi и Uber дают фиксированную цену, рейтинг водителя и оплату картой."},
    }),
    _t("t_intercity", "transport", "bus-outline", {
        "en": {"title": "Long-distance: buses and YHT trains",
               "summary": "Turkey has excellent intercity buses (Kamil Koc, Metro) and a high-speed train (YHT) Istanbul-Ankara-Konya.",
               "body": "Book via obilet.com or directly on TCDD for trains. Night buses are comfortable but slower than YHT."},
        "tr": {"title": "Şehirlerarası: otobüsler ve YHT trenleri",
               "summary": "Türkiye'nin mükemmel şehirlerarası otobüsleri (Kâmil Koç, Metro) ve İstanbul-Ankara-Konya YHT hızlı treni var.",
               "body": "Otobüs için obilet.com, tren için doğrudan TCDD üzerinden rezervasyon yapın. Gece otobüsleri konforlu ama YHT'den yavaştır."},
        "bg": {"title": "Между градовете: автобуси и YHT влакове",
               "summary": "Турция има отлични автобуси (Kâmil Koç, Metro) и високоскоростен влак YHT Истанбул-Анкара-Коня.",
               "body": "Резервирайте през obilet.com или директно в TCDD за влаковете. Нощните автобуси са удобни, но по-бавни от YHT."},
        "ru": {"title": "Между городами: автобусы и поезда YHT",
               "summary": "Отличные междугородние автобусы (Kâmil Koç, Metro) и скоростной поезд YHT Стамбул-Анкара-Конья.",
               "body": "Билеты — на obilet.com или напрямую TCDD для поездов. Ночные автобусы удобны, но медленнее YHT."},
    }),
    _t("t_money", "money", "cash-outline", {
        "en": {"title": "Cash vs card",
               "summary": "Most places accept cards. Carry small lira cash for markets and taxis.",
               "body": "Withdraw from bank ATMs (Garanti, Yapi Kredi, Akbank) — avoid Euronet machines, they have terrible rates. Tipping is 10% in restaurants if service isn't included."},
        "tr": {"title": "Nakit mi kart mı?",
               "summary": "Çoğu yer kart kabul ediyor. Pazar ve taksiler için ufaklık lira bulundurun.",
               "body": "Banka ATM'lerinden çekin (Garanti, Yapı Kredi, Akbank) — Euronet'ten kaçının, kurları çok kötü. Servis dahil değilse restoranlarda %10 bahşiş verilir."},
        "bg": {"title": "В брой или с карта",
               "summary": "Повечето места приемат карти. Дръжте дребни лири за пазари и таксита.",
               "body": "Теглете от банкомати на банки (Garanti, Yapı Kredi, Akbank) — избягвайте Euronet, имат ужасни курсове. Бакшиш в ресторанти е 10%, ако обслужването не е включено."},
        "ru": {"title": "Наличные или карта",
               "summary": "Карты принимают почти везде. Носите мелкие лиры для рынков и такси.",
               "body": "Снимайте в банкоматах банков (Garanti, Yapı Kredi, Akbank) — избегайте Euronet, у них ужасный курс. Чаевые в ресторанах — 10%, если сервис не включён."},
    }),
    _t("t_etiquette", "etiquette", "information-circle-outline", {
        "en": {"title": "Mosque etiquette",
               "summary": "Dress modestly, shoes off, and respect prayer times.",
               "body": "Women should cover hair when entering a mosque (scarves are usually provided). Men should avoid shorts. Stay quiet and don't walk in front of people praying."},
        "tr": {"title": "Cami görgü kuralları",
               "summary": "Sade giyinin, ayakkabıları çıkarın ve namaz saatlerine saygı gösterin.",
               "body": "Kadınlar camiye girerken saçlarını örtmeli (eşarp genellikle verilir). Erkekler şorttan kaçınmalı. Sessiz olun ve namaz kılanların önünden geçmeyin."},
        "bg": {"title": "Етикет в джамия",
               "summary": "Облечете се скромно, събуйте обувките и спазвайте времето за молитва.",
               "body": "Жените трябва да покриват косата си при влизане в джамия (обикновено се осигуряват шалове). Мъжете да не носят къси панталони. Бъдете тихи и не минавайте пред молещите се."},
        "ru": {"title": "Этикет в мечети",
               "summary": "Скромная одежда, снимите обувь, уважайте время молитв.",
               "body": "Женщины покрывают волосы перед входом (платки обычно выдают). Мужчинам — не шорты. Соблюдайте тишину и не проходите перед молящимися."},
    }),
]


@app.on_event("startup")
async def startup():
    # Indexes
    await db.users.create_index("email", unique=True)
    await db.users.create_index("user_id", unique=True)
    await db.user_sessions.create_index("session_token", unique=True)
    await db.user_sessions.create_index("expires_at", expireAfterSeconds=0)
    await db.places.create_index("place_id", unique=True)
    await db.reviews.create_index([("place_id", 1), ("created_at", -1)])
    await db.favorites.create_index([("user_id", 1), ("place_id", 1)], unique=True)
    await db.tips.create_index("tip_id", unique=True)
    # Upsert seeds (ensures translations are attached to existing docs without
    # touching user-suggested places or other user data).
    for place in SEED_PLACES:
        await db.places.update_one({"place_id": place["place_id"]}, {"$set": place}, upsert=True)
    for tip in SEED_TIPS:
        await db.tips.update_one({"tip_id": tip["tip_id"]}, {"$set": tip}, upsert=True)
    logger.info("Seed upsert complete: %d places, %d tips", len(SEED_PLACES), len(SEED_TIPS))


@app.on_event("shutdown")
async def shutdown_db_client():
    client.close()


@api_router.get("/")
async def root():
    return {"message": "Turkey Explorer API", "status": "ok"}


app.include_router(api_router)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

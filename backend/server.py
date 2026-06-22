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


# ---------- Seed ----------
SEED_PLACES = [
    # Istanbul
    {"place_id": "p_hagia_sophia", "name": "Hagia Sophia", "category": "attraction", "city": "Istanbul",
     "description": "An architectural marvel that has been a church, a mosque, a museum, and now a mosque again. Its massive dome and Byzantine mosaics make it a must-visit.",
     "image": "https://images.unsplash.com/photo-1646408326744-aa11d9f12dc8?crop=entropy&cs=srgb&fm=jpg&w=940",
     "latitude": 41.0086, "longitude": 28.9802, "avg_rating": 4.8, "price_level": "free",
     "tips": "Go early to avoid queues. Cover shoulders & knees. Closed during prayer times."},
    {"place_id": "p_blue_mosque", "name": "Blue Mosque (Sultanahmet)", "category": "attraction", "city": "Istanbul",
     "description": "Iconic 17th-century mosque famous for its six minarets and blue Iznik tiles. Free to visit outside prayer times.",
     "image": "https://images.unsplash.com/photo-1524231757912-21f4fe3a7200?crop=entropy&cs=srgb&fm=jpg&w=940",
     "latitude": 41.0054, "longitude": 28.9768, "avg_rating": 4.7, "price_level": "free",
     "tips": "Bring a scarf if you are a woman. Shoes off at entrance."},
    {"place_id": "p_grand_bazaar", "name": "Grand Bazaar", "category": "attraction", "city": "Istanbul",
     "description": "One of the world's largest and oldest covered markets with 4,000+ shops. Lose yourself in spices, lamps, ceramics, and carpets.",
     "image": "https://images.unsplash.com/photo-1545158539-1709fed12bcf?crop=entropy&cs=srgb&fm=jpg&w=940",
     "latitude": 41.0106, "longitude": 28.9681, "avg_rating": 4.5, "price_level": "free",
     "tips": "Bargain hard - start at 40% of the asking price."},
    {"place_id": "p_four_seasons_sultanahmet", "name": "Four Seasons Sultanahmet", "category": "hotel", "city": "Istanbul",
     "description": "Luxury hotel in a converted Ottoman prison building, steps from Hagia Sophia.",
     "image": "https://images.pexels.com/photos/24877193/pexels-photo-24877193.jpeg?auto=compress&cs=tinysrgb&w=940",
     "latitude": 41.0080, "longitude": 28.9776, "avg_rating": 4.9, "price_level": "$$$$",
     "tips": "Book the courtyard suites for the best Ottoman vibe."},
    {"place_id": "p_karakoy_lokantasi", "name": "Karakoy Lokantasi", "category": "restaurant", "city": "Istanbul",
     "description": "Beloved meyhane with classic Turkish meze, fresh fish, and tile-clad interiors.",
     "image": "https://images.pexels.com/photos/7624683/pexels-photo-7624683.jpeg?auto=compress&cs=tinysrgb&w=940",
     "latitude": 41.0258, "longitude": 28.9755, "avg_rating": 4.6, "price_level": "$$",
     "tips": "Book ahead for dinner. Try the lamb tandir."},
    # Cappadocia
    {"place_id": "p_goreme_balloon", "name": "Goreme Hot Air Balloons", "category": "attraction", "city": "Cappadocia",
     "description": "World-famous sunrise balloon flights over the fairy chimneys of Goreme National Park.",
     "image": "https://images.unsplash.com/photo-1580514120049-74dd27aa9262?crop=entropy&cs=srgb&fm=jpg&w=940",
     "latitude": 38.6431, "longitude": 34.8289, "avg_rating": 4.9, "price_level": "$$$",
     "tips": "Flights are cancelled in bad weather; book a 2-3 day buffer."},
    {"place_id": "p_museum_hotel", "name": "Museum Hotel Cappadocia", "category": "hotel", "city": "Cappadocia",
     "description": "Cave hotel with antique-filled suites and a famous infinity pool overlooking the valley.",
     "image": "https://images.pexels.com/photos/24877193/pexels-photo-24877193.jpeg?auto=compress&cs=tinysrgb&w=940",
     "latitude": 38.6500, "longitude": 34.8284, "avg_rating": 4.8, "price_level": "$$$$",
     "tips": "Request a balloon-view terrace room for sunrise."},
    {"place_id": "p_topdeck_cave", "name": "Topdeck Cave Restaurant", "category": "restaurant", "city": "Cappadocia",
     "description": "Tiny family-run restaurant serving slow-cooked testi kebab in a cave dining room.",
     "image": "https://images.pexels.com/photos/7624683/pexels-photo-7624683.jpeg?auto=compress&cs=tinysrgb&w=940",
     "latitude": 38.6433, "longitude": 34.8288, "avg_rating": 4.7, "price_level": "$$",
     "tips": "Reservations essential, only ~30 seats."},
    # Antalya
    {"place_id": "p_kaleici", "name": "Kaleici Old Town", "category": "attraction", "city": "Antalya",
     "description": "Charming Ottoman quarter of narrow lanes, boutique hotels, and Roman gates by the Mediterranean.",
     "image": "https://images.unsplash.com/photo-1545158539-1709fed12bcf?crop=entropy&cs=srgb&fm=jpg&w=940",
     "latitude": 36.8845, "longitude": 30.7036, "avg_rating": 4.6, "price_level": "free",
     "tips": "Walkable; combine with Hadrian's Gate and Antalya Harbor."},
    {"place_id": "p_tuvana_hotel", "name": "Tuvana Hotel", "category": "hotel", "city": "Antalya",
     "description": "Restored Ottoman mansion hotel hidden in Kaleici with a stunning pool courtyard.",
     "image": "https://images.pexels.com/photos/24877193/pexels-photo-24877193.jpeg?auto=compress&cs=tinysrgb&w=940",
     "latitude": 36.8841, "longitude": 30.7050, "avg_rating": 4.7, "price_level": "$$$",
     "tips": "Ask for room 11 - private terrace overlooking the courtyard."},
    {"place_id": "p_7mehmet", "name": "7 Mehmet Restaurant", "category": "restaurant", "city": "Antalya",
     "description": "Antalya institution since 1955 serving Mediterranean Turkish cuisine with sea views.",
     "image": "https://images.pexels.com/photos/7624683/pexels-photo-7624683.jpeg?auto=compress&cs=tinysrgb&w=940",
     "latitude": 36.8521, "longitude": 30.6383, "avg_rating": 4.5, "price_level": "$$$",
     "tips": "Order the kashk-e bademjan and fish of the day."},
    # Bodrum
    {"place_id": "p_bodrum_castle", "name": "Bodrum Castle", "category": "attraction", "city": "Bodrum",
     "description": "Crusader-era castle housing the Museum of Underwater Archaeology on the Aegean coast.",
     "image": "https://images.unsplash.com/photo-1621873129944-8d88a5328a0c?crop=entropy&cs=srgb&fm=jpg&w=940",
     "latitude": 37.0317, "longitude": 27.4297, "avg_rating": 4.5, "price_level": "$",
     "tips": "Allow 2 hours. Great sunset views from the ramparts."},
]

SEED_TIPS = [
    {"tip_id": "t_istanbulkart", "category": "transport", "title": "Get an Istanbulkart",
     "summary": "The single transit card for metro, tram, bus, ferry and funicular in Istanbul.",
     "body": "Buy at any kiosk or yellow machine in metro stations (about 130 TL deposit + load). One tap works on every line and you get cheap transfers within 2 hours. Also accepted in Izmir and Antalya now under similar names (Izmirim Kart, Antalyakart).",
     "icon": "card-outline"},
    {"tip_id": "t_walking", "category": "walking", "title": "Walking the Old City",
     "summary": "Most Sultanahmet sights are within a 15-minute walk of each other.",
     "body": "Wear comfortable shoes — Istanbul is hilly and cobbled. Use the tram between Sultanahmet and Karakoy if your feet are tired. Cross the Galata Bridge on foot for the best harbor views.",
     "icon": "walk-outline"},
    {"tip_id": "t_taxi", "category": "transport", "title": "Taxis: always use BiTaksi or Uber",
     "summary": "Avoid hailing street taxis. Use BiTaksi or Uber Taxi for fair, metered rides.",
     "body": "Street taxis in tourist areas sometimes refuse the meter or take long routes. The BiTaksi and Uber apps give you a fixed quote and driver rating, with credit card payment built-in.",
     "icon": "car-outline"},
    {"tip_id": "t_intercity", "category": "transport", "title": "Long-distance: buses and YHT trains",
     "summary": "Turkey has excellent intercity buses (Kamil Koc, Metro) and a high-speed train (YHT) Istanbul-Ankara-Konya.",
     "body": "Book via obilet.com or directly on TCDD for trains. Night buses are comfortable but slower than YHT.",
     "icon": "bus-outline"},
    {"tip_id": "t_money", "category": "money", "title": "Cash vs card",
     "summary": "Most places accept cards. Carry small lira cash for markets and taxis.",
     "body": "Withdraw from bank ATMs (Garanti, Yapi Kredi, Akbank) — avoid Euronet machines, they have terrible rates. Tipping is 10% in restaurants if service isn't included.",
     "icon": "cash-outline"},
    {"tip_id": "t_etiquette", "category": "etiquette", "title": "Mosque etiquette",
     "summary": "Dress modestly, shoes off, and respect prayer times.",
     "body": "Women should cover hair when entering a mosque (scarves are usually provided). Men should avoid shorts. Stay quiet and don't walk in front of people praying.",
     "icon": "information-circle-outline"},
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
    # Seed if empty
    if await db.places.count_documents({}) == 0:
        await db.places.insert_many([p.copy() for p in SEED_PLACES])
        logger.info("Seeded %d places", len(SEED_PLACES))
    if await db.tips.count_documents({}) == 0:
        await db.tips.insert_many([t.copy() for t in SEED_TIPS])
        logger.info("Seeded %d tips", len(SEED_TIPS))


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

# 🇹🇷 Turkey Explorer

> A polished, image-forward mobile travel companion for visitors to Turkey — discover landmarks, hotels & restaurants, get walking / driving / transit estimates, rate places, save favorites, and contribute your own hidden gems. Built with **Expo SDK 54**, **React Native**, **FastAPI** and **MongoDB**.

<p align="center">
  <img src="docs/screenshots/discover.jpg" width="240" alt="Discover screen" />
  <img src="docs/screenshots/place-detail.jpg" width="240" alt="Place detail with routes" />
  <img src="docs/screenshots/tips.jpg" width="240" alt="Travel tips" />
  <img src="docs/screenshots/profile.jpg" width="240" alt="Profile with My Suggestions and Admin" />
</p>

---

## ✨ Features

### Discover & Map
- **Editorial-style discover feed** — featured destination card with frosted-glass title, 2-column grid of secondary places, contextual weather widget for Istanbul (Open-Meteo, no API key needed).
- **Category filters** — All / Places / Hotels / Restaurants chips on Discover and on the Map sheet.
- **Interactive map** with custom warm-themed Google Maps style (bone-white landscape, terracotta highways, hidden POI clutter). Markers are color-coded per category.
- **My Location FAB** recenters the map on the device (uses `expo-location` with proper permission flow).
- **"Near me"** chip on Discover sorts the entire grid by haversine distance from your current location and shows km on every card.

### Place Detail
- Edge-to-edge hero image with gradient scrim, sticky **Get Directions** CTA (deep-links to Apple/Google Maps).
- **Hotel-only "Book Now" button** opens a Booking.com search with your affiliate ID (set `EXPO_PUBLIC_BOOKING_AID` in `frontend/.env`).
- **Routes from your location** card showing distance + walking / driving / transit minutes (haversine + speed estimates, no external Directions API).
- **Useful Tip** callout (e.g. "Cover shoulders & knees, closed during prayer times").
- **Favorite / heart toggle**, native Share sheet with Google Maps deep link.
- **Reviews & ratings** — 1–5 stars + comment + up to 3 photos per review (base64, picked via `expo-image-picker`).

### Travel Tips
- 6 seeded tips spanning **transport, walking, money, etiquette** (Istanbulkart, BiTaksi/Uber, YHT trains, mosque dress code, ATM advice…).
- Collapsible cards, category filter chips.

### Authentication
- **Email + Password** (FastAPI · bcrypt · JWT, 30-day expiry).
- **Emergent-managed Google OAuth** — single tap, mobile-native via `expo-web-browser`, sessions stored in `expo-secure-store`.

### Community & Moderation
- **Suggest a place** modal — name, category, city, description, "Use my current location" tap, optional photo, submit → `status:'pending'`, hidden from public listing.
- **My Suggestions** on Profile lists every submission with status badges (yellow "Pending review" / green "✓ Approved").
- **Admin Panel** at `/admin` — gated by `user.is_admin` (computed server-side from `ADMIN_EMAILS` env). One-tap Approve flips a submission to public visibility.

### Personalization
- **Favorites / wishlist** tab — heart any place, persisted per user.
- **4 languages** — English, Türkçe, Български, Русский. Instant in-app switch, persisted in secure storage.
- **Smart navigation** — bottom tabs (Discover · Map · Tips · Favorites · Profile), modals for Auth / Suggest, sticky CTAs that respect safe-area insets.

---

## 🛠 Tech Stack

| Layer | Tech |
| --- | --- |
| Mobile | **Expo SDK 54**, **React Native 0.81**, expo-router (file-based) |
| UI | Phosphor / Ionicons, expo-image, expo-blur, expo-linear-gradient, react-native-safe-area-context |
| Maps & Location | **react-native-maps** (with custom style), **expo-location** (foreground perms) |
| Media | **expo-image-picker**, expo-haptics, expo-secure-store |
| Backend | **FastAPI 0.110**, **Motor 3.3** (async MongoDB), **PyJWT**, **bcrypt 4.1**, **httpx** |
| Database | **MongoDB** with TTL indexes for sessions |
| External APIs | **Open-Meteo** (weather, no key), **Emergent Auth** (Google OAuth), **Booking.com** (search deep link) |

---

## 📱 Run Locally

### Prerequisites
- **Node.js 20+** and **Yarn 1.22+**
- **Python 3.11+**
- **MongoDB 4.4+** running locally on port 27017 (or update `MONGO_URL` in `backend/.env`)
- **Expo Go** app on your iPhone / Android — [iOS App Store](https://apps.apple.com/app/expo-go/id982107779) · [Google Play](https://play.google.com/store/apps/details?id=host.exp.exponent)

### 1. Clone & install dependencies

```bash
git clone https://github.com/<your-username>/turkey-explorer.git
cd turkey-explorer

# Backend
cd backend
python -m venv .venv
source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements.txt

# Frontend
cd ../frontend
yarn install
```

### 2. Environment variables

**`backend/.env`**
```dotenv
MONGO_URL="mongodb://localhost:27017"
DB_NAME="turkey_explorer"
JWT_SECRET="change-me-to-a-long-random-string"

# Optional — comma-separated emails get the Admin Panel in Profile
ADMIN_EMAILS="you@example.com"
```

**`frontend/.env`**
```dotenv
# Point at your backend. /api is appended automatically by the API helper.
EXPO_PUBLIC_BACKEND_URL=http://<your-LAN-IP>:8001

# Optional — Booking.com affiliate ID for the hotel "Book Now" CTA
EXPO_PUBLIC_BOOKING_AID=
```

> ⚠️ Use your machine's LAN IP (e.g. `192.168.1.10`), **not** `localhost`, so Expo Go on your phone can reach the backend.

### 3. Start the backend

```bash
cd backend
source .venv/bin/activate
uvicorn server:app --host 0.0.0.0 --port 8001 --reload
```

On first launch the backend seeds **12 places** (Istanbul, Cappadocia, Antalya, Bodrum) and **6 travel tips**, and creates all MongoDB indexes (incl. a TTL index on `user_sessions`).

Smoke-test it:
```bash
curl http://localhost:8001/api/places | jq 'length'   # → 12
curl http://localhost:8001/api/tips   | jq 'length'   # → 6
```

### 4. Start the Expo app

```bash
cd frontend
yarn start
```

- **iOS / Android phone** — scan the QR with Expo Go (same Wi-Fi as your computer).
- **Web preview** — press `w` in the Expo CLI to open `http://localhost:8081`. The Map tab shows a fallback message on web because `react-native-maps` is native-only; everything else (Discover, Tips, Favorites, Profile, Suggest, Admin, Auth, Reviews) works fully on web too.

### 5. Run as admin (optional)

1. Add your email to `ADMIN_EMAILS` in `backend/.env`, restart the backend.
2. Register / log in with that email in the app.
3. Profile → "Admin panel" → approve pending community submissions.

---

## 🗺 Project Structure

```
turkey-explorer/
├── backend/
│   ├── server.py              # FastAPI app, routes, seed data
│   ├── requirements.txt
│   └── .env                   # MONGO_URL, JWT_SECRET, ADMIN_EMAILS
├── frontend/
│   ├── app/                   # expo-router pages (file-based routing)
│   │   ├── _layout.tsx        # Root stack + providers
│   │   ├── (tabs)/            # Bottom tabs
│   │   │   ├── index.tsx      # Discover
│   │   │   ├── map.tsx        # Interactive map
│   │   │   ├── tips.tsx
│   │   │   ├── favorites.tsx
│   │   │   └── profile.tsx
│   │   ├── place/[id].tsx     # Place detail with reviews & routes
│   │   ├── auth.tsx           # JWT + Google sign-in modal
│   │   ├── suggest.tsx        # Suggest-a-place modal
│   │   └── admin.tsx          # Admin approval panel
│   ├── src/
│   │   ├── api.ts             # Typed fetch helpers + Bearer token
│   │   ├── theme.ts           # Design tokens (terracotta palette)
│   │   ├── i18n/index.ts      # EN / TR / BG / RU translations
│   │   ├── context/AuthContext.tsx
│   │   ├── utils/location.ts  # Permissions, haversine, route estimates
│   │   └── components/
│   │       ├── MapKit.tsx     # react-native-maps re-export (.native + .web split)
│   │       └── mapStyle.ts    # Custom Google Maps style JSON
│   ├── app.json               # Permissions, plugins
│   └── package.json
└── docs/screenshots/          # README images
```

---

## 🌐 API Surface

All endpoints are prefixed with `/api`. Auth uses `Authorization: Bearer <token>` (JWT or Emergent session_token — both supported).

| Method | Path | Auth | Purpose |
| ------ | ---- | ---- | ------- |
| `POST` | `/auth/register` | — | Email + password → JWT |
| `POST` | `/auth/login` | — | Email + password → JWT |
| `POST` | `/auth/google-session` | — | Exchange Emergent `session_token` |
| `GET`  | `/auth/me` | ✔ | Current user + `is_admin` |
| `POST` | `/auth/logout` | ✔ | Invalidate session |
| `GET`  | `/places?category&city` | — | List approved places |
| `GET`  | `/places/{id}` | — | Place detail + aggregated rating |
| `POST` | `/places/suggest` | ✔ | Submit a place (status=pending) |
| `GET`  | `/places/mine` | ✔ | My own submissions |
| `GET`  | `/places/{id}/reviews` | — | Reviews list |
| `POST` | `/reviews` | ✔ | Create review (rating 1–5, ≤3 base64 photos) |
| `GET`  | `/favorites` | ✔ | My favorited places |
| `POST` | `/favorites` | ✔ | Heart a place |
| `DELETE` | `/favorites/{place_id}` | ✔ | Unheart |
| `GET`  | `/tips?category` | — | Travel tips |
| `GET`  | `/weather?lat&lon` | — | Open-Meteo proxy |
| `GET`  | `/admin/suggestions` | ✔ admin | Pending submissions |
| `POST` | `/admin/places/{id}/approve` | ✔ admin | Approve a submission |

---

## 🎨 Design

- **Personality:** iOS-native clean with editorial-magazine imagery
- **Palette:** Terracotta brand (`#D2543A`), Bone-white surface (`#FDFBF9`), Moss success (`#3E7D60`), warm muted text (`#4A4A4A`). **No blues or purples** for primary brand.
- **Typography:** Plus Jakarta Sans (display) · Geist (body)
- **Spacing:** 8pt grid (4 / 8 / 12 / 16 / 24 / 32 / 48)
- **Radii:** 6 / 12 / 20 / pill
- **Icons:** Ionicons (outlined inactive, filled active)
- **Haptics:** light on tab press, medium on primary press, success on favorite toggle

Design tokens live in `frontend/src/theme.ts` and `frontend/design_guidelines.json`.

---

## 🧪 Testing

```bash
# Backend (pytest)
cd backend
pytest tests/ -v

# Lint
cd ../frontend && yarn lint
```

The full Pytest suite covers: places listing & filtering, place detail aggregation, tips, weather proxy, auth (register / login / me / logout / 401s), reviews (auth-gated, rating bounds, aggregation), and favorites CRUD.

---

## 💼 Smart Business Enhancement

The hotel detail screen splits the bottom CTA into **Get Directions** + **Book Now**. Set `EXPO_PUBLIC_BOOKING_AID=<your-booking-affiliate-id>` in `frontend/.env` and the Book button opens a Booking.com search URL pre-tagged with your affiliate ID — turning trip-planning intent into commissionable bookings without any ads.

---

## 📄 License

MIT — see `LICENSE`.

---

## 🙏 Credits

- Images: [Unsplash](https://unsplash.com) (Cappadocia balloons, Istanbul Bosphorus, Grand Bazaar) and [Pexels](https://pexels.com) (cave hotels, Turkish meze).
- Weather: [Open-Meteo](https://open-meteo.com) — free, no API key.
- Google sign-in: [Emergent](https://emergent.sh) managed OAuth.
- Bootstrapped with [Expo](https://expo.dev) on [Emergent](https://emergent.sh).

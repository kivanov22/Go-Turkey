# Turkey Explorer — Product Requirements

## Vision
A mobile travel companion for visitors to Turkey. Beautiful, image-forward discovery of attractions, hotels, and restaurants in Istanbul, Cappadocia, Antalya, Bodrum etc., with practical travel tips, interactive maps, ratings & reviews, and multi-language support.

## Core Features
- **Discover feed**: featured destination + category-filtered grid (Places / Hotels / Restaurants), weather widget for Istanbul
- **Interactive map**: pins for all places, bottom carousel of cards, tap-through to detail
- **Place Detail**: hero image, description, rating, reviews, useful tip, "Get Directions" → opens Apple/Google Maps
- **Reviews & Ratings**: 1–5 stars + comment, signed-in users
- **Favorites / Wishlist**: heart-toggle saves places; per-user list on Favorites tab
- **Share**: native Share sheet with Google Maps deep link
- **Travel Tips**: collapsible cards (Istanbulkart, taxis, mosque etiquette, money, intercity)
- **Multi-language**: English, Türkçe, Български, Русский (instant in-app switch, persisted)
- **Auth**: email/password (JWT) + Emergent Google OAuth — both work side-by-side

## Tech Stack
- Expo SDK 54, React Native 0.81, expo-router
- FastAPI + Motor (MongoDB), JWT (PyJWT) + bcrypt, httpx for Emergent OAuth & Open-Meteo weather
- react-native-maps (Google/Apple native), expo-image, expo-blur, expo-haptics

## Data Model
- `users` — `user_id`, `email`, `name`, `picture`, `password_hash?`, `auth_provider`
- `user_sessions` — Emergent Google sessions with TTL
- `places` — `place_id`, `name`, `category` (attraction|hotel|restaurant), `city`, `latitude/longitude`, `image`, `description`, `tips`, `price_level`
- `reviews` — `review_id`, `place_id`, `user_id`, `user_name`, `rating`, `comment`, `created_at`
- `favorites` — `user_id`, `place_id` (unique pair)
- `tips` — `tip_id`, `category`, `title`, `summary`, `body`, `icon`

## API Surface (all under `/api`)
- Auth: `/auth/register`, `/auth/login`, `/auth/google-session`, `/auth/me`, `/auth/logout`
- Places: `GET /places?category&city`, `GET /places/{id}`
- Reviews: `GET /places/{id}/reviews`, `POST /reviews`
- Favorites: `GET /favorites`, `POST /favorites`, `DELETE /favorites/{place_id}`
- Tips: `GET /tips?category`
- Weather: `GET /weather?lat&lon` (Open-Meteo proxy, no API key)

## Seed Data
- 12 places across Istanbul, Cappadocia, Antalya, Bodrum
- 6 travel tips spanning transport, walking, money, etiquette

## Smart Business Enhancement
**Affiliate hotel booking deep links** — Hotel detail pages now show a "Book Now" CTA next to "Get Directions" that opens a Booking.com search with `aid={EXPO_PUBLIC_BOOKING_AID}`. Set the env var to your Booking affiliate id to start earning commissions on bookings.

## v1.2 — Map filters, My Suggestions, Admin Panel, Custom Map Style
- **Custom Google Maps style** (`src/components/mapStyle.ts`) — warm bone-white landscape, terracotta highways, soft blue water, POI labels hidden for cleaner brand look. Markers color-coded per category: terracotta=attraction, blue=hotel, green=restaurant. Note: full Mapbox migration would require a Mapbox public token + native dev build (deferred — set token and we'll switch)
- **Map category filter chips** above the bottom sheet (All / Places / Hotels / Restaurants) filter pins AND the card carousel in sync
- **My Suggestions** section on Profile lists each suggestion with status badge (yellow "Pending review" / green "✓ Approved"). Tapping opens the place detail
- **Admin Panel** at `/admin` — gated by `user.is_admin` (computed server-side from `ADMIN_EMAILS` env). Lists pending suggestions with image, submitter, coords; single-tap Approve calls `POST /api/admin/places/{id}/approve` and the place becomes publicly visible immediately. `/api/auth/me` now returns `is_admin: bool`

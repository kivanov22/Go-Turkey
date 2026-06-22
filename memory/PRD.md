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
**Affiliate hotel booking deep links** — when a `hotel` place is opened, the "Get Directions" CTA can be split into "Directions / Book" where Book opens the hotel's Booking.com or Hotels.com affiliate URL (planned). This converts trip-planning intent into commissionable bookings.

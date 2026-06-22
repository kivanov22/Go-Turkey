"""Turkey Explorer backend API tests."""
import os
import uuid
import pytest
import requests

BASE_URL = os.environ.get('EXPO_PUBLIC_BACKEND_URL', 'https://explore-turkey-app.preview.emergentagent.com').rstrip('/')
API = f"{BASE_URL}/api"

TEST_EMAIL = "traveler@test.com"
TEST_PASSWORD = "Travel123!"
TEST_NAME = "Test Traveler"


@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def auth_token(session):
    # Try login first; if fails, register
    r = session.post(f"{API}/auth/login", json={"email": TEST_EMAIL, "password": TEST_PASSWORD})
    if r.status_code != 200:
        rr = session.post(f"{API}/auth/register", json={"email": TEST_EMAIL, "password": TEST_PASSWORD, "name": TEST_NAME})
        assert rr.status_code == 200, f"register failed: {rr.status_code} {rr.text}"
        return rr.json()["token"]
    return r.json()["token"]


# ---------- Places ----------
class TestPlaces:
    def test_list_places(self, session):
        r = session.get(f"{API}/places")
        assert r.status_code == 200
        data = r.json()
        assert isinstance(data, list)
        assert len(data) >= 12, f"expected >=12 seeded, got {len(data)}"
        # Check no _id leaked
        for p in data:
            assert "_id" not in p
            assert "place_id" in p

    def test_get_place_by_id(self, session):
        r = session.get(f"{API}/places/p_hagia_sophia")
        assert r.status_code == 200
        p = r.json()
        assert p["place_id"] == "p_hagia_sophia"
        assert "avg_rating" in p
        assert "review_count" in p

    def test_get_place_404(self, session):
        r = session.get(f"{API}/places/p_does_not_exist")
        assert r.status_code == 404

    def test_filter_category(self, session):
        r = session.get(f"{API}/places", params={"category": "hotel"})
        assert r.status_code == 200
        for p in r.json():
            assert p["category"] == "hotel"


# ---------- Tips ----------
class TestTips:
    def test_list_tips(self, session):
        r = session.get(f"{API}/tips")
        assert r.status_code == 200
        data = r.json()
        assert len(data) >= 6
        for t in data:
            assert "_id" not in t


# ---------- Weather ----------
class TestWeather:
    def test_weather(self, session):
        r = session.get(f"{API}/weather", params={"lat": 41.0, "lon": 29.0})
        # External; allow 502 in air-gapped but expect 200 normally
        assert r.status_code in (200, 502)
        if r.status_code == 200:
            assert "current" in r.json()


# ---------- Auth ----------
class TestAuth:
    def test_register_duplicate(self, session, auth_token):
        r = session.post(f"{API}/auth/register", json={"email": TEST_EMAIL, "password": TEST_PASSWORD, "name": TEST_NAME})
        assert r.status_code == 400

    def test_login(self, session):
        r = session.post(f"{API}/auth/login", json={"email": TEST_EMAIL, "password": TEST_PASSWORD})
        assert r.status_code == 200
        assert "token" in r.json()

    def test_login_invalid(self, session):
        r = session.post(f"{API}/auth/login", json={"email": TEST_EMAIL, "password": "wrong"})
        assert r.status_code == 401

    def test_me_no_token(self, session):
        r = session.get(f"{API}/auth/me")
        assert r.status_code == 401

    def test_me_invalid_token(self, session):
        r = session.get(f"{API}/auth/me", headers={"Authorization": "Bearer invalid.token.here"})
        assert r.status_code == 401

    def test_me_with_token(self, session, auth_token):
        r = session.get(f"{API}/auth/me", headers={"Authorization": f"Bearer {auth_token}"})
        assert r.status_code == 200
        assert r.json()["email"] == TEST_EMAIL


# ---------- Reviews ----------
class TestReviews:
    def test_unauth_review(self, session):
        r = session.post(f"{API}/reviews", json={"place_id": "p_hagia_sophia", "rating": 5, "comment": "x"})
        assert r.status_code == 401

    def test_create_review_and_aggregation(self, session, auth_token):
        headers = {"Authorization": f"Bearer {auth_token}"}
        comment = f"TEST_review_{uuid.uuid4().hex[:6]}"
        r = session.post(f"{API}/reviews", json={"place_id": "p_blue_mosque", "rating": 5, "comment": comment}, headers=headers)
        assert r.status_code == 200, r.text
        rev = r.json()
        assert rev["rating"] == 5
        assert "_id" not in rev

        # GET reviews
        lr = session.get(f"{API}/places/p_blue_mosque/reviews")
        assert lr.status_code == 200
        assert any(x["comment"] == comment for x in lr.json())

        # Verify avg_rating
        pr = session.get(f"{API}/places/p_blue_mosque")
        assert pr.status_code == 200
        assert pr.json()["review_count"] >= 1

    def test_bad_rating(self, session, auth_token):
        headers = {"Authorization": f"Bearer {auth_token}"}
        r = session.post(f"{API}/reviews", json={"place_id": "p_hagia_sophia", "rating": 9, "comment": "x"}, headers=headers)
        assert r.status_code == 400


# ---------- Favorites ----------
class TestFavorites:
    def test_unauth(self, session):
        assert session.get(f"{API}/favorites").status_code == 401
        assert session.post(f"{API}/favorites", json={"place_id": "p_hagia_sophia"}).status_code == 401
        assert session.delete(f"{API}/favorites/p_hagia_sophia").status_code == 401

    def test_crud(self, session, auth_token):
        headers = {"Authorization": f"Bearer {auth_token}"}
        # Add
        r = session.post(f"{API}/favorites", json={"place_id": "p_museum_hotel"}, headers=headers)
        assert r.status_code == 200
        # List
        r = session.get(f"{API}/favorites", headers=headers)
        assert r.status_code == 200
        assert any(p["place_id"] == "p_museum_hotel" for p in r.json())
        # Remove
        r = session.delete(f"{API}/favorites/p_museum_hotel", headers=headers)
        assert r.status_code == 200
        r = session.get(f"{API}/favorites", headers=headers)
        assert all(p["place_id"] != "p_museum_hotel" for p in r.json())

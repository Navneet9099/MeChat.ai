from datetime import timedelta

from fastapi.testclient import TestClient

from app.security import (
    create_access_token,
    decode_access_token,
    hash_password,
    verify_password,
)


def test_password_hash_and_verify() -> None:
    hashed = hash_password("SuperSecret123!")
    assert hashed != "SuperSecret123!"
    assert verify_password("SuperSecret123!", hashed) is True
    assert verify_password("WrongPassword", hashed) is False


def test_jwt_create_expiry_and_tampering() -> None:
    valid = create_access_token(subject="42")
    assert decode_access_token(valid) == "42"

    tampered = valid[:-4] + ("AAAA" if valid[-4:] != "AAAA" else "BBBB")
    assert decode_access_token(tampered) is None

    expired = create_access_token(subject="42", expires_delta=timedelta(seconds=-5))
    assert decode_access_token(expired) is None


def test_register_duplicate_and_login_flows(client: TestClient) -> None:
    reg = client.post(
        "/auth/register",
        json={"email": "Alice@Example.com", "password": "Password123!"},
    )
    assert reg.status_code == 201
    data = reg.json()
    assert data["email"] == "alice@example.com"
    assert "password_hash" not in data

    dup = client.post(
        "/auth/register",
        json={"email": "alice@example.com", "password": "Password123!"},
    )
    assert dup.status_code == 409

    bad_pw = client.post(
        "/auth/login",
        data={"username": "alice@example.com", "password": "WrongPassword!"},
    )
    bad_email = client.post(
        "/auth/login",
        data={"username": "nobody@example.com", "password": "Password123!"},
    )
    assert bad_pw.status_code == 401
    assert bad_email.status_code == 401
    assert bad_pw.json() == bad_email.json()

    ok = client.post(
        "/auth/login",
        data={"username": "ALICE@example.com", "password": "Password123!"},
    )
    assert ok.status_code == 200
    token = ok.json()["access_token"]

    me = client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["email"] == "alice@example.com"

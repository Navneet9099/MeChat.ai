from fastapi.testclient import TestClient

from tests.conftest import register_and_login


def test_conversation_crud_and_ownership(client: TestClient) -> None:
    token_a = register_and_login(client, "usera@example.com")
    token_b = register_and_login(client, "userb@example.com")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    created = client.post("/conversations", json={"mode": "english_corrector"}, headers=headers_a)
    assert created.status_code == 201
    conv = created.json()
    assert conv["title"] == "New chat"
    assert conv["mode"] == "english_corrector"
    assert "user_id" not in conv

    # User B must receive 404 on every endpoint targeting User A's conversation.
    cid = conv["id"]
    assert client.get(f"/conversations/{cid}", headers=headers_b).status_code == 404
    assert client.patch(f"/conversations/{cid}", json={"title": "x"}, headers=headers_b).status_code == 404
    assert client.delete(f"/conversations/{cid}", headers=headers_b).status_code == 404
    assert client.get(f"/conversations/{cid}/messages", headers=headers_b).status_code == 404

    patched = client.patch(f"/conversations/{cid}", json={"title": "Proofread Draft"}, headers=headers_a)
    assert patched.status_code == 200
    assert patched.json()["title"] == "Proofread Draft"

    listed_a = client.get("/conversations", headers=headers_a)
    listed_b = client.get("/conversations", headers=headers_b)
    assert listed_a.status_code == 200 and len(listed_a.json()) == 1
    assert listed_b.status_code == 200 and listed_b.json() == []

    deleted = client.delete(f"/conversations/{cid}", headers=headers_a)
    assert deleted.status_code == 204
    assert client.get(f"/conversations/{cid}", headers=headers_a).status_code == 404


def test_pagination_validation(client: TestClient) -> None:
    token = register_and_login(client, "pager@example.com")
    headers = {"Authorization": f"Bearer {token}"}

    assert client.get("/conversations?limit=0", headers=headers).status_code == 422
    assert client.get("/conversations?limit=1000", headers=headers).status_code == 422
    assert client.get("/conversations?offset=-1", headers=headers).status_code == 422

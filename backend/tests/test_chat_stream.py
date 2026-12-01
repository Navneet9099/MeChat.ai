import json

from fastapi.testclient import TestClient

from app.dependencies import get_llm_provider
from app.main import app
from tests.conftest import FakeFailingProvider, register_and_login


def _parse_sse(raw: str) -> list[tuple[str, dict[str, object]]]:
    frames = []
    for block in raw.strip().split("\n\n"):
        if not block.strip():
            continue
        event_name = ""
        data_raw = ""
        for line in block.splitlines():
            if line.startswith("event:"):
                event_name = line.split(":", 1)[1].strip()
            elif line.startswith("data:"):
                data_raw = line.split(":", 1)[1].strip()
        frames.append((event_name, json.loads(data_raw)))
    return frames


def test_stream_message_success_persists_messages_and_title(client: TestClient) -> None:
    token_a = register_and_login(client, "stream_a@example.com")
    token_b = register_and_login(client, "stream_b@example.com")
    headers_a = {"Authorization": f"Bearer {token_a}"}
    headers_b = {"Authorization": f"Bearer {token_b}"}

    conv = client.post("/conversations", json={}, headers=headers_a).json()
    cid = conv["id"]

    # Ownership and validation checks happen before streaming starts.
    other_resp = client.post(
        f"/conversations/{cid}/messages",
        json={"content": "hi"},
        headers=headers_b,
    )
    assert other_resp.status_code == 404
    empty_resp = client.post(
        f"/conversations/{cid}/messages",
        json={"content": "   "},
        headers=headers_a,
    )
    assert empty_resp.status_code == 422

    resp = client.post(
        f"/conversations/{cid}/messages",
        json={"content": "Hello MeChat"},
        headers=headers_a,
    )
    assert resp.status_code == 200
    events = _parse_sse(resp.text)
    names = [name for name, _ in events]
    assert names[0] == "start"
    assert names.count("token") == 2
    assert "title" in names
    assert names[-1] == "done"

    msgs = client.get(f"/conversations/{cid}/messages", headers=headers_a).json()
    assert len(msgs) == 2
    assert msgs[0]["role"] == "user" and msgs[0]["model"] is None
    assert msgs[1]["role"] == "assistant" and msgs[1]["content"] == "Hello from fake AI!"
    assert msgs[1]["model"] == "fake-gemini-test"


def test_stream_message_provider_error_emits_error_event(client: TestClient) -> None:
    token = register_and_login(client, "fail@example.com")
    headers = {"Authorization": f"Bearer {token}"}
    cid = client.post("/conversations", json={}, headers=headers).json()["id"]

    app.dependency_overrides[get_llm_provider] = lambda: FakeFailingProvider()
    resp = client.post(
        f"/conversations/{cid}/messages",
        json={"content": "Trigger failure"},
        headers=headers,
    )
    assert resp.status_code == 200
    events = _parse_sse(resp.text)
    names = [name for name, _ in events]
    assert names[0] == "start"
    assert "error" in names
    err_payload = dict(events[-1][1])
    assert "busy" in str(err_payload["message"]).lower()

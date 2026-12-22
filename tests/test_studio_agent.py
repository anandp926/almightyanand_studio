import json
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

from agents import studio_agent
from agents.studio_agent import StudioAgent

IST = ZoneInfo("Asia/Kolkata")


def test_schedule_and_cancel(tmp_path, monkeypatch):
    monkeypatch.setattr(studio_agent, "SCHEDULES_PATH", tmp_path / "schedules.json")
    agent = StudioAgent(dry_run=True)

    run_at = (datetime.now(IST) + timedelta(minutes=5)).isoformat()
    created = agent.execute_tool("schedule_task", {
        "label": "Make Part 4",
        "instruction": "Create Mahabharat Part 4 anime Short",
        "run_at_iso": run_at,
    })
    assert created["ok"] is True
    sid = created["schedule"]["id"]

    listed = agent.execute_tool("list_schedules", {})
    assert listed["count"] == 1 and listed["schedules"][0]["id"] == sid

    cancelled = agent.execute_tool("cancel_schedule", {"schedule_id": sid})
    assert cancelled["ok"] is True
    assert agent.execute_tool("list_schedules", {})["count"] == 0


def test_due_schedule_executes_via_agent(tmp_path, monkeypatch):
    monkeypatch.setattr(studio_agent, "SCHEDULES_PATH", tmp_path / "schedules.json")
    sent = []
    agent = StudioAgent(dry_run=True, notify_fn=sent.append)
    monkeypatch.setattr(agent, "handle_turn", lambda text: f"RAN: {text}")

    past_iso = (datetime.now(IST) - timedelta(minutes=1)).isoformat()
    agent.execute_tool("schedule_task", {
        "label": "Analytics check",
        "instruction": "Fetch latest YouTube analytics",
        "run_at_iso": past_iso,
    })
    outs = agent.check_due_schedules()
    assert len(outs) == 1 and "Analytics check" in outs[0] and len(sent) == 1
    assert agent.execute_tool("list_schedules", {})["count"] == 0


def test_handle_turn_tool_loop(tmp_path, monkeypatch):
    monkeypatch.setattr(studio_agent, "CHAT_MEMORY_PATH", tmp_path / "chat.json")
    monkeypatch.setattr(studio_agent, "QUEUE_PATH", tmp_path / "queue.json")
    (tmp_path / "queue.json").write_text(json.dumps([{"production_id": "p1", "title": "Test #Shorts"}]))

    agent = StudioAgent(dry_run=True)
    calls = iter([
        {"candidates": [{"content": {"role": "model", "parts": [{"functionCall": {"name": "get_queue", "args": {}}}]}}]},
        {"candidates": [{"content": {"role": "model", "parts": [{"text": "Queue mein 1 video hai: Test #Shorts"}]}}]},
    ])
    monkeypatch.setattr(agent, "_call_vertex", lambda contents: next(calls))

    reply = agent.handle_turn("queue mein kya hai?")
    assert "Test #Shorts" in reply
    hist = json.loads((tmp_path / "chat.json").read_text())
    assert len(hist) == 2


def test_long_term_memory_remember_recall_forget(tmp_path, monkeypatch):
    monkeypatch.setattr(studio_agent, "DB_PATH", tmp_path / "mem.db")
    agent = StudioAgent(dry_run=True)

    r1 = agent.execute_tool("remember", {
        "key": "mythic_duration",
        "value": "Always keep mythic anime Shorts >45 seconds",
        "category": "rule",
    })
    assert r1["ok"] is True

    recalled = agent.execute_tool("recall", {"query": "mythic"})
    assert recalled["count"] == 1 and "45 seconds" in recalled["facts"][0]["value"]
    assert "mythic_duration" in agent._format_long_term_memory()

    f1 = agent.execute_tool("forget", {"key": "mythic_duration"})
    assert f1["ok"] is True
    assert agent.execute_tool("recall", {})["count"] == 0


def test_update_config_blocks_traversal(tmp_path, monkeypatch):
    monkeypatch.setattr(studio_agent, "STUDIO_ROOT", tmp_path)
    cfg_dir = tmp_path / "configs"
    cfg_dir.mkdir()
    (cfg_dir / "sample.json").write_text(json.dumps({"pillars": {"mythic": {"words": 140}}}))
    agent = StudioAgent(dry_run=True)

    ok = agent.execute_tool("update_config", {
        "filename": "sample.json",
        "key_path": "pillars.mythic.words",
        "value_json": "175",
    })
    assert ok["ok"] is True
    assert json.loads((cfg_dir / "sample.json").read_text())["pillars"]["mythic"]["words"] == 175

    bad = agent.execute_tool("update_config", {
        "filename": "../.env",
        "key_path": "x",
        "value_json": "1",
    })
    assert bad["ok"] is False


def test_handle_turn_falls_back_to_groq_when_vertex_fails(tmp_path, monkeypatch):
    monkeypatch.setattr(studio_agent, "CHAT_MEMORY_PATH", tmp_path / "chat.json")
    agent = StudioAgent(dry_run=True)

    def boom(contents):
        raise RuntimeError("Vertex HTTP 503")

    monkeypatch.setattr(agent, "_call_vertex", boom)
    monkeypatch.setattr(
        agent,
        "_call_groq_fallback",
        lambda contents: {"candidates": [{"content": {"role": "model", "parts": [{"text": "Groq backup reply!"}]}}]},
    )
    reply = agent.handle_turn("hi")
    assert reply == "Groq backup reply!"


def test_call_vertex_refreshes_token_on_401(monkeypatch):
    import io
    import urllib.error

    tokens = iter(["stale-tok", "fresh-tok"])
    monkeypatch.setattr(studio_agent, "_get_vertex_token", lambda: next(tokens))

    seen_auth = []

    class FakeResp:
        def __init__(self, body):
            self._buf = io.BytesIO(body)

        def read(self):
            return self._buf.read()

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    def fake_urlopen(req, timeout=90):
        auth = req.get_header("Authorization")
        seen_auth.append(auth)
        if auth == "Bearer stale-tok":
            raise urllib.error.HTTPError(req.full_url, 401, "Unauthorized", {}, None)
        return FakeResp(json.dumps({"candidates": [{"content": {"role": "model", "parts": [{"text": "ok"}]}}]}).encode())

    monkeypatch.setattr(studio_agent.urllib.request, "urlopen", fake_urlopen)
    agent = StudioAgent(dry_run=True)
    agent.project = "test-proj"
    res = agent._call_vertex([{"role": "user", "parts": [{"text": "hi"}]}])
    assert res["candidates"][0]["content"]["parts"][0]["text"] == "ok"
    assert seen_auth == ["Bearer stale-tok", "Bearer fresh-tok"]


def test_call_groq_fallback_tries_20b_on_404(monkeypatch):
    import io
    import urllib.error

    monkeypatch.setattr(studio_agent, "env", lambda k, d="": "fake-key" if k == "GROQ_API_KEY" else d)
    seen_models = []

    class FakeResp:
        def __init__(self, body):
            self._buf = io.BytesIO(body)

        def read(self):
            return self._buf.read()

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

    def fake_urlopen(req, timeout=60):
        body = json.loads(req.data.decode("utf-8"))
        seen_models.append(body["model"])
        if body["model"] == "openai/gpt-oss-120b":
            raise urllib.error.HTTPError(req.full_url, 404, "Not Found", {}, None)
        return FakeResp(json.dumps({"choices": [{"message": {"content": "from-20b"}}]}).encode())

    monkeypatch.setattr(studio_agent.urllib.request, "urlopen", fake_urlopen)
    agent = StudioAgent(dry_run=True)
    res = agent._call_groq_fallback([{"role": "user", "parts": [{"text": "hi"}]}])
    assert seen_models == ["openai/gpt-oss-120b", "openai/gpt-oss-20b"]
    assert res["candidates"][0]["content"]["parts"][0]["text"] == "from-20b"

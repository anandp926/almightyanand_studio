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

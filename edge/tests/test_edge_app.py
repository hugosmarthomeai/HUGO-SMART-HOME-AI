from __future__ import annotations

from pathlib import Path
from starlette.testclient import TestClient

from hugo_server.config import EdgeSettings
from hugo_server.main import create_app


def test_factory_state_and_shadow_mode_default(tmp_path: Path) -> None:
    db_path = tmp_path / "factory_edge.db"
    cfg = EdgeSettings(edge_db_path=db_path)
    app = create_app(cfg)
    client = TestClient(app)

    health = client.get("/health")
    assert health.status_code == 200
    h_data = health.json()
    assert h_data["status"] == "ok"
    assert h_data["db_integrity"] is True
    assert h_data["shadow_mode"] is True

    status = client.get("/api/v1/box/status")
    assert status.status_code == 200
    s_data = status.json()
    assert s_data["provisioned"] is False
    assert s_data["home_id"] is None
    assert s_data["managed_devices"] == 0
    assert s_data["shadow_mode"] is True


def test_modules_report_honest_inactive_status_without_fake_data(tmp_path: Path) -> None:
    db_path = tmp_path / "modules_edge.db"
    app = create_app(EdgeSettings(edge_db_path=db_path))
    client = TestClient(app)

    res = client.get("/api/v1/modules")
    assert res.status_code == 200
    modules = res.json()["modules"]
    assert len(modules) == 9
    assert all(m["state"] != "active" for m in modules)

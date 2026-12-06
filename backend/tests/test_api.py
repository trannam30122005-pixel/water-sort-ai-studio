from fastapi.testclient import TestClient

from backend.main import app


def test_health_and_levels_scoping_and_cap():
    with TestClient(app) as client:
        r = client.get("/api/health")
        assert r.status_code == 200 and r.json()["status"] == "ok"
        r_lvls = client.get("/api/levels?player_id=tester-1")
        assert r_lvls.status_code == 200 and len(r_lvls.json()) >= 30

        payload = {
            "name": "Cap",
            "tubes": [[0, 0, 1, 1], [1, 1, 0, 0], [], []],
            "mystery_counts": [0, 0, 0, 0],
            "owner_player_id": "tester-cap-unique",
        }
        # Clean check: save up to 20 custom levels; 21st must return 400
        existing = [
            l for l in client.get("/api/levels?player_id=tester-cap-unique").json() if l["is_custom"]
        ]
        for i in range(len(existing), 20):
            resp = client.post("/api/levels", json={**payload, "name": f"Cap {i}"})
            assert resp.status_code == 200
        assert client.post("/api/levels", json={**payload, "name": "Cap 21"}).status_code == 400

        other_names = [l["name"] for l in client.get("/api/levels?player_id=visitor-b").json()]
        assert "Cap 0" not in other_names


def test_telemetry_flows_into_human_analytics():
    with TestClient(app) as client:
        r = client.post(
            "/api/telemetry/session",
            json={
                "player_id": "human-demo-1",
                "level_id": 1,
                "won": True,
                "gave_up": False,
                "deadlock_hit": False,
                "moves_count": 5,
                "optimal_moves": 4,
                "duration_sec": 12.5,
                "undo_count": 0,
                "restart_count": 0,
                "hint_count": 1,
                "extra_tube_used": 0,
            },
        )
        assert r.status_code == 200
        ov = client.get("/api/analytics/overview?source=human").json()
        assert ov["summary"]["total_sessions"] >= 1


def test_unsolvable_analyze_and_video_path_traversal_blocked():
    with TestClient(app) as client:
        bad = client.post(
            "/api/levels/analyze",
            json={
                "tubes": [[0, 1, 0, 1], [1, 0, 1, 0], [2, 2, 2, 2], [3, 3, 3, 3]],
                "mystery_counts": [0, 0, 0, 0],
            },
        )
        assert bad.status_code == 200 and bad.json()["solvable"] is False

        trav = client.get("/api/genai/videos/..%2F..%2Fdata%2Fwatersort.db")
        assert trav.status_code in (400, 404)

        ml_info = client.get("/api/ml/model-info")
        assert ml_info.status_code == 200 and ml_info.json()["churn_predictor"]["roc_auc"] >= 0.75


def test_review_fixes_malformed_ai_and_custom_level_get_isolation():
    with TestClient(app) as client:
        # Finding #1: Malformed board (impossible color counts) must return HTTP 422 fast on AI endpoints
        bad_board = {
            "tubes": [[0, 1, 2, 3], [1, 2, 3, 4], [2, 3, 4, 5], [3, 4, 5, 6], [4, 5, 6, 7], [5, 6, 7, 0], [6, 7, 0, 1], [7, 0, 1], [], []],
            "mystery_counts": [0] * 10,
        }
        assert client.post("/api/ai/solve", json={**bad_board, "agent": "astar"}).status_code == 422
        assert client.post("/api/ai/hint", json=bad_board).status_code == 422
        assert client.post("/api/ai/playtest", json={**bad_board, "episodes_per_bot": 2}).status_code == 422

        # Finding #2: GET /api/levels/{id} must isolate custom levels by player_id
        saved = client.post(
            "/api/levels",
            json={
                "name": "Private Craft",
                "tubes": [[0, 0, 1, 1], [1, 1, 0, 0], [], []],
                "mystery_counts": [0, 0, 0, 0],
                "owner_player_id": "owner-secret-1",
            },
        )
        assert saved.status_code == 200
        lid = saved.json()["id"]
        assert client.get(f"/api/levels/{lid}?player_id=owner-secret-1").status_code == 200
        assert client.get(f"/api/levels/{lid}?player_id=intruder-2").status_code == 404
        assert client.get(f"/api/levels/{lid}").status_code == 404

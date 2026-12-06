from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from backend.db.models import Base, LevelRecord, PlaySessionRecord
from backend.db.seed import seed_if_empty
from backend.engine.watersort import WaterSortState
from backend.ml.predictors import ChurnMLPredictor, LevelDifficultyMLPredictor, get_ml_model_info


def test_db_seeding_and_custom_level_isolation():
    engine = create_engine("sqlite:///:memory:")
    Base.metadata.create_all(engine)
    db = sessionmaker(bind=engine)()
    seed_if_empty(db)
    assert db.query(LevelRecord).filter_by(is_custom=False).count() == 30
    assert db.query(PlaySessionRecord).filter_by(source="synthetic").count() == 5000

    db.add(
        LevelRecord(
            name="A1",
            difficulty_tier="custom",
            capacity=4,
            tubes_json="[[0,0,0,0],[],[],[]]",
            mystery_json="[0,0,0,0]",
            optimal_moves=0,
            ai_difficulty_score=5.0,
            is_custom=True,
            owner_player_id="player-A",
        )
    )
    db.commit()
    vis_b = (
        db.query(LevelRecord)
        .filter((LevelRecord.is_custom == False) | (LevelRecord.owner_player_id == "player-B"))  # noqa: E712
        .count()
    )
    assert vis_b == 30


def test_ml_predictors_return_valid_bounds_and_importances():
    lvl_pred = LevelDifficultyMLPredictor.load_default()
    s = WaterSortState.from_lists([[0, 1, 2, 0], [1, 2, 0, 1], [2, 0, 1, 2], [], []])
    out = lvl_pred.predict(s)
    assert 0.0 <= out["expected_fail_rate"] <= 1.0
    assert 0.0 <= out["expected_extra_tube_rate"] <= 1.0
    assert len(out["feature_importances"]) >= 5

    churn_pred = ChurnMLPredictor.load_default()
    c_out = churn_pred.predict(
        {
            "recent_loss_streak": 5,
            "recent_win_rate": 0.15,
            "avg_moves_over_optimal": 2.1,
            "deadlock_rate": 0.7,
            "undo_per_level": 4.0,
            "restart_per_level": 3.5,
            "extra_tube_used_rate": 0.6,
            "avg_duration_sec": 140.0,
            "highest_level_reached": 12,
        }
    )
    assert 0.5 <= c_out["churn_probability"] <= 1.0
    assert c_out["recommended_action"]

    info = get_ml_model_info()
    assert info["level_predictor"]["corpus_size"] >= 300
    assert info["churn_predictor"]["roc_auc"] >= 0.75

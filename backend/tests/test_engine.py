from backend.engine.watersort import CAPACITY, MAX_TUBES, MIN_TUBES, WaterSortState, validate_level
from backend.engine.features import extract_structural_features


def test_basic_pour_and_win():
    s = WaterSortState.from_lists([[0, 0, 1, 1], [1, 1, 0, 0], []])
    assert (0, 2) in s.legal_moves()
    s1, poured = s.apply_move(0, 2)
    assert poured == 2
    assert s1.tubes == ((0, 0), (1, 1, 0, 0), (1, 1))
    s2, poured2 = s1.apply_move(1, 0)
    assert poured2 == 2
    s3, poured3 = s2.apply_move(1, 2)
    assert poured3 == 2
    assert s3.is_won()


def test_mystery_visible_only_pour_boundary():
    # Tube 0 has [0 (hidden), 0 (visible), 1 (visible)]; Tube 1 empty; Tube 3 has [0]
    s = WaterSortState.from_lists(
        [[0, 0, 1], [], [1, 1, 1, 0], [0]],
        mystery_counts=[1, 0, 0, 0],
    )
    assert s.visible_tubes()[0] == [-1, 0, 1]
    s1, p1 = s.apply_move(0, 1)  # pours visible '1'
    assert p1 == 1 and s1.mystery_counts[0] == 1
    s2, p2 = s1.apply_move(0, 3)  # pours ONLY visible middle '0', stops at '?' boundary!
    assert p2 == 1
    assert s2.tubes[0] == (0,)
    assert s2.mystery_counts[0] == 0  # bottom '0' is now revealed!
    assert s2.visible_tubes()[0] == [0]


def test_deadlock_and_extra_tube():
    s = WaterSortState.from_lists([[0, 1, 0, 1], [1, 0, 1, 0], [2, 2, 2, 2], [3, 3, 3, 3]])
    assert s.is_deadlock()
    s_boost = s.add_empty_tube()
    assert len(s_boost.tubes) == 5
    assert not s_boost.is_deadlock()


def test_validate_level_catches_bad_color_counts():
    errs = validate_level([[0, 0, 0], [1, 1, 1, 1], [], []])
    assert any("4" in e for e in errs)
    assert validate_level([[0, 0, 1, 1], [1, 1, 0, 0], [], []]) == []


def test_structural_features_keys_and_bounds():
    s = WaterSortState.from_lists(
        [[0, 1, 2, 0], [1, 2, 0, 1], [2, 0, 1, 2], [], []],
        mystery_counts=[2, 0, 0, 0, 0],
    )
    feats = extract_structural_features(s)
    assert feats["num_colors"] == 3
    assert feats["num_tubes"] == 5
    assert feats["empty_tubes"] == 2
    assert 0.0 < feats["mystery_ratio"] < 1.0
    assert feats["color_entropy"] > 0.0
    assert feats["color_transitions"] > 0
    assert CAPACITY == 4 and MIN_TUBES == 4 and MAX_TUBES == 14

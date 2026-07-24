"""Tests for scoring/compute.py pure functions."""

import math
import pytest
from scoring.compute import (
    DECAY_LAMBDA,
    decay_weight,
    grade_from_score,
    per_capita_rate,
    score_from_per_capita,
    severity_weight,
)


class TestDecayWeight:
    def test_no_decay_at_zero(self):
        assert decay_weight(0) == pytest.approx(1.0)

    def test_half_at_90_days(self):
        assert decay_weight(90) == pytest.approx(0.5, rel=1e-4)

    def test_quarter_at_180_days(self):
        assert decay_weight(180) == pytest.approx(0.25, rel=1e-4)

    def test_monotone_decreasing(self):
        weights = [decay_weight(d) for d in [0, 30, 60, 90, 180, 365]]
        assert weights == sorted(weights, reverse=True)

    def test_never_negative(self):
        assert decay_weight(10_000) >= 0


class TestSeverityWeight:
    def test_violent(self):
        assert severity_weight("violent") == 5

    def test_property(self):
        assert severity_weight("property") == 2

    def test_qol(self):
        assert severity_weight("qol") == 1

    def test_exclude_is_zero(self):
        assert severity_weight("exclude") == 0

    def test_unknown_is_zero(self):
        assert severity_weight("garbage") == 0


class TestPerCapitaRate:
    def test_basic(self):
        # 1.0 raw score, 500 residents → 1.0 / (500/1000) = 2.0 per 1k
        assert per_capita_rate(1.0, 500) == pytest.approx(2.0)

    def test_zero_population_returns_zero(self):
        assert per_capita_rate(500.0, 0) == 0.0

    def test_negative_population_returns_zero(self):
        assert per_capita_rate(500.0, -1) == 0.0

    def test_per_thousand(self):
        # 100 raw score, 1000 residents → 100 per 1k
        assert per_capita_rate(100.0, 1000) == pytest.approx(100.0)


class TestScoreFromPerCapita:
    def test_zero_incidents_is_100(self):
        assert score_from_per_capita(0.0, 10.0) == pytest.approx(100.0)

    def test_at_citywide_baseline_is_50(self):
        # per_capita == baseline → ratio = 1/2 → score = 50
        baseline = 10.0
        assert score_from_per_capita(baseline, baseline) == pytest.approx(50.0)

    def test_at_double_baseline_is_zero(self):
        baseline = 10.0
        assert score_from_per_capita(2 * baseline, baseline) == pytest.approx(0.0)

    def test_above_double_clamped_to_zero(self):
        assert score_from_per_capita(1000.0, 1.0) == 0.0

    def test_zero_baseline_returns_100(self):
        assert score_from_per_capita(999.0, 0.0) == 100.0

    def test_range_0_to_100(self):
        for pc in [0, 1, 5, 10, 20, 100]:
            s = score_from_per_capita(pc, 10.0)
            assert 0.0 <= s <= 100.0


class TestGradeFromScore:
    def test_a_at_90(self):
        assert grade_from_score(90.0) == "A"

    def test_a_at_100(self):
        assert grade_from_score(100.0) == "A"

    def test_b_at_80(self):
        assert grade_from_score(80.0) == "B"

    def test_b_at_89(self):
        assert grade_from_score(89.9) == "B"

    def test_c_at_70(self):
        assert grade_from_score(70.0) == "C"

    def test_d_at_60(self):
        assert grade_from_score(60.0) == "D"

    def test_f_below_60(self):
        assert grade_from_score(59.9) == "F"

    def test_f_at_zero(self):
        assert grade_from_score(0.0) == "F"


class TestComposedScoring:
    """End-to-end formula: two incidents, known ages, known severity."""

    def test_two_violent_incidents_score(self):
        # violent weight=5, one fresh (0 days), one at half-life (90 days)
        raw = 5 * decay_weight(0) + 5 * decay_weight(90)
        # raw ≈ 5 + 2.5 = 7.5
        assert raw == pytest.approx(7.5, rel=1e-3)

        pc = per_capita_rate(raw, 200)  # 200 residents → 37.5 per 1k
        assert pc == pytest.approx(37.5, rel=1e-3)

        # citywide_baseline = 10.0
        score = score_from_per_capita(pc, 10.0)
        # ratio = 37.5/20 = 1.875 > 1 → score = 0
        assert score == 0.0
        assert grade_from_score(score) == "F"

    def test_single_qol_old_incident_scores_well(self):
        # qol weight=1, 270 days old (3 half-lives) → weight ≈ 0.125
        raw = 1 * decay_weight(270)
        assert raw == pytest.approx(0.125, rel=1e-3)

        pc = per_capita_rate(raw, 500)
        # 0.125 / 0.5 = 0.25 per 1k
        assert pc == pytest.approx(0.25, rel=1e-3)

        # citywide_baseline = 5.0
        score = score_from_per_capita(pc, 5.0)
        # ratio = 0.25/10 = 0.025 → score = 97.5
        assert score == pytest.approx(97.5, rel=1e-3)
        assert grade_from_score(score) == "A"

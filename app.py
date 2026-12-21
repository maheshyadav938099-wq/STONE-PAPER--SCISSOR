"""
Stone, Paper, Scissors — Flask Backend
Supports both Vs CPU (with selectable difficulty & high-streak tracking)
and Vs Friend (local 2-player duels) with session persistence.
"""

import os
import random
from dotenv import load_dotenv
load_dotenv()
from typing import Any, Dict, List, Optional, Tuple

from flask import Flask, jsonify, render_template, request, session

app = Flask(__name__)

# Use an environment variable in production; keep a stable fallback for local dev
# so session cookies survive debug reloads.
app.config["SECRET_KEY"] = os.environ.get("SECRET_KEY", "dev-fallback-key")
app.config["SESSION_COOKIE_HTTPONLY"] = True
app.config["SESSION_COOKIE_SAMESITE"] = "Lax"

CHOICES = ("stone", "paper", "scissors")
DIFFICULTIES = ("easy", "normal", "hard")
MODES: Dict[str, Optional[int]] = {
    "best_of_3": 2,  # First to 2 wins
    "best_of_5": 3,  # First to 3 wins
    "endless": None,  # No match limit
}
MAX_HISTORY = 5
MAX_NAME_LEN = 18

WIN_VERBS: Dict[Tuple[str, str], str] = {
    ("stone", "scissors"): "crushes",
    ("paper", "stone"): "covers",
    ("scissors", "paper"): "cuts",
}

WIN_MESSAGES: Dict[Tuple[str, str], str] = {
    ("stone", "scissors"): "Stone crushes Scissors!",
    ("paper", "stone"): "Paper covers Stone!",
    ("scissors", "paper"): "Scissors cuts Paper!",
}

BEATS: Dict[str, str] = {
    "stone": "scissors",
    "paper": "stone",
    "scissors": "paper",
}

COUNTERS: Dict[str, str] = {
    "stone": "paper",
    "paper": "scissors",
    "scissors": "stone",
}


def _safe_int(value: Any, default: int = 0) -> int:
    """Safely coerce a session value to a non-negative int."""
    try:
        parsed = int(value)
        return parsed if parsed >= 0 else default
    except (TypeError, ValueError):
        return default


def _clean_name(raw: Any, fallback: str) -> str:
    """Sanitize a player display name safely."""
    if not isinstance(raw, str):
        return fallback
    cleaned = " ".join(raw.strip().split())
    if not cleaned:
        return fallback
    return cleaned[:MAX_NAME_LEN]


def _default_cpu_state(
    mode: str = "best_of_3",
    high_streak: int = 0,
    difficulty: str = "easy",
) -> Dict[str, Any]:
    return {
        "player": 0,
        "computer": 0,
        "draws": 0,
        "streak": 0,
        "high_streak": high_streak,
        "history": [],
        "player_moves": [],  # Recent moves used by Tactician/Rival CPU AI
        "round_number": 0,
        "mode": mode if mode in MODES else "best_of_3",
        "difficulty": difficulty if difficulty in DIFFICULTIES else "easy",
        "match_over": False,
        "match_winner": None,
    }


def _default_pvp_state(
    mode: str = "best_of_3",
    p1_name: str = "Player 1",
    p2_name: str = "Player 2",
) -> Dict[str, Any]:
    return {
        "p1": 0,
        "p2": 0,
        "draws": 0,
        "p1_name": _clean_name(p1_name, "Player 1"),
        "p2_name": _clean_name(p2_name, "Player 2"),
        "history": [],
        "round_number": 0,
        "mode": mode if mode in MODES else "best_of_3",
        "match_over": False,
        "match_winner": None,
    }


def _get_cpu_state() -> Dict[str, Any]:
    raw = session.get("game_state")
    if not isinstance(raw, dict):
        state = _default_cpu_state()
        session["game_state"] = state
        session.modified = True
        return state

    defaults = _default_cpu_state(
        mode=raw.get("mode", "best_of_3"),
        high_streak=_safe_int(raw.get("high_streak"), 0),
        difficulty=raw.get("difficulty", "easy"),
    )
    for key, value in defaults.items():
        raw.setdefault(key, value)

    if raw["mode"] not in MODES:
        raw["mode"] = "best_of_3"
    if raw["difficulty"] not in DIFFICULTIES:
        raw["difficulty"] = "easy"

    raw["player"] = _safe_int(raw.get("player"), 0)
    raw["computer"] = _safe_int(raw.get("computer"), 0)
    raw["draws"] = _safe_int(raw.get("draws"), 0)
    raw["streak"] = _safe_int(raw.get("streak"), 0)
    raw["high_streak"] = _safe_int(raw.get("high_streak"), 0)
    raw["round_number"] = _safe_int(raw.get("round_number"), 0)
    raw["match_over"] = bool(raw.get("match_over", False))
    raw["history"] = list(raw.get("history", []))[:MAX_HISTORY] if isinstance(raw.get("history"), list) else []
    raw["player_moves"] = list(raw.get("player_moves", []))[-20:] if isinstance(raw.get("player_moves"), list) else []
    return raw


def _get_pvp_state() -> Dict[str, Any]:
    raw = session.get("pvp_state")
    if not isinstance(raw, dict):
        state = _default_pvp_state()
        session["pvp_state"] = state
        session.modified = True
        return state

    defaults = _default_pvp_state(
        mode=raw.get("mode", "best_of_3"),
        p1_name=raw.get("p1_name", "Player 1"),
        p2_name=raw.get("p2_name", "Player 2"),
    )
    for key, value in defaults.items():
        raw.setdefault(key, value)

    if raw["mode"] not in MODES:
        raw["mode"] = "best_of_3"

    raw["p1"] = _safe_int(raw.get("p1"), 0)
    raw["p2"] = _safe_int(raw.get("p2"), 0)
    raw["draws"] = _safe_int(raw.get("draws"), 0)
    raw["round_number"] = _safe_int(raw.get("round_number"), 0)
    raw["match_over"] = bool(raw.get("match_over", False))
    raw["p1_name"] = _clean_name(raw.get("p1_name"), "Player 1")
    raw["p2_name"] = _clean_name(raw.get("p2_name"), "Player 2")
    raw["history"] = list(raw.get("history", []))[:MAX_HISTORY] if isinstance(raw.get("history"), list) else []
    return raw


def _serialize_cpu_state(state: Dict[str, Any]) -> Dict[str, Any]:
    mode = state["mode"]
    return {
        "opponent": "cpu",
        "scores": {
            "player": state["player"],
            "computer": state["computer"],
            "draws": state["draws"],
            "streak": state["streak"],
            "high_streak": state["high_streak"],
        },
        "history": state["history"][:MAX_HISTORY],
        "mode": mode,
        "difficulty": state["difficulty"],
        "target_wins": MODES[mode],
        "round_number": state["round_number"],
        "match_over": state["match_over"],
        "match_winner": state["match_winner"],
    }


def _serialize_pvp_state(state: Dict[str, Any]) -> Dict[str, Any]:
    mode = state["mode"]
    return {
        "opponent": "friend",
        "scores": {
            "p1": state["p1"],
            "p2": state["p2"],
            "draws": state["draws"],
        },
        "p1_name": state["p1_name"],
        "p2_name": state["p2_name"],
        "history": state["history"][:MAX_HISTORY],
        "mode": mode,
        "target_wins": MODES[mode],
        "round_number": state["round_number"],
        "match_over": state["match_over"],
        "match_winner": state["match_winner"],
    }


def _choose_cpu_move(difficulty: str, recent_moves: List[str]) -> str:
    """
    Pick the CPU move based on selected difficulty:
    - easy (Casual): pure random
    - normal (Tactician): counters the player's most frequent recent move 45% of the time
    - hard (Rival): spots repeated moves & frequent transitions to counter 65% of the time
    """
    if difficulty == "easy" or len(recent_moves) < 2:
        return random.choice(CHOICES)

    if difficulty == "normal":
        if random.random() < 0.45:
            counts = {c: recent_moves.count(c) for c in CHOICES}
            top = max(counts.values())
            candidates = [c for c, count in counts.items() if count == top]
            return COUNTERS[random.choice(candidates)]
        return random.choice(CHOICES)

    # hard ("Rival"): check transition from last move first, else frequency bias
    if random.random() < 0.65:
        last_move = recent_moves[-1]
        followers: Dict[str, int] = {c: 0 for c in CHOICES}
        for i in range(len(recent_moves) - 1):
            if recent_moves[i] == last_move:
                followers[recent_moves[i + 1]] += 1
        top_follow = max(followers.values())
        if top_follow > 0:
            candidates = [c for c, count in followers.items() if count == top_follow]
        else:
            counts = {c: recent_moves.count(c) for c in CHOICES}
            top = max(counts.values())
            candidates = [c for c, count in counts.items() if count == top]
        return COUNTERS[random.choice(candidates)]

    return random.choice(CHOICES)


def _determine_round(choice_a: str, choice_b: str) -> Tuple[str, str]:
    """Return (result, message) from side A's perspective."""
    if choice_a == choice_b:
        return "draw", f"Both chose {choice_a.title()} — deadlock!"
    if BEATS[choice_a] == choice_b:
        return "win", WIN_MESSAGES[(choice_a, choice_b)]
    return "lose", WIN_MESSAGES[(choice_b, choice_a)]


def _validate_choice(value: Any, field_name: str = "choice") -> Tuple[Optional[str], Optional[str]]:
    if not isinstance(value, str):
        return None, f"Invalid '{field_name}'. Must be one of: stone, paper, scissors."
    normalized = value.strip().lower()
    if normalized not in CHOICES:
        return None, f"Unknown {field_name} '{value}'. Allowed: stone, paper, scissors."
    return normalized, None


def _validate_mode(value: Any, fallback: str) -> Tuple[Optional[str], Optional[str]]:
    if value is None:
        return fallback, None
    if not isinstance(value, str):
        return None, "Invalid 'mode'. Must be one of: best_of_3, best_of_5, endless."
    normalized = value.strip().lower()
    if normalized not in MODES:
        return None, f"Unknown mode '{value}'. Allowed: best_of_3, best_of_5, endless."
    return normalized, None


@app.route("/", methods=["GET"])
def index():
    """Serve the main game arena with server-synced CPU and Friend states."""
    cpu_state = _serialize_cpu_state(_get_cpu_state())
    pvp_state = _serialize_pvp_state(_get_pvp_state())
    return render_template(
        "index.html",
        initial_cpu_state=cpu_state,
        initial_pvp_state=pvp_state,
    )


@app.route("/api/play", methods=["POST"])
def api_play():
    """Play a round against the CPU."""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Invalid JSON body. Expected an object with 'choice'."}), 400

    player_choice, err = _validate_choice(payload.get("choice"), "choice")
    if err:
        return jsonify({"error": err}), 400

    state = _get_cpu_state()

    mode, err = _validate_mode(payload.get("mode"), state["mode"])
    if err:
        return jsonify({"error": err}), 400

    raw_diff = payload.get("difficulty")
    if raw_diff is None:
        difficulty = state["difficulty"]
    elif not isinstance(raw_diff, str) or raw_diff.strip().lower() not in DIFFICULTIES:
        return jsonify({"error": "Invalid 'difficulty'. Allowed: easy, normal, hard."}), 400
    else:
        difficulty = raw_diff.strip().lower()

    if mode != state["mode"]:
        state = _default_cpu_state(
            mode=mode,
            high_streak=state["high_streak"],
            difficulty=difficulty,
        )
    elif state["match_over"]:
        return (
            jsonify({"error": "Match is already over. Please reset to start a new match."}),
            400,
        )
    else:
        state["difficulty"] = difficulty

    # Predict/pick CPU move BEFORE recording this round's player move
    computer_choice = _choose_cpu_move(difficulty, state["player_moves"])
    state["player_moves"] = (state["player_moves"] + [player_choice])[-20:]

    result, message = _determine_round(player_choice, computer_choice)
    state["round_number"] += 1

    if result == "win":
        state["player"] += 1
        state["streak"] += 1
        if state["streak"] > state["high_streak"]:
            state["high_streak"] = state["streak"]
    elif result == "lose":
        state["computer"] += 1
        state["streak"] = 0
    else:
        state["draws"] += 1

    history_entry = {
        "round": state["round_number"],
        "player_choice": player_choice,
        "computer_choice": computer_choice,
        "result": result,
        "message": message,
    }
    state["history"] = ([history_entry] + state["history"])[:MAX_HISTORY]

    target_wins = MODES[mode]
    if target_wins is not None:
        if state["player"] >= target_wins:
            state["match_over"] = True
            state["match_winner"] = "player"
        elif state["computer"] >= target_wins:
            state["match_over"] = True
            state["match_winner"] = "computer"

    session["game_state"] = state
    session.modified = True

    response = _serialize_cpu_state(state)
    response.update(
        {
            "player_choice": player_choice,
            "computer_choice": computer_choice,
            "result": result,
            "message": message,
        }
    )
    return jsonify(response), 200


@app.route("/api/pvp", methods=["POST"])
def api_pvp():
    """Resolve a local 2-player (Play with Friend) round."""
    payload = request.get_json(silent=True)
    if not isinstance(payload, dict):
        return jsonify({"error": "Invalid JSON body."}), 400

    p1_choice, err = _validate_choice(payload.get("p1_choice"), "p1_choice")
    if err:
        return jsonify({"error": err}), 400

    p2_choice, err = _validate_choice(payload.get("p2_choice"), "p2_choice")
    if err:
        return jsonify({"error": err}), 400

    state = _get_pvp_state()
    mode, err = _validate_mode(payload.get("mode"), state["mode"])
    if err:
        return jsonify({"error": err}), 400

    p1_name = _clean_name(payload.get("p1_name", state["p1_name"]), "Player 1")
    p2_name = _clean_name(payload.get("p2_name", state["p2_name"]), "Player 2")

    if mode != state["mode"]:
        state = _default_pvp_state(mode=mode, p1_name=p1_name, p2_name=p2_name)
    elif state["match_over"]:
        return (
            jsonify({"error": "Match is already over. Please reset to start a rematch."}),
            400,
        )
    else:
        state["p1_name"] = p1_name
        state["p2_name"] = p2_name

    outcome, _ = _determine_round(p1_choice, p2_choice)
    state["round_number"] += 1

    if outcome == "win":
        state["p1"] += 1
        winner = "p1"
        verb = WIN_VERBS[(p1_choice, p2_choice)]
        message = f"{p1_name}'s {p1_choice.title()} {verb} {p2_name}'s {p2_choice.title()}!"
    elif outcome == "lose":
        state["p2"] += 1
        winner = "p2"
        verb = WIN_VERBS[(p2_choice, p1_choice)]
        message = f"{p2_name}'s {p2_choice.title()} {verb} {p1_name}'s {p1_choice.title()}!"
    else:
        state["draws"] += 1
        winner = "draw"
        message = f"Both picked {p1_choice.title()} — even clash!"

    history_entry = {
        "round": state["round_number"],
        "p1_choice": p1_choice,
        "p2_choice": p2_choice,
        "winner": winner,
        "message": message,
        "p1_name": p1_name,
        "p2_name": p2_name,
    }
    state["history"] = ([history_entry] + state["history"])[:MAX_HISTORY]

    target_wins = MODES[mode]
    if target_wins is not None:
        if state["p1"] >= target_wins:
            state["match_over"] = True
            state["match_winner"] = "p1"
        elif state["p2"] >= target_wins:
            state["match_over"] = True
            state["match_winner"] = "p2"

    session["pvp_state"] = state
    session.modified = True

    response = _serialize_pvp_state(state)
    response.update(
        {
            "p1_choice": p1_choice,
            "p2_choice": p2_choice,
            "winner": winner,
            "message": message,
        }
    )
    return jsonify(response), 200


@app.route("/api/reset", methods=["POST"])
def api_reset():
    """
    Reset the current match for either 'cpu' (default) or 'friend'.
    Preserves CPU high_streak across resets.
    """
    payload: Dict[str, Any] = {}
    if request.content_length and request.content_length > 0:
        parsed = request.get_json(silent=True)
        if not isinstance(parsed, dict):
            return jsonify({"error": "Invalid JSON body."}), 400
        payload = parsed

    raw_opponent = payload.get("opponent")
    if raw_opponent is None:
        opponent = "cpu"
    elif not isinstance(raw_opponent, str) or raw_opponent.strip().lower() not in ("cpu", "friend"):
        return jsonify({"error": "Invalid 'opponent'. Allowed: cpu, friend."}), 400
    else:
        opponent = raw_opponent.strip().lower()

    if opponent == "friend":
        current = _get_pvp_state()
        next_mode, err = _validate_mode(payload.get("mode"), current["mode"])
        if err:
            return jsonify({"error": err}), 400
        p1_name = _clean_name(payload.get("p1_name", current["p1_name"]), "Player 1")
        p2_name = _clean_name(payload.get("p2_name", current["p2_name"]), "Player 2")
        new_state = _default_pvp_state(mode=next_mode, p1_name=p1_name, p2_name=p2_name)
        session["pvp_state"] = new_state
        session.modified = True
        return jsonify(_serialize_pvp_state(new_state)), 200

    current = _get_cpu_state()
    next_mode, err = _validate_mode(payload.get("mode"), current["mode"])
    if err:
        return jsonify({"error": err}), 400
    raw_diff = payload.get("difficulty")
    if raw_diff is None:
        next_diff = current["difficulty"]
    elif not isinstance(raw_diff, str) or raw_diff.strip().lower() not in DIFFICULTIES:
        return jsonify({"error": "Invalid 'difficulty'. Allowed: easy, normal, hard."}), 400
    else:
        next_diff = raw_diff.strip().lower()
    new_state = _default_cpu_state(
        mode=next_mode,
        high_streak=current["high_streak"],
        difficulty=next_diff,
    )
    session["game_state"] = new_state
    session.modified = True
    return jsonify(_serialize_cpu_state(new_state)), 200


if __name__ == "__main__":
    app.run(debug=True)

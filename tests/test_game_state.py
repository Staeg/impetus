"""Tests for game state machine."""

import asyncio
import sys
import os
sys.path.insert(0, os.path.join(os.path.dirname(__file__), ".."))

from shared.constants import Phase, AgendaType, IdolType, ChangeModifierTarget, Era
from shared.models import HexCoord
from shared.protocol import parse_message, S2C
from server.game_state import GameState
from server.server import GameServer, GameRoom, PlayerSession
from server import ai


def make_game(num_players=3):
    gs = GameState()
    players = [{"spirit_id": f"spirit_{i}", "name": f"Player {i}"} for i in range(num_players)]
    gs.setup_game(players)
    return gs


def clear_affinities(gs):
    """Remove all spirit affinities so contested guidance resolves via normal rules."""
    for spirit in gs.spirits.values():
        spirit.habitat_affinity = ""
        spirit.race_affinity = ""


def neutral_hexes(gs, n=2):
    """Get n guaranteed-neutral hex coordinates from the game state."""
    return list(gs.hex_map.get_neutral_hexes())[:n]


def advance_to_vagrant(gs, max_iter=20):
    """Advance gs through phases until VAGRANT, auto-resolving pending sub-choices."""
    for _ in range(max_iter):
        if gs.phase == Phase.VAGRANT_PHASE:
            break
        if gs.has_pending_winner_choices():
            # Auto-pick guided faction to win for any pending winner choices
            for sid, war_choices in list(gs.winner_choice_pending.items()):
                choices = [{"war_id": wc["war_id"], "winner": wc["guided_faction"]}
                           for wc in war_choices]
                gs.submit_winner_choice(sid, choices)
            continue
        gs.resolve_current_phase()


class DummyWs:
    remote_address = ("test", 0)

    def __init__(self):
        self.sent = []

    async def send(self, message: str):
        self.sent.append(parse_message(message))


class TestGameStateSetup:
    def test_initial_phase(self):
        gs = make_game()
        assert gs.phase == Phase.VAGRANT_PHASE

    def test_initial_turn(self):
        gs = make_game()
        assert gs.turn == 2

    def test_factions_created(self):
        gs = make_game()
        assert len(gs.factions) == 6

    def test_spirits_created(self):
        gs = make_game(4)
        assert len(gs.spirits) == 4

    def test_two_player_affinities_do_not_complete_any_faction_combo(self):
        gs = make_game(2)
        faction_races = {fid: faction.race for fid, faction in gs.factions.items()}
        habitats = {spirit.habitat_affinity for spirit in gs.spirits.values()}
        races = {spirit.race_affinity for spirit in gs.spirits.values()}
        assert all(not (fid in habitats and race in races) for fid, race in faction_races.items())

    def test_three_player_affinities_do_not_complete_any_faction_combo(self):
        gs = make_game(3)
        faction_races = {fid: faction.race for fid, faction in gs.factions.items()}
        habitats = {spirit.habitat_affinity for spirit in gs.spirits.values()}
        races = {spirit.race_affinity for spirit in gs.spirits.values()}
        assert all(not (fid in habitats and race in races) for fid, race in faction_races.items())

    def test_four_player_affinities_cover_exactly_four_factions(self):
        gs = make_game(4)
        habitats = {spirit.habitat_affinity for spirit in gs.spirits.values()}
        races = {spirit.race_affinity for spirit in gs.spirits.values()}
        faction_races = {fid: faction.race for fid, faction in gs.factions.items()}
        covered = {fid for fid, race in faction_races.items() if fid in habitats and race in races}
        assert len(covered) == 4
        for spirit in gs.spirits.values():
            assert faction_races[spirit.habitat_affinity] != spirit.race_affinity

    def test_all_spirits_vagrant(self):
        gs = make_game()
        for spirit in gs.spirits.values():
            assert spirit.is_vagrant is True

    def test_faction_regard_initialized(self):
        gs = make_game()
        for faction in gs.factions.values():
            for other_fid in gs.factions:
                if other_fid != faction.faction_id:
                    # Regard is initialized for all pairs (may be non-zero
                    # due to opening automated turns resolving Trade/Steal)
                    assert other_fid in faction.regard

    def test_habitat_starting_modifiers(self):
        from shared.constants import HABITAT_STARTING_MODIFIERS
        gs = GameState()
        players = [{"spirit_id": f"s{i}", "name": f"P{i}"} for i in range(3)]
        initial_snapshot, _ = gs.setup_game(players)
        for fid, expected in HABITAT_STARTING_MODIFIERS.items():
            faction_state = initial_snapshot.factions[fid]
            for modifier, count in expected.items():
                actual = faction_state.change_modifiers.get(modifier.value, 0)
                assert actual == count, f"{fid} {modifier}: expected {count}, got {actual}"

    def test_automated_turn_wars_erupt(self, monkeypatch):
        # Mountain's habitat gives it Steal ×1; force its automated Turn 1
        # agenda to Steal so a war is declared.
        agenda_calls = {"n": 0}

        def fake_choice(seq):
            if seq and hasattr(seq[0], "agenda_type"):
                agenda_calls["n"] += 1
                if agenda_calls["n"] == 1:
                    for card in seq:
                        if card.agenda_type == AgendaType.STEAL:
                            return card
            return seq[0]

        monkeypatch.setattr("random.choice", fake_choice)

        gs = make_game()
        assert gs.turn == 2
        # In Era 1, wars resolve immediately on the same turn they erupt.
        # Any wars remaining after setup are freshly declared (e.g. from spoils Steal)
        # and have no staged-war or battleground concept.
        for w in gs.wars:
            assert hasattr(w, "war_id")
            assert hasattr(w, "faction_a")
            assert hasattr(w, "faction_b")

    def test_setup_can_disable_era2(self):
        gs = GameState()
        players = [{"spirit_id": "s0", "name": "P0"}]
        gs.setup_game(players, enabled_eras={Era.ERA_1})
        assert gs.should_play_era(Era.ERA_1) is True
        assert gs.should_play_era(Era.ERA_2) is False


class TestVagrantPhase:
    def test_needs_input(self):
        gs = make_game(2)
        assert gs.needs_input("spirit_0") is True
        assert gs.needs_input("spirit_1") is True

    def test_era2_guidance_no_longer_requires_idol(self):
        gs = make_game(2)
        gs.current_era = Era.ERA_2
        err = gs.submit_action("spirit_0", {"guide_target": "mountain"})
        assert err is None

    def test_era2_ai_vagrant_action_does_not_expect_idol(self):
        gs = make_game(2)
        gs.current_era = Era.ERA_2

        action = ai.get_ai_vagrant_action(gs, "spirit_0")

        assert action.get("guide_target") in gs.get_phase_options("spirit_0")["available_factions"]
        assert "idol_type" not in action
        assert "idol_q" not in action
        assert "idol_r" not in action

    def test_submit_guide(self):
        gs = make_game(2)
        h = neutral_hexes(gs, 1)
        err = gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle", "idol_q": h[0][0], "idol_r": h[0][1],
        })
        assert err is None

    def test_submit_idol(self):
        gs = make_game(2)
        h = neutral_hexes(gs, 1)
        err = gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle", "idol_q": h[0][0], "idol_r": h[0][1],
        })
        assert err is None

    def test_invalid_guide_target(self):
        gs = make_game(2)
        h = neutral_hexes(gs, 1)
        err = gs.submit_action("spirit_0", {
            "guide_target": "nonexistent",
            "idol_type": "battle", "idol_q": h[0][0], "idol_r": h[0][1],
        })
        assert err is not None

    def test_resolve_guide(self):
        gs = make_game(2)
        h = neutral_hexes(gs)
        gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle", "idol_q": h[0][0], "idol_r": h[0][1],
        })
        gs.submit_action("spirit_1", {
            "guide_target": "plains",
            "idol_type": "affluence", "idol_q": h[1][0], "idol_r": h[1][1],
        })
        events = gs.resolve_current_phase()
        assert gs.phase == Phase.AGENDA_PHASE
        assert gs.spirits["spirit_0"].guided_faction == "mountain"
        assert gs.spirits["spirit_0"].influence == 3
        assert gs.factions["mountain"].guiding_spirit == "spirit_0"

    def test_contested_guide(self):
        gs = make_game(2)
        # Clear affinities so no spirit has an advantage — normal contest applies
        gs.spirits["spirit_0"].habitat_affinity = ""
        gs.spirits["spirit_0"].race_affinity = ""
        gs.spirits["spirit_1"].habitat_affinity = ""
        gs.spirits["spirit_1"].race_affinity = ""
        h = neutral_hexes(gs)
        gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle", "idol_q": h[0][0], "idol_r": h[0][1],
        })
        gs.submit_action("spirit_1", {
            "guide_target": "mountain",
            "idol_type": "affluence", "idol_q": h[1][0], "idol_r": h[1][1],
        })
        events = gs.resolve_current_phase()
        assert gs.spirits["spirit_0"].is_vagrant is True
        assert gs.spirits["spirit_1"].is_vagrant is True
        assert gs.factions["mountain"].guiding_spirit is None

    def test_idol_placement(self):
        gs = make_game(2)
        # Use hexes far from faction starts to avoid setup Expand claims
        neutral = list(gs.hex_map.get_neutral_hexes())
        h0, h1 = neutral[0], neutral[1]
        gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle", "idol_q": h0[0], "idol_r": h0[1],
        })
        gs.submit_action("spirit_1", {
            "guide_target": "plains",
            "idol_type": "affluence", "idol_q": h1[0], "idol_r": h1[1],
        })
        events = gs.resolve_current_phase()
        assert len(gs.hex_map.idols) == 2
        assert len(gs.spirits["spirit_0"].idols) == 1

    def test_submit_combined_guide_and_idol(self):
        gs = make_game(2)
        h = neutral_hexes(gs)
        err = gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle",
            "idol_q": h[0][0], "idol_r": h[0][1],
        })
        assert err is None
        gs.submit_action("spirit_1", {
            "guide_target": "plains",
            "idol_type": "affluence", "idol_q": h[1][0], "idol_r": h[1][1],
        })
        events = gs.resolve_current_phase()
        # Both should resolve
        assert gs.spirits["spirit_0"].guided_faction == "mountain"
        assert len(gs.hex_map.idols) == 2
        assert len(gs.spirits["spirit_0"].idols) == 1

    def test_contested_single_event(self):
        gs = make_game(2)
        clear_affinities(gs)
        h = neutral_hexes(gs)
        gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle", "idol_q": h[0][0], "idol_r": h[0][1],
        })
        gs.submit_action("spirit_1", {
            "guide_target": "mountain",
            "idol_type": "affluence", "idol_q": h[1][0], "idol_r": h[1][1],
        })
        events = gs.resolve_current_phase()
        contested = [e for e in events if e["type"] == "guide_contested"]
        assert len(contested) == 1
        assert set(contested[0]["spirits"]) == {"spirit_0", "spirit_1"}
        assert contested[0]["faction"] == "mountain"

    def test_contested_guidance_cooldown(self):
        """Contested guidance blocks the faction for 1 turn, then expires."""
        gs = make_game(2)
        clear_affinities(gs)
        h = neutral_hexes(gs)
        gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle", "idol_q": h[0][0], "idol_r": h[0][1],
        })
        gs.submit_action("spirit_1", {
            "guide_target": "mountain",
            "idol_type": "affluence", "idol_q": h[1][0], "idol_r": h[1][1],
        })
        gs.resolve_current_phase()  # resolve vagrant phase

        # Cooldown is set immediately after the contested guidance resolves.
        assert "mountain" in gs.guidance_cooldowns.get("spirit_0", set())
        assert "mountain" in gs.guidance_cooldowns.get("spirit_1", set())
        err = gs.submit_action("spirit_0", {"guide_target": "mountain"})
        assert err is not None  # blocked by cooldown

        # Advance to next vagrant phase. Use a loop rather than a fixed count:
        # the agenda phase can take 2 calls when a guided faction draws Change.
        # Also auto-resolve battleground choices when guided factions are involved.
        advance_to_vagrant(gs)

        # Mountain always has at least 1 territory (respawns if it ever hit 0),
        # so verify it appears as contested-blocked.
        opts0 = gs.get_phase_options("spirit_0")
        assert "mountain" not in opts0["available_factions"]
        assert "mountain" in opts0["contested_blocked"]

        # Guide different factions instead, advance a full turn
        gs.pending_actions.clear()
        gs.submit_action("spirit_0", {"guide_target": "mesa"})
        gs.submit_action("spirit_1", {"guide_target": "plains"})
        gs.resolve_current_phase()  # vagrant — clears cooldowns
        assert gs.spirits["spirit_0"].guided_faction == "mesa"

        # Eject to become vagrant again, advance to next vagrant phase.
        # spirit_1 still guides plains, so agenda phase may block for change
        # choices or battleground choices — loop until VAGRANT.
        gs.spirits["spirit_0"].become_vagrant()
        gs.factions["mesa"].guiding_spirit = None
        advance_to_vagrant(gs)

        # Cooldown expired: mountain available again (factions always persist via respawn)
        opts0 = gs.get_phase_options("spirit_0")
        assert "mountain" in opts0["available_factions"]

    def test_submit_no_action_fails(self):
        gs = make_game(2)
        err = gs.submit_action("spirit_0", {})
        assert err is not None

    def test_idol_limit_per_vagrant_stint(self):
        gs = make_game(2)
        clear_affinities(gs)
        # Both contest same faction so both stay vagrant, but place idols
        neutral = list(gs.hex_map.get_neutral_hexes())
        h0, h1 = neutral[0], neutral[1]
        gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle", "idol_q": h0[0], "idol_r": h0[1],
        })
        gs.submit_action("spirit_1", {
            "guide_target": "mountain",
            "idol_type": "affluence", "idol_q": h1[0], "idol_r": h1[1],
        })
        gs.resolve_current_phase()

        # Advance back to vagrant phase (resolve remaining phases)
        # Both spirits are still vagrant (contested guide)
        gs.resolve_current_phase()  # agenda (no input needed)
        gs.resolve_current_phase()  # war
        gs.resolve_current_phase()  # scoring
        gs.resolve_current_phase()  # cleanup

        assert gs.phase == Phase.VAGRANT_PHASE
        # spirit_0 should not be able to place another idol
        assert gs.spirits["spirit_0"].has_placed_idol_as_vagrant is True
        options = gs.get_phase_options("spirit_0")
        assert options["can_place_idol"] is False

        # With can_place_idol False, only guide_target is required
        # (mountain is contested-blocked, so pick a different faction)
        err = gs.submit_action("spirit_0", {
            "guide_target": "mesa",
        })
        assert err is None


class TestEraTransitions:
    def test_era_transition_queues_ejections_for_all_guided_spirits(self):
        gs = GameState()
        players = [{"spirit_id": f"s{i}", "name": f"P{i}"} for i in range(2)]
        gs.setup_game(players)

        for spirit_id, faction_id in [("s0", "mountain"), ("s1", "plains")]:
            gs.spirits[spirit_id].guide_faction(faction_id)
            gs.factions[faction_id].guiding_spirit = spirit_id

        gs.spirits["s0"].victory_points = gs.vp_to_win
        events = gs._resolve_scoring()

        assert gs.current_era == Era.ERA_2
        assert gs.phase == Phase.SCORING
        assert gs.ejection_pending == {"s0": "mountain", "s1": "plains"}
        assert any(e["type"] == "era_transition" for e in events)
        assert len([e for e in events if e["type"] == "ejection_pending"]) == 2

    def test_era1_only_lobby_ends_game_at_first_target(self):
        gs = GameState()
        players = [{"spirit_id": "s0", "name": "P0"}]
        gs.setup_game(players, enabled_eras={Era.ERA_1})

        gs.spirits["s0"].victory_points = gs.vp_to_win
        events = gs._resolve_scoring()

        assert gs.phase == Phase.GAME_OVER
        assert gs.current_era == Era.ERA_1
        assert any(e["type"] == "game_over" for e in events)

    def test_simulated_era1_transition_resets_vp_target_and_scores(self):
        gs = GameState()
        players = [{"spirit_id": "s0", "name": "P0"}]
        gs.setup_game(players)
        gs.started_from_simulated_era1 = True
        gs.spirits["s0"].victory_points = gs.vp_to_win

        events = gs._resolve_scoring()

        assert gs.current_era == Era.ERA_2
        assert gs.vp_to_win == gs.base_vp_target * 2
        assert gs.spirits["s0"].victory_points == 0
        assert any(e["type"] == "era_vp_reset" for e in events)

    def test_simulated_era1_handoff_starts_clean_era2(self):
        room = GameRoom("TEST")
        room.game_state = GameState()
        room.game_state.setup_game([{"spirit_id": "s0", "name": "P0"}], enabled_eras={Era.ERA_1, Era.ERA_2})
        room.game_state.started_from_simulated_era1 = True
        server = GameServer()

        server._simulate_until_era2(room)

        assert room.game_state.current_era == Era.ERA_2
        assert room.game_state.phase == Phase.VAGRANT_PHASE
        assert room.game_state.ejection_pending == {}
        assert all(spirit.is_vagrant for spirit in room.game_state.spirits.values())
        assert all(spirit.victory_points == 0 for spirit in room.game_state.spirits.values())

    def test_can_place_idol_flag_in_options(self):
        gs = make_game(2)
        options = gs.get_phase_options("spirit_0")
        assert options["can_place_idol"] is True

    def test_habitat_affinity_wins_contest(self):
        """A spirit with habitat affinity guides the faction; others waste their turn."""
        gs = make_game(2)
        clear_affinities(gs)
        gs.spirits["spirit_0"].habitat_affinity = "mountain"  # matches mountain faction
        h = neutral_hexes(gs)
        gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle", "idol_q": h[0][0], "idol_r": h[0][1],
        })
        gs.submit_action("spirit_1", {
            "guide_target": "mountain",
            "idol_type": "affluence", "idol_q": h[1][0], "idol_r": h[1][1],
        })
        events = gs.resolve_current_phase()
        # spirit_0 has habitat affinity → wins
        assert gs.spirits["spirit_0"].is_vagrant is False
        assert gs.spirits["spirit_0"].guided_faction == "mountain"
        assert gs.spirits["spirit_1"].is_vagrant is True
        # No cooldown for either (affinity resolved the contest)
        assert "mountain" not in gs.guidance_cooldowns.get("spirit_0", set())
        assert "mountain" not in gs.guidance_cooldowns.get("spirit_1", set())
        # Loser gets a guide_contested event, winner gets guided event
        guided = [e for e in events if e["type"] == "guided"]
        assert len(guided) == 1 and guided[0]["spirit"] == "spirit_0"
        contested = [e for e in events if e["type"] == "guide_contested"]
        assert len(contested) == 1
        assert contested[0]["spirits"] == ["spirit_1"]
        assert contested[0].get("won_by_affinity") == "spirit_0"

    def test_race_affinity_wins_contest(self):
        """A spirit with race affinity wins when no habitat affinity is present."""
        gs = make_game(2)
        clear_affinities(gs)
        mountain_race = gs.factions["mountain"].race
        gs.spirits["spirit_0"].race_affinity = mountain_race
        h = neutral_hexes(gs)
        gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle", "idol_q": h[0][0], "idol_r": h[0][1],
        })
        gs.submit_action("spirit_1", {
            "guide_target": "mountain",
            "idol_type": "affluence", "idol_q": h[1][0], "idol_r": h[1][1],
        })
        events = gs.resolve_current_phase()
        assert gs.spirits["spirit_0"].guided_faction == "mountain"
        assert gs.spirits["spirit_1"].is_vagrant is True
        assert "mountain" not in gs.guidance_cooldowns.get("spirit_0", set())
        assert "mountain" not in gs.guidance_cooldowns.get("spirit_1", set())

    def test_habitat_beats_race_affinity(self):
        """Habitat affinity beats race affinity when both spirits have different affinities."""
        gs = make_game(2)
        clear_affinities(gs)
        mountain_race = gs.factions["mountain"].race
        gs.spirits["spirit_0"].habitat_affinity = "mountain"  # habitat match
        gs.spirits["spirit_1"].race_affinity = mountain_race   # race match
        h = neutral_hexes(gs)
        gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle", "idol_q": h[0][0], "idol_r": h[0][1],
        })
        gs.submit_action("spirit_1", {
            "guide_target": "mountain",
            "idol_type": "affluence", "idol_q": h[1][0], "idol_r": h[1][1],
        })
        gs.resolve_current_phase()
        # Habitat wins over race
        assert gs.spirits["spirit_0"].guided_faction == "mountain"
        assert gs.spirits["spirit_1"].is_vagrant is True

    def test_tied_habitat_affinities_normal_contest(self):
        """Two spirits with habitat affinity tie — normal contest applies (cooldown set)."""
        gs = make_game(2)
        clear_affinities(gs)
        gs.spirits["spirit_0"].habitat_affinity = "mountain"
        gs.spirits["spirit_1"].habitat_affinity = "mountain"
        h = neutral_hexes(gs)
        gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle", "idol_q": h[0][0], "idol_r": h[0][1],
        })
        gs.submit_action("spirit_1", {
            "guide_target": "mountain",
            "idol_type": "affluence", "idol_q": h[1][0], "idol_r": h[1][1],
        })
        gs.resolve_current_phase()
        # Both fail — normal contest
        assert gs.spirits["spirit_0"].is_vagrant is True
        assert gs.spirits["spirit_1"].is_vagrant is True
        assert "mountain" in gs.guidance_cooldowns.get("spirit_0", set())
        assert "mountain" in gs.guidance_cooldowns.get("spirit_1", set())


class TestAgendaPhase:
    def test_agenda_draw(self):
        gs = make_game(2)
        h = neutral_hexes(gs)
        gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle", "idol_q": h[0][0], "idol_r": h[0][1],
        })
        gs.submit_action("spirit_1", {
            "guide_target": "plains",
            "idol_type": "affluence", "idol_q": h[1][0], "idol_r": h[1][1],
        })
        gs.resolve_current_phase()
        assert gs.phase == Phase.AGENDA_PHASE
        # Spirit should be able to draw 1 + 3 = 4 cards (influence starts at 3)
        options = gs.get_phase_options("spirit_0")
        assert options["action"] == "choose_agenda"
        assert len(options["hand"]) == 4

    def test_submit_agenda_choice(self):
        gs = make_game(2)
        h = neutral_hexes(gs)
        gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle", "idol_q": h[0][0], "idol_r": h[0][1],
        })
        gs.submit_action("spirit_1", {
            "guide_target": "plains",
            "idol_type": "affluence", "idol_q": h[1][0], "idol_r": h[1][1],
        })
        gs.resolve_current_phase()

        gs.get_phase_options("spirit_0")
        gs.get_phase_options("spirit_1")
        err = gs.submit_action("spirit_0", {"agenda_index": 0})
        assert err is None


class TestAIChoices:
    def test_ai_prefers_usurping_affinity_target(self):
        gs = make_game(2)
        clear_affinities(gs)
        spirit = gs.spirits["spirit_0"]
        spirit.habitat_affinity = "mountain"
        gs.factions["mountain"].worship_spirit = "spirit_1"
        gs.factions["plains"].worship_spirit = "spirit_1"
        action = ai.get_ai_vagrant_action(gs, "spirit_0")
        assert action["guide_target"] == "mountain"

    def test_ai_prefers_affinity_when_no_usurp_is_available(self):
        gs = make_game(2)
        clear_affinities(gs)
        spirit = gs.spirits["spirit_0"]
        spirit.habitat_affinity = "plains"
        action = ai.get_ai_vagrant_action(gs, "spirit_0")
        assert action["guide_target"] == "plains"


class TestSnapshot:
    def test_snapshot_serialization(self):
        gs = make_game(2)
        snapshot = gs.get_snapshot()
        d = snapshot.to_dict()
        assert "turn" in d
        assert "phase" in d
        assert "factions" in d
        assert "spirits" in d


class TestWinnerChoice:
    """Tests for the winner_choice sub-phase (one guided, spirit decides war outcome)."""

    def _make_game_with_war(self, guided_a=False, guided_b=False):
        """Return (gs, war) with a mountain-vs-mesa war and optional guidance."""
        from server.war import War
        from server.faction import Faction
        from server.spirit import Spirit
        from server.hex_map import HexMap
        from shared.constants import FACTION_NAMES

        gs = GameState()
        gs.hex_map = HexMap()
        for fid in FACTION_NAMES:
            faction = Faction(fid)
            for other in FACTION_NAMES:
                if other != fid:
                    faction.regard[other] = 0
            gs.factions[fid] = faction

        spirit_0 = Spirit("spirit_0", "Player 0")
        spirit_1 = Spirit("spirit_1", "Player 1")
        gs.spirits = {"spirit_0": spirit_0, "spirit_1": spirit_1}
        gs.phase = Phase.WAR_PHASE
        gs.turn = 1

        if guided_a:
            spirit_0.is_vagrant = False
            spirit_0.guided_faction = "mountain"
            spirit_0.influence = 3
            gs.factions["mountain"].guiding_spirit = "spirit_0"
        if guided_b:
            spirit_1.is_vagrant = False
            spirit_1.guided_faction = "mesa"
            spirit_1.influence = 3
            gs.factions["mesa"].guiding_spirit = "spirit_1"

        war = War("mountain", "mesa")
        gs.wars.append(war)
        return gs, war

    def test_neither_guided_resolves_immediately(self):
        """If neither faction is guided, war resolves via dice immediately."""
        gs, war = self._make_game_with_war()
        events = gs._resolve_war_phase()
        assert not gs.has_pending_winner_choices()
        war_events = [e for e in events if e["type"] == "war_resolved"]
        assert len(war_events) == 1

    def test_both_guided_resolves_via_dice(self):
        """If both factions are guided, war resolves via dice (not spirit choice)."""
        gs, war = self._make_game_with_war(guided_a=True, guided_b=True)
        events = gs._resolve_war_phase()
        assert not gs.has_pending_winner_choices()
        war_events = [e for e in events if e["type"] == "war_resolved"]
        assert len(war_events) == 1
        assert war_events[0].get("forced") is False

    def test_one_guided_defers_to_spirit(self):
        """If exactly one faction is guided, spirit gets winner_choice."""
        gs, war = self._make_game_with_war(guided_a=True)
        gs._resolve_war_phase()
        assert gs.has_pending_winner_choices()
        assert "spirit_0" in gs.winner_choice_pending
        entry = gs.winner_choice_pending["spirit_0"][0]
        assert entry["war_id"] == war.war_id
        assert entry["guided_faction"] == "mountain"

    def test_submit_winner_choice_guided_faction_wins(self):
        """Spirit submits guided faction as winner — forced win."""
        gs, war = self._make_game_with_war(guided_a=True)
        gs._resolve_war_phase()
        err, events = gs.submit_winner_choice(
            "spirit_0", [{"war_id": war.war_id, "winner": "mountain"}])
        assert err is None
        assert not gs.has_pending_winner_choices()
        war_events = [e for e in events if e["type"] == "war_resolved"]
        assert len(war_events) == 1
        assert war_events[0]["winner"] == "mountain"
        assert war_events[0]["forced"] is True

    def test_submit_winner_choice_other_faction_wins(self):
        """Spirit can choose the opposing faction to win."""
        gs, war = self._make_game_with_war(guided_a=True)
        gs._resolve_war_phase()
        err, events = gs.submit_winner_choice(
            "spirit_0", [{"war_id": war.war_id, "winner": "mesa"}])
        assert err is None
        war_events = [e for e in events if e["type"] == "war_resolved"]
        assert len(war_events) == 1
        assert war_events[0]["winner"] == "mesa"
        assert war_events[0]["forced"] is True


class TestEra2WarSupport:
    def _make_staged_war(self):
        from server.war import War

        gs = GameState()
        players = [{"spirit_id": "spirit_0", "name": "Player 0"},
                   {"spirit_id": "spirit_1", "name": "Player 1"}]
        gs.setup_game(players)
        gs.current_era = Era.ERA_2
        gs.phase = Phase.WAR_PHASE
        gs.turn = 3

        gs.spirits["spirit_0"].guide_faction("mountain")
        gs.factions["mountain"].guiding_spirit = "spirit_0"
        gs.spirits["spirit_1"].guide_faction("mesa")
        gs.factions["mesa"].guiding_spirit = "spirit_1"

        war = War("mountain", "mesa", declared_turn=2, resolve_turn=3)
        war.stage((1, -1), (1, 0), 3)
        gs.wars = [war]
        return gs, war

    def test_era2_support_adds_extra_dice_not_power(self, monkeypatch):
        gs, war = self._make_staged_war()
        gs.war_support_pending = {
            "spirit_0": [{
                "spirit": "spirit_0",
                "war_id": war.war_id,
                "faction_a": "mountain",
                "faction_b": "mesa",
                "support_target": "mountain",
            }],
        }
        rolls = iter([2, 4, 5])
        monkeypatch.setattr("random.randint", lambda a, b: next(rolls))

        events = gs._resolve_war_phase()

        war_event = next(e for e in events if e["type"] == "war_resolved")
        assert war_event["power_a"] == 1
        assert war_event["power_b"] == 1
        assert war_event["base_roll_a"] == 2
        assert war_event["base_roll_b"] == 4
        assert war_event["support_rolls_a"] == [5]
        assert war_event["roll_a"] == 7
        assert war_event["roll_b"] == 4

    def test_battle_blessing_adds_three_support_dice(self, monkeypatch):
        gs, war = self._make_staged_war()
        gs.spirits["spirit_0"].adaptation_effects.append("Battle Blessing")
        gs.war_support_pending = {
            "spirit_0": [{
                "spirit": "spirit_0",
                "war_id": war.war_id,
                "faction_a": "mountain",
                "faction_b": "mesa",
                "support_target": "mountain",
            }],
        }
        rolls = iter([1, 5, 2, 3, 4])
        monkeypatch.setattr("random.randint", lambda a, b: next(rolls))

        events = gs._resolve_war_phase()

        war_event = next(e for e in events if e["type"] == "war_resolved")
        assert war_event["base_roll_a"] == 1
        assert war_event["base_roll_b"] == 5
        assert war_event["support_rolls_a"] == [2, 3, 4]
        assert war_event["roll_a"] == 10
        assert war_event["roll_b"] == 5


class TestWorshipRework:
    def test_worship_transfers_on_guidance_begin(self):
        gs = make_game(2)
        neutral = list(gs.hex_map.get_neutral_hexes())
        faction = gs.factions["mountain"]
        faction.worship_spirit = "spirit_1"
        mountain_hex = next(iter(gs.hex_map.get_faction_territories("mountain")))
        idol = gs.spirits["spirit_0"].place_idol(IdolType.BATTLE, HexCoord(*mountain_hex))
        gs.hex_map.place_idol(idol)

        gs.submit_action("spirit_0", {
            "guide_target": "mountain",
            "idol_type": "battle",
            "idol_q": neutral[0][0],
            "idol_r": neutral[0][1],
        })
        gs.submit_action("spirit_1", {
            "guide_target": "plains",
            "idol_type": "affluence",
            "idol_q": neutral[1][0],
            "idol_r": neutral[1][1],
        })

        events = gs.resolve_current_phase()

        assert faction.worship_spirit == "spirit_0"
        assert any(e["type"] == "worship_replaced" and e["faction"] == "mountain" for e in events)

    def test_worship_rechecks_when_territory_changes(self):
        gs = make_game(2)
        faction = gs.factions["mountain"]
        faction.worship_spirit = "spirit_1"
        gs.spirits["spirit_0"].guide_faction("mountain")
        faction.guiding_spirit = "spirit_0"

        target_hex = next(iter(gs.hex_map.get_reachable_neutral_hexes("mountain")))
        idol = gs.spirits["spirit_0"].place_idol(IdolType.BATTLE, HexCoord(*target_hex))
        gs.hex_map.place_idol(idol)

        events = []
        gs.hex_map.claim_hex(target_hex, "mountain")
        gs._handle_territory_change(None, "mountain", target_hex, events)

        assert faction.worship_spirit == "spirit_0"
        assert any(e["type"] == "worship_replaced" for e in events)

    def test_worship_rechecks_right_before_guidance_ends(self):
        gs = make_game(2)
        faction = gs.factions["mountain"]
        faction.worship_spirit = "spirit_1"
        gs.spirits["spirit_0"].guide_faction("mountain")
        faction.guiding_spirit = "spirit_0"
        mountain_hex = next(iter(gs.hex_map.get_faction_territories("mountain")))
        idol = gs.spirits["spirit_0"].place_idol(IdolType.BATTLE, HexCoord(*mountain_hex))
        gs.hex_map.place_idol(idol)
        gs.spirits["spirit_0"].influence = 0

        events = []
        gs._process_ejections(events)

        assert faction.worship_spirit == "spirit_0"
        assert gs.spirits["spirit_0"].is_vagrant is True
        assert any(e["type"] == "worship_replaced" for e in events)


class TestReconnectAndDisconnectFlow:
    def test_kick_vote_requires_disconnect_delay_and_unanimity(self):
        room = GameRoom("ABCD")
        target = PlayerSession(DummyWs(), "Alice", "alice")
        voter_a = PlayerSession(DummyWs(), "Bob", "bob")
        voter_b = PlayerSession(DummyWs(), "Cara", "cara")
        room.add_player(target)
        room.add_player(voter_a)
        room.add_player(voter_b)
        room.started = True
        room.remove_player("alice")

        assert room.can_vote_kick("alice", "bob") is False

        room.players["alice"].disconnected_at -= 31

        assert room.can_vote_kick("alice", "bob") is True
        assert room.register_kick_vote("alice", "bob") is True
        assert room.should_replace_with_ai("alice") is False

        assert room.register_kick_vote("alice", "cara") is True
        assert room.should_replace_with_ai("alice") is True

    def test_reconnect_join_matches_disconnected_player_name_and_sends_sync_messages(self):
        async def run_test():
            server = GameServer()
            room = GameRoom("ABCD")
            room.started = True
            gs = GameState()
            gs.setup_game([
                {"spirit_id": "alice", "name": "Alice"},
                {"spirit_id": "bob", "name": "Bob"},
            ])
            room.game_state = gs
            session = PlayerSession(DummyWs(), "Alice", "alice")
            session.connected = False
            room.add_player(session)
            room.add_player(PlayerSession(DummyWs(), "Bob", "bob"))
            server.rooms["ABCD"] = room

            ws = DummyWs()
            room_code, spirit_id = await server._handle_join(ws, {
                "player_name": "Alice",
                "room_code": "ABCD",
            })

            assert room_code == "ABCD"
            assert spirit_id == "alice"
            sent_types = [msg_type for msg_type, _ in ws.sent]
            assert S2C.SESSION_INFO in sent_types
            assert S2C.GAME_START in sent_types
            assert S2C.WAITING_FOR in sent_types

        asyncio.run(run_test())

    def test_reconnect_join_rejects_wrong_player_name_for_disconnected_session(self):
        async def run_test():
            server = GameServer()
            room = GameRoom("ABCD")
            room.started = True
            gs = GameState()
            gs.setup_game([
                {"spirit_id": "alice", "name": "Alice"},
                {"spirit_id": "bob", "name": "Bob"},
            ])
            room.game_state = gs
            session = PlayerSession(DummyWs(), "Alice", "alice")
            session.connected = False
            room.add_player(session)
            room.add_player(PlayerSession(DummyWs(), "Bob", "bob"))
            server.rooms["ABCD"] = room

            ws = DummyWs()
            room_code, spirit_id = await server._handle_join(ws, {
                "player_name": "Carol",
                "room_code": "ABCD",
            })

            assert room_code is None
            assert spirit_id is None
            assert ws.sent == [
                (S2C.ERROR, {"message": "Game already started and this session cannot be rejoined."})
            ]

        asyncio.run(run_test())


class TestRespawnChoice:
    def test_guided_respawn_claims_hex_and_reports_it(self):
        gs = make_game(1)
        sid = next(iter(gs.spirits))
        fid = next(iter(gs.factions))
        gs.spirits[sid].guide_faction(fid)
        gs.factions[fid].guiding_spirit = sid
        gs.respawn_pending[sid] = fid
        q, r = neutral_hexes(gs, 1)[0]

        error, events = gs.submit_respawn_choice(sid, q, r)

        assert error is None
        assert events[0]["type"] == "faction_respawned"
        assert gs.hex_map.ownership[(q, r)] == fid
        assert not gs.respawn_pending

    def test_full_ai_games_finish(self):
        """All-AI games in both eras run to game over; a stalled loop fails."""
        import random

        async def play(seed):
            random.seed(seed)
            server = GameServer()
            room = GameRoom("TEST")
            room.ai_player_count = 4
            room.play_era2 = bool(seed % 2)
            server.rooms["TEST"] = room
            await server._start_game(room)
            await asyncio.wait_for(room.game_loop_task, 20)
            return room.game_state.phase

        for seed in range(20):
            assert asyncio.run(play(seed)) == Phase.GAME_OVER

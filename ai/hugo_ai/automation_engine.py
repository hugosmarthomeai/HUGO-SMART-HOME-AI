from __future__ import annotations

from dataclasses import dataclass, field
from typing import Any


@dataclass
class AutomationRule:
    rule_id: str
    name: str
    trigger_event: str
    conditions: dict[str, Any]
    action_tool: str
    action_args: dict[str, Any]
    approved_by_user_id: str | None = None
    enabled: bool = False


class LocalAutomationEngine:
    """Runs approved structured automation rules locally on Hugo Box with ZERO LLM calls.

    Continues operating offline when Internet is unavailable (Section XVI.7).
    """

    def __init__(self) -> None:
        self._rules: dict[str, AutomationRule] = {}

    def register_rule(self, rule: AutomationRule) -> None:
        if rule.enabled and not rule.approved_by_user_id:
            raise ValueError("Automation rule cannot be enabled without explicit user approval")
        self._rules[rule.rule_id] = rule

    def approve_and_enable(self, rule_id: str, user_id: str) -> None:
        rule = self._rules[rule_id]
        rule.approved_by_user_id = user_id
        rule.enabled = True

    def evaluate_event(self, event_type: str, context: dict[str, Any]) -> list[AutomationRule]:
        matched: list[AutomationRule] = []
        for rule in self._rules.values():
            if not rule.enabled or not rule.approved_by_user_id:
                continue
            if rule.trigger_event != event_type:
                continue
            if self._conditions_match(rule.conditions, context):
                matched.append(rule)
        return matched

    @staticmethod
    def _conditions_match(conditions: dict[str, Any], context: dict[str, Any]) -> bool:
        for key, expected in conditions.items():
            if key == "hour_gte":
                if int(context.get("hour", -1)) < int(expected):
                    return False
            elif context.get(key) != expected:
                return False
        return True

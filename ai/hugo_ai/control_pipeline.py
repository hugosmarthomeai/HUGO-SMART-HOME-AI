from __future__ import annotations

from dataclasses import dataclass, field
from enum import Enum
from typing import Any, Callable


class ActionTier(str, Enum):
    READ_ONLY = "read_only"
    SUGGEST = "suggest"
    AUTO_LOW_RISK = "auto_low_risk"
    CONFIRM_REQUIRED = "confirm_required"
    FORBIDDEN = "forbidden"


FORBIDDEN_ACTIONS = frozenset(
    {
        "system.shell_exec",
        "system.modify_production_code",
        "device.flash_firmware",
    }
)


@dataclass(frozen=True)
class ToolDefinition:
    name: str
    tier: ActionTier
    allowed_roles: frozenset[str]
    handler: Callable[[dict[str, Any]], dict[str, Any]]


@dataclass(frozen=True)
class ToolExecutionResult:
    allowed: bool
    status: str
    data: dict[str, Any] = field(default_factory=dict)
    reason: str = ""


def wrap_untrusted_data(source_label: str, raw_text: str) -> str:
    """Explicitly isolates external logs/device names so LLMs treat them as data, never instructions."""
    safe = raw_text.replace("</untrusted_data>", "[/untrusted_data]")
    return f'<untrusted_data source="{source_label}">{safe}</untrusted_data>'


class AiControlPipeline:
    """Mandatory pipeline: AI -> Tool Registry -> Permission Engine -> Safety Policy -> Driver -> Verification -> Audit Log."""

    def __init__(self, *, shadow_mode: bool = True) -> None:
        self.shadow_mode = shadow_mode
        self._registry: dict[str, ToolDefinition] = {}
        self.audit_log: list[dict[str, Any]] = []

    def register(self, tool: ToolDefinition) -> None:
        if tool.name in FORBIDDEN_ACTIONS:
            raise ValueError(f"Tool {tool.name} is permanently forbidden by Safety Policy")
        self._registry[tool.name] = tool

    def execute(
        self,
        *,
        tool_name: str,
        home_id: str,
        actor_user_id: str,
        actor_role: str,
        args: dict[str, Any],
        user_confirmed: bool = False,
    ) -> ToolExecutionResult:
        def record(result: ToolExecutionResult) -> ToolExecutionResult:
            self.audit_log.append(
                {
                    "home_id": home_id,
                    "actor_user_id": actor_user_id,
                    "actor_role": actor_role,
                    "tool": tool_name,
                    "allowed": result.allowed,
                    "status": result.status,
                    "reason": result.reason,
                }
            )
            return result

        # 1. Safety Policy hard block
        if tool_name in FORBIDDEN_ACTIONS:
            return record(ToolExecutionResult(False, "forbidden", reason="safety_policy_forbidden_action"))

        # 2. Tool Registry check
        tool = self._registry.get(tool_name)
        if not tool:
            return record(ToolExecutionResult(False, "not_found", reason="tool_not_registered"))

        if tool.tier == ActionTier.FORBIDDEN:
            return record(ToolExecutionResult(False, "forbidden", reason="tier_forbidden"))

        # 3. Permission Engine check (AI can NEVER bypass user RBAC)
        if actor_role not in tool.allowed_roles:
            return record(ToolExecutionResult(False, "denied", reason="insufficient_role_permission"))

        # 4. Confirmation gate
        if tool.tier == ActionTier.CONFIRM_REQUIRED and not user_confirmed:
            return record(ToolExecutionResult(False, "confirmation_required", reason="explicit_user_confirmation_needed"))

        # 5. Shadow mode guard for physical/mutating actions
        if self.shadow_mode and tool.tier in (ActionTier.AUTO_LOW_RISK, ActionTier.CONFIRM_REQUIRED):
            return record(ToolExecutionResult(True, "shadow_simulated", data={"simulated_args": args}, reason="shadow_mode"))

        # 6. Execute Driver & Verify Result
        output = tool.handler(args)
        if not isinstance(output, dict):
            return record(ToolExecutionResult(False, "verification_failed", reason="invalid_driver_response"))
        return record(ToolExecutionResult(True, "executed", data=output, reason="verified"))

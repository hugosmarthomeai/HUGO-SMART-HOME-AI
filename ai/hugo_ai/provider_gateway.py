from __future__ import annotations

import re
from dataclasses import dataclass, field
from typing import Protocol


class LlmProvider(Protocol):
    name: str

    def complete(self, prompt: str, *, max_tokens: int = 512) -> tuple[str, int]:
        """Return (reply_text, total_tokens_used) or raise RuntimeError on failure."""
        ...


SECRET_PATTERNS = [
    re.compile(r"(?i)(api[_-]?key|token|password|secret)\s*[:=]\s*\S+"),
    re.compile(r"Bearer\s+[A-Za-z0-9\-._~+/]+=*"),
]


def scrub_sensitive_text(text: str) -> str:
    out = text
    for pat in SECRET_PATTERNS:
        out = pat.sub("[REDACTED_SECRET]", out)
    return out


@dataclass
class ProviderGatewayResult:
    ok: bool
    provider: str
    content: str
    tokens_used: int
    error: str | None = None


@dataclass
class AiProviderGateway:
    """Multi-provider LLM Gateway with fallback chain, per-home token budget, and privacy scrubbing."""

    providers: list[LlmProvider]
    daily_token_budget: int = 50_000
    _usage_by_home: dict[str, int] = field(default_factory=dict)

    def get_used_tokens(self, home_id: str) -> int:
        return self._usage_by_home.get(home_id, 0)

    def complete(self, home_id: str, prompt: str, *, max_tokens: int = 512) -> ProviderGatewayResult:
        used = self.get_used_tokens(home_id)
        if used + max_tokens > self.daily_token_budget:
            return ProviderGatewayResult(
                ok=False,
                provider="budget_guard",
                content="",
                tokens_used=0,
                error="DAILY_TOKEN_BUDGET_EXCEEDED",
            )

        clean_prompt = scrub_sensitive_text(prompt)
        last_err = "NO_PROVIDERS_CONFIGURED"
        for provider in self.providers:
            try:
                reply, tokens = provider.complete(clean_prompt, max_tokens=max_tokens)
                self._usage_by_home[home_id] = used + max(0, tokens)
                return ProviderGatewayResult(ok=True, provider=provider.name, content=reply, tokens_used=tokens)
            except Exception as exc:  # noqa: BLE001
                last_err = f"{provider.name}: {exc}"
                continue

        return ProviderGatewayResult(ok=False, provider="none", content="", tokens_used=0, error=last_err)

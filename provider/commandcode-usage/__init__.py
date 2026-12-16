"""Command Code account usage for the bundled ``commandcode`` provider.

Adds a ``fetch_account_usage`` hook so Hermes can report the plan's rolling
5-hour and weekly windows plus the monthly credit pool. Read-only: the key is
the user's own CommandCode credential, resolved by Hermes, and is sent only to
``api.commandcode.ai``.

Install as a user provider plugin (``~/.hermes/plugins/model-providers/
commandcode-usage/``) and restart the gateway. It replaces the bundled
profile through the public ``register_provider`` API with a subclass that
carries the usage hook; it does not edit Hermes code.
"""

from __future__ import annotations

import dataclasses
import logging
import os
from datetime import UTC, datetime
from typing import Optional

import httpx

from providers import get_provider_profile, register_provider

_logger = logging.getLogger(__name__)

_ORIGIN = "https://api.commandcode.ai"
_UA = "commandcode-cli/1.0"
_TIMEOUT = 3.5

# Monthly included credits per plan. The alpha endpoint returns what is left,
# not the cap, so the cap comes from the published plan table and the window is
# labelled as derived. Unknown plans simply omit the monthly window.
_PLAN_CREDITS = {
    "individual-go": (10.0, "Go"),
    "individual-goat": (70.0, "GOAT"),
    "individual-pro": (30.0, "Pro"),
    "individual-pro-v1": (80.0, "Pro"),
    "individual-provider": (15.0, "Provider"),
    "individual-max": (150.0, "Max"),
    "individual-ultra": (300.0, "Ultra"),
    "teams-pro": (40.0, "Teams Pro"),
}


def _is_num(value) -> bool:
    return isinstance(value, (int, float)) and not isinstance(value, bool)


def _epoch_ms(value) -> Optional[datetime]:
    if not _is_num(value):
        return None
    try:
        return datetime.fromtimestamp(float(value) / 1000.0, UTC)
    except (OverflowError, OSError, ValueError):
        return None


def _iso(value) -> Optional[datetime]:
    if not isinstance(value, str) or not value.strip():
        return None
    try:
        return datetime.fromisoformat(value.strip().replace("Z", "+00:00"))
    except ValueError:
        return None


def _origin_for(base_url: Optional[str]) -> str:
    base = str(base_url or "").strip().rstrip("/")
    if "/provider/" in base:
        return base.split("/provider/")[0] or _ORIGIN
    return base or _ORIGIN


def _fetch(self, *, base_url: Optional[str] = None, api_key: Optional[str] = None):
    # Imported lazily: this plugin is loaded while agent.account_usage is still
    # initializing (provider discovery), so a top-level import is circular.
    from agent.account_usage import AccountUsageSnapshot, AccountUsageWindow

    token = str(api_key or "").strip()
    origin = _origin_for(base_url)
    if not token:
        # The provider-wide /usage path passes no key. Resolve the same
        # credential Hermes would use for inference, from the user's pool.
        from hermes_cli.runtime_provider import resolve_runtime_provider

        runtime = resolve_runtime_provider(
            requested="commandcode", explicit_base_url=base_url, explicit_api_key=api_key
        )
        token = str(runtime.get("api_key") or "").strip()
        origin = _origin_for(runtime.get("base_url") or base_url)

    tokens: list[str] = []
    for candidate in (token, os.environ.get("COMMANDCODE_API_KEY")):
        candidate = str(candidate or "").strip()
        if candidate and candidate not in tokens:
            tokens.append(candidate)
    if not tokens:
        return None

    payload = None
    subs = {}
    last_error = None
    with httpx.Client(timeout=_TIMEOUT) as client:
        for candidate in tokens:
            headers = {"Authorization": f"Bearer {candidate}", "Accept": "application/json", "User-Agent": _UA}
            try:
                resp = client.get(f"{origin}/alpha/billing/credits", headers=headers)
                resp.raise_for_status()
                payload = resp.json() or {}
                try:
                    subs = (client.get(f"{origin}/alpha/billing/subscriptions", headers=headers).json() or {}).get("data") or {}
                except Exception:
                    subs = {}
                break
            except httpx.HTTPStatusError as exc:
                last_error = exc
                if exc.response.status_code not in (401, 403):
                    raise
                payload = None
        if payload is None:
            if last_error is not None:
                raise last_error
            return None

    limits = payload.get("windowLimits") or {}
    windows: list[AccountUsageWindow] = []
    for key, label in (("fiveHour", "5h"), ("weekly", "Weekly")):
        window = limits.get(key) or {}
        used, cap = window.get("used"), window.get("cap")
        if _is_num(used) and _is_num(cap) and float(cap) > 0:
            used_f, cap_f = float(used), float(cap)
            windows.append(
                AccountUsageWindow(
                    label=label,
                    used_percent=max(0.0, min(100.0, used_f / cap_f * 100.0)),
                    reset_at=_epoch_ms(window.get("resetAt")),
                    detail=f"${used_f:.2f} of ${cap_f:.2f}",
                )
            )

    credits = payload.get("credits") or {}
    remaining = credits.get("monthlyCredits")
    plan_id = str(subs.get("planId") or "").strip()
    cap_plan = _PLAN_CREDITS.get(plan_id)
    details: list[str] = []
    plan_name = cap_plan[1] if cap_plan else None
    if _is_num(remaining):
        if cap_plan:
            cap_f = cap_plan[0]
            used_f = max(0.0, cap_f - float(remaining))
            windows.append(
                AccountUsageWindow(
                    label="Monthly",
                    used_percent=max(0.0, min(100.0, used_f / cap_f * 100.0)),
                    reset_at=_iso(subs.get("currentPeriodEnd")),
                    detail=f"${float(remaining):.2f} left of ${cap_f:.2f} (cap from plan)",
                )
            )
            details.append(f"Monthly credits left: ${float(remaining):.2f} of ${cap_f:.2f}")
        else:
            details.append(f"Monthly credits left: ${float(remaining):.2f}")

    return AccountUsageSnapshot(
        provider="commandcode",
        source="alpha_billing_credits",
        fetched_at=datetime.now(UTC),
        plan=plan_name,
        windows=tuple(windows),
        details=tuple(details),
    )


def _install() -> None:
    base = get_provider_profile("commandcode")
    if base is None:
        return

    class CommandCodeUsageProfile(type(base)):
        def fetch_account_usage(self, *, base_url: Optional[str] = None, api_key: Optional[str] = None):
            return _fetch(self, base_url=base_url, api_key=api_key)

    fields = {
        field.name: getattr(base, field.name)
        for field in dataclasses.fields(base)
        if field.init
    }
    register_provider(CommandCodeUsageProfile(**fields))


_install()

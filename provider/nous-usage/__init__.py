"""Nous Portal usage for the bundled ``nous`` provider.

Adds the portal's usage windows (Today, This week, This month) to Hermes's
account-usage report. Read-only: it asks the Portal for the signed-in account
and returns the same snapshot the ``/usage`` command already renders. No keys
are logged and no credentials are written.

Install as a user provider plugin (``~/.hermes/plugins/model-providers/
nous-usage/``) and restart the gateway. It replaces the bundled Nous profile
through the public ``register_provider`` API with a subclass that carries the
usage hook; it does not edit Hermes code.
"""

from __future__ import annotations

import dataclasses
import logging
from typing import Optional

from providers import get_provider_profile, register_provider

_logger = logging.getLogger(__name__)


def _fetch(self, *, base_url: Optional[str] = None, api_key: Optional[str] = None):
    # Imported lazily: this plugin is loaded while agent.account_usage is still
    # initializing (provider discovery), so a top-level import is circular.
    # build_nous_credits_snapshot is re-exported by the published plugin API.
    from agent.account_usage import build_nous_credits_snapshot
    from hermes_cli.nous_account import get_nous_portal_account_info

    try:
        # The Portal client owns token refresh and the active profile's login.
        # JWT-only reads do not carry usage_window, so ask the account API.
        account = get_nous_portal_account_info(force_fresh=True)
        return build_nous_credits_snapshot(account, cta=False)
    except Exception:
        _logger.debug("nous usage fetch failed", exc_info=True)
        return None


def _install() -> None:
    base = get_provider_profile("nous")
    if base is None:
        return

    class NousUsageProfile(type(base)):
        def fetch_account_usage(self, *, base_url: Optional[str] = None, api_key: Optional[str] = None):
            return _fetch(self, base_url=base_url, api_key=api_key)

    fields = {
        field.name: getattr(base, field.name)
        for field in dataclasses.fields(base)
        if field.init
    }
    register_provider(NousUsageProfile(**fields))


_install()

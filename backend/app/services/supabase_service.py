"""Supabase client management.

The service-role client is used for owner-scoped data access after the
caller's identity has been verified. The user-scoped client is used where
Row Level Security should apply on behalf of the signed-in user.
"""
from functools import lru_cache

from supabase import Client, create_client

from app.config import Config
from app.utils.errors import NotConfiguredError


@lru_cache(maxsize=1)
def get_client() -> Client:
    """Service-role client (bypasses RLS; authorization is enforced in code)."""
    if not Config.is_configured():
        raise NotConfiguredError(
            "Supabase is not configured. Set SUPABASE_URL and "
            "SUPABASE_SERVICE_ROLE_KEY in backend/.env"
        )
    return create_client(Config.SUPABASE_URL, Config.SUPABASE_SERVICE_ROLE_KEY)


@lru_cache(maxsize=8)
def get_client_for_user(access_token: str) -> Client:
    """Client authenticated as the caller so RLS policies apply."""
    if not Config.is_configured():
        raise NotConfiguredError(
            "Supabase is not configured. Set SUPABASE_URL and "
            "SUPABASE_ANON_KEY in backend/.env"
        )
    if not access_token:
        raise NotConfiguredError("Missing access token")
    client = create_client(Config.SUPABASE_URL, Config.SUPABASE_ANON_KEY)
    client.postgrest.auth(access_token)
    return client


def reset_clients():
    """Clear cached clients (used in tests)."""
    get_client.cache_clear()
    get_client_for_user.cache_clear()


def rows(resp):
    """Return the data list from a PostgREST response."""
    return getattr(resp, "data", None) or []


def first(resp):
    data = rows(resp)
    return data[0] if data else None


def insert(table, payload, returning="*"):
    return first(get_client().table(table).insert(payload).select(returning))


def update(table, payload, match, returning="*"):
    q = get_client().table(table).update(payload)
    for k, v in match.items():
        q = q.eq(k, v)
    return first(q.select(returning))


def delete(table, match):
    q = get_client().table(table).delete()
    for k, v in match.items():
        q = q.eq(k, v)
    return rows(q.select("*"))


def select(table, filters=None, order=None, limit=None, select="*", ascending=True):
    q = get_client().table(table).select(select)
    for k, v in (filters or {}).items():
        if v is None:
            continue
        if isinstance(v, (list, tuple)):
            q = q.in_(k, list(v))
        else:
            q = q.eq(k, v)
    if order:
        q = q.order(order, desc=not ascending)
    if limit:
        q = q.limit(limit)
    return rows(q)


def select_one(table, filters, select="*"):
    data = select(table, filters=filters, select=select, limit=1)
    return data[0] if data else None


def rpc(fn, payload=None):
    return rows(get_client().rpc(fn, payload or {}))

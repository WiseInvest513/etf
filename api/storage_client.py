"""Finite Redis I/O budgets for the pinned Upstash SDK; no hidden REST retries."""
import httpx
from upstash_redis import Redis


def bounded_redis(url, token):
    client=Redis(url=url,token=token,rest_retries=0,allow_telemetry=False)
    # Upstash 1.7.0 creates an httpx.Client(timeout=None) and exposes no timeout
    # constructor option. Keep this adapter isolated and covered by an SDK-level
    # test; requirements pins the compatible version rather than silently drifting.
    client._http._client.timeout=httpx.Timeout(2.0,connect=1.0,pool=0.5)
    return client

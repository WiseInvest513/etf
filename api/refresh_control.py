"""Shared leases and bounded retry windows for read-through public snapshots."""
import math
import time


class RefreshControl:
    def __init__(self, read, write, acquire=lambda key: 'local', release=lambda *args: None, clock=time.time):
        self.read, self.write, self.acquire, self.release, self.clock = read, write, acquire, release, clock

    def start(self, key):
        try:
            retry = self.read(key + ':retry')
            until = retry.get('until', 0) if isinstance(retry, dict) else 0
            if isinstance(until, (int, float)) and math.isfinite(until) and until > self.clock():
                return None
            return self.acquire(key)
        except Exception:
            # A storage outage must not fan out into independent provider calls.
            return None

    def failed(self, key, seconds=300):
        try:
            self.write(key + ':retry', {'until': self.clock() + seconds}, seconds)
        except Exception:
            pass

    def finish(self, key, token):
        try:
            self.release(key, token)
        except Exception:
            pass  # Ownership-aware leases also have a bounded expiry.

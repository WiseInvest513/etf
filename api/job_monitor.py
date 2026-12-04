"""Bounded cron outcomes; no provider payloads, credentials or user data."""
from datetime import datetime, timezone
from functools import wraps
from inspect import signature
import logging
import secrets
import time

PREFIX = 'wiseticks:jobs:v1:'
logger = logging.getLogger(__name__)


def outcome(value):
    if not isinstance(value, dict):
        return 'success'
    if value.get('skipped') is True:
        return 'skipped'
    if (value.get('ok') is False or value.get('published') is False or value.get('snapshot_status') == 'partial'
            or value.get('status') in {'partial','stale','unavailable','empty'}):
        return 'degraded'
    states = [outcome(child) for child in value.values() if isinstance(child, dict)]
    return 'degraded' if 'degraded' in states else 'skipped' if 'skipped' in states else 'success'


class JobRuns:
    def __init__(self, read, write, authorize, read_many=None, clock=time.time):
        self.read, self.write, self.authorize, self.read_many, self.clock = read, write, authorize, read_many, clock
        self.names = set()

    def _save(self, key, record, ttl):
        try:
            self.write(PREFIX + key, record, ttl)
        except Exception:
            logger.warning('Job status persistence unavailable')

    def track(self, name, field=None, choices=()):
        names = {f'{name}:{value}' for value in choices} if field else {name}
        self.names.update(names)

        def decorate(function):
            sig = signature(function)

            @wraps(function)
            def wrapped(*args, **kwargs):
                bound = sig.bind(*args, **kwargs)
                bound.apply_defaults()
                self.authorize(bound.arguments.get('authorization'))
                value = bound.arguments.get(field) if field else None
                key = f'{name}:{value}' if field else name
                if key not in names:
                    return function(*args, **kwargs)  # Invalid input cannot grow the keyspace.
                started = self.clock()
                record = {'run_id': secrets.token_hex(12), 'started_at': datetime.fromtimestamp(started, timezone.utc).isoformat(),
                          'status': 'running', 'finished_at': None, 'duration_ms': None}
                self._save(key, record, 14 * 86400)
                try:
                    result = function(*args, **kwargs)
                    record['status'] = outcome(result)
                    return result
                except Exception as error:
                    record.update(status='failed', http_status=getattr(error, 'status_code', 500))
                    raise
                finally:
                    ended = self.clock()
                    record.update(finished_at=datetime.fromtimestamp(ended, timezone.utc).isoformat(),
                                  duration_ms=round((ended-started)*1000))
                    self._save(key, record, 14 * 86400)
                    if record['status'] == 'success':
                        self._save(key+':last-success', record, 90 * 86400)
                    logger.info('Job %s status=%s duration_ms=%s', key, record['status'], record['duration_ms'])
            return wrapped
        return decorate

    def status(self):
        keys = [PREFIX + key + suffix for key in sorted(self.names) for suffix in ('', ':last-success')]
        values = self.read_many(keys) if self.read_many else {key:self.read(key) for key in keys}
        return {key: {'latest':values.get(PREFIX+key), 'last_success':values.get(PREFIX+key+':last-success')}
                for key in sorted(self.names)}

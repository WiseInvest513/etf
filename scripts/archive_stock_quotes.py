#!/usr/bin/env python3
"""Archive prices from an existing local QDII snapshot; never call a provider.

Example: python3 scripts/archive_stock_quotes.py --input PATH --output NEW_DIR
An explicit input and an isolated output prevent overwriting another chat's data.
"""
import argparse
import json
import os
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from api.stock_quotes import local_quote_payload
from api.stock_quote_storage import LocalStockQuoteStore

MAX_INPUT_BYTES = 16 * 1024 * 1024


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--input', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    parser.add_argument('--max-symbols', type=int, default=500)
    parser.add_argument('--archive-days', type=int, default=400, help='Maximum distinct archived dates; no automatic deletion')
    parser.add_argument('--archive-mb', type=int, default=32)
    args = parser.parse_args(argv)
    if os.environ.get('VERCEL') or os.environ.get('VERCEL_ENV') or os.environ.get('APP_ENV', '').lower() in {'production', 'prod'}:
        parser.error('This filesystem pilot is disabled in production')
    try:
        if args.input.resolve() == args.output.resolve() or args.output.resolve() in args.input.resolve().parents:
            raise ValueError('The archive directory must be separate from the input')
        with args.input.open('rb') as handle:
            raw = handle.read(MAX_INPUT_BYTES + 1)
        if len(raw) > MAX_INPUT_BYTES:
            raise ValueError('Input exceeds 16 MiB; no data written')
        payload = json.loads(raw)
        if not isinstance(payload, dict):
            raise ValueError('Input must be a snapshot object')
        if 'valuations' in payload:
            payload = local_quote_payload(payload)
        store = LocalStockQuoteStore(args.output, max_symbols=args.max_symbols,
                                    archive_days=args.archive_days, archive_bytes=args.archive_mb * 1024 * 1024)
        result = store.ingest(payload)
        print(json.dumps(result, ensure_ascii=False))
        return 0 if result['status'] == 'saved' else 2
    except (OSError, ValueError, TypeError, KeyError) as exc:
        print(f'Stock archive stopped; existing complete files retained: {exc}', file=sys.stderr)
        return 1


if __name__ == '__main__':
    raise SystemExit(main())

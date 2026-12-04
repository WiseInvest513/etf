import json
import os
import tempfile
import unittest
from datetime import datetime, timezone
from pathlib import Path
from unittest.mock import patch
from starlette.requests import Request
from fastapi import Response

from api.local_qdii import read_local_qdii
import api.index as api


class LocalQdiiTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.path = Path(self.temp.name)/"snapshot.json"
        self.now = datetime.now(timezone.utc)
        self.payload={"holdings":{"portfolios":{}},"valuations":{"schema_version":"3","status":"partial","updated_at":self.now.isoformat(),"funds":[{"code":f"{i:06d}"} for i in range(31)]}}
        self.path.write_text(json.dumps(self.payload))
        self.env=patch.dict(os.environ,{"WISEETF_LOCAL_QDII_SNAPSHOT":str(self.path),"VERCEL":"","VERCEL_ENV":"","APP_ENV":"development"})
        self.env.start()
        self.request=Request({"type":"http","scheme":"http","server":("127.0.0.1",5555),"path":"/api/v2/qdii/valuations","headers":[]})

    def tearDown(self):
        self.env.stop();self.temp.cleanup()

    def test_local_snapshot_keeps_quality_status_and_rejects_production_or_remote_hosts(self):
        self.assertEqual(read_local_qdii(self.request,now=self.now)["valuations"]["status"],"partial")
        with patch.dict(os.environ,{"VERCEL":"1"}):self.assertIsNone(read_local_qdii(self.request))
        with patch.dict(os.environ,{"VERCEL_ENV":"production"}):self.assertIsNone(read_local_qdii(self.request))
        with patch.dict(os.environ,{"APP_ENV":"production"}):self.assertIsNone(read_local_qdii(self.request))
        remote=Request({"type":"http","scheme":"https","server":("www.wise-etf.com",443),"path":"/api/v2/qdii/valuations","headers":[]})
        self.assertIsNone(read_local_qdii(remote));self.assertIsNone(read_local_qdii(None))

    def test_expired_local_file_is_stale_and_invalid_file_falls_back(self):
        from datetime import timedelta
        self.assertEqual(read_local_qdii(self.request,now=self.now+timedelta(minutes=16))["valuations"]["status"],"stale")
        self.assertIsNone(read_local_qdii(self.request,now=self.now-timedelta(seconds=1)))
        self.path.write_text("broken")
        self.assertIsNone(read_local_qdii(self.request))
        self.path.write_text(json.dumps({"holdings":[],"valuations":[]}))
        self.assertIsNone(read_local_qdii(self.request))

    def test_local_snapshot_still_enforces_member_access_without_providers_or_cache_writes(self):
        response=Response()
        with patch.object(api,"_yf_batch_quote_rows") as upstream, patch.object(api,"_cache_set") as write,patch.object(api.wise_auth,"optional_user",return_value=None):
            result=api.api_qdii_valuations(response,self.request)
        self.assertEqual(len(result["funds"]),12);self.assertEqual(result["access"]["locked_count"],19)
        self.assertEqual(response.headers["Cache-Control"],"private, no-store")
        upstream.assert_not_called();write.assert_not_called()


if __name__=="__main__":unittest.main()

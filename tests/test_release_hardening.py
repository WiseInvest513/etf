"""Failure-path release tests. No real provider, Redis or local database writes."""
import asyncio
from datetime import datetime, timezone
from email.utils import format_datetime
from fnmatch import fnmatchcase
import importlib.util
import json
import tempfile
from pathlib import Path
from types import SimpleNamespace
import unittest
import zipfile
from unittest.mock import Mock, patch

import httpx
import requests
from fastapi import HTTPException, Response
import api.index as api
from api.job_monitor import JobRuns, PREFIX as JOB_PREFIX, outcome
from api.market_charts import MarketCharts, PREFIX as CHART_PREFIX
from api.refresh_control import RefreshControl
from api.snapshot_files import save_snapshot, merge_snapshot
from api.storage_client import bounded_redis
from scripts.check_release_readiness import audit
from scripts import prepare_release
from scripts.prepare_release import prepare


class ProviderRecoveryTests(unittest.TestCase):
    def test_rate_limit_defers_chart_and_batch_without_invalidating_auth(self):
        for method in [lambda:api._yf_chart('NVDA'),lambda:api._yf_batch_quote_rows(['NVDA','MU'],chunk_size=1)]:
            with self.subTest(method=method),patch.object(api,'_YF_COOLDOWN_UNTIL',0),patch.object(api,'_cache_get',return_value=None),patch.object(api,'_cache_set') as store,patch.object(api,'_get',return_value=SimpleNamespace(status_code=429,headers={'Retry-After':'45'},ok=False)) as fetch,patch.object(api,'_yf_get_crumb',return_value=('credential',{})),patch.object(api,'_yf_invalidate_crumb') as invalidate:
                method();method()
                self.assertEqual(fetch.call_count,1);invalidate.assert_not_called()
                self.assertEqual(store.call_args.args[2],45)

    def test_http_date_retry_window_is_shared_between_instances(self):
        now=1796256000
        until=format_datetime(datetime.fromtimestamp(now+90,timezone.utc),usegmt=True)
        with patch.object(api,'_YF_COOLDOWN_UNTIL',0),patch.object(api.time,'time',return_value=now),patch.object(api,'_cache_set') as store:
            api._yf_defer(SimpleNamespace(headers={'Retry-After':until}))
            record=store.call_args.args[1]
        with patch.object(api,'_YF_COOLDOWN_UNTIL',0),patch.object(api.time,'time',return_value=now),patch.object(api,'_cache_get',return_value=record),patch.object(api,'_get') as fetch:
            self.assertIsNone(api._yf_chart('MU'));fetch.assert_not_called()

    def test_failed_cold_chart_persists_cooldown_for_next_instance(self):
        cache={};fetch=Mock(side_effect=requests.Timeout())
        service=lambda:MarketCharts(fetch_chart=fetch,read=cache.get,write=lambda k,v,t:cache.update({k:v}),clock=lambda:100000)
        for instance in [service(),service()]:
            with self.assertRaises(ValueError):instance.get('BTC','1h')
        self.assertEqual(fetch.call_count,1)
        self.assertIn(CHART_PREFIX+'BTC:1h:retry',cache)

    def test_shared_lease_miss_never_calls_provider_and_release_is_owned(self):
        fetch=Mock();release=Mock()
        service=MarketCharts(fetch_chart=fetch,acquire=lambda key:None,release=release)
        with self.assertRaises(ValueError):service.get('BTC','1d')
        fetch.assert_not_called();release.assert_not_called()
        control=RefreshControl(lambda key:None,lambda *args:None,acquire=lambda key:'owner',release=release)
        token=control.start('snapshot');control.finish('snapshot',token)
        release.assert_called_once_with('snapshot','owner')

    def test_redis_sdk_has_finite_timeouts_and_does_not_retry(self):
        client=bounded_redis('https://redis.example','test-token')
        self.assertEqual(client._http._retries,0)
        self.assertEqual(client._http._client.timeout.read,2)
        requests_seen=[]
        def handler(request):
            requests_seen.append(request)
            raise httpx.ReadTimeout('test timeout',request=request)
        client._http._client.close()
        client._http._client=httpx.Client(transport=httpx.MockTransport(handler),timeout=httpx.Timeout(2,connect=1))
        with self.assertRaises(httpx.ReadTimeout):client.get('key')
        self.assertEqual(len(requests_seen),1)
        client._http.close()


class AutomationStatusTests(unittest.TestCase):
    def monitor(self):
        self.cache={}
        return JobRuns(self.cache.get,lambda k,v,t:self.cache.update({k:dict(v)}),lambda token:None,clock=lambda:1000)

    def test_failure_preserves_last_success_and_does_not_store_error_details(self):
        runs=self.monitor()
        @runs.track('example')
        def task(authorization=None):return {'ok':True}
        task();success=self.cache[JOB_PREFIX+'example:last-success']
        @runs.track('example')
        def broken(authorization=None):raise HTTPException(503,'sensitive upstream response')
        with self.assertRaises(HTTPException):broken()
        self.assertEqual(self.cache[JOB_PREFIX+'example']['status'],'failed')
        self.assertEqual(self.cache[JOB_PREFIX+'example:last-success'],success)
        self.assertNotIn('sensitive',json.dumps(self.cache))

    def test_unauthorized_request_does_not_create_job_records(self):
        writes=Mock()
        runs=JobRuns(lambda key:None,writes,lambda token:(_ for _ in ()).throw(HTTPException(401)))
        @runs.track('quotes')
        def task(authorization=None):return {'ok':True}
        with self.assertRaises(HTTPException):task()
        writes.assert_not_called()

    def test_false_success_and_skipped_windows_are_distinct(self):
        self.assertEqual(outcome({'result':{'published':False}}),'degraded')
        self.assertEqual(outcome({'result':{'skipped':True,'published':False}}),'skipped')
        self.assertEqual(outcome({'snapshot_status':'partial'}),'degraded')

    def test_production_cannot_enable_insecure_cron_access(self):
        for env in [{'APP_ENV':'production','ALLOW_INSECURE_LOCAL_JOBS':'1'}, {'VERCEL_ENV':'production','APP_ENV':'development'}]:
            with patch.dict(api.os.environ,env,clear=True),self.assertRaises(HTTPException):api._require_job_secret(None)

    def test_ops_status_requires_secret_and_never_refreshes_or_leaks_holdings(self):
        with patch.dict(api.os.environ,{'CRON_SECRET':'test-secret'},clear=True),patch.object(api,'_cache_mget',return_value={api.QDII_V3_HOLDINGS_KEY:{'status':'partial','portfolios':{'PRIVATE':{'weight':20}}}}),patch.object(api,'_yf_batch_quote_rows') as upstream:
            with self.assertRaises(HTTPException):api.operational_status(Response(),None)
            response=Response();result=api.operational_status(response,'Bearer test-secret')
            self.assertNotIn('PRIVATE',json.dumps(result));self.assertEqual(response.headers['cache-control'],'private, no-store')
            upstream.assert_not_called()


class SnapshotWriteTests(unittest.TestCase):
    def quote(self,price=100,observed='2026-12-02T21:00:00+00:00'):
        return {'fetchedAt':'2026-12-03T00:00:00+00:00','quotes':[{'symbol':'MU','price':price,'asOf':observed}]}

    def test_failed_or_regressed_quotes_never_erase_previous_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            file=Path(tmp)/'quotes.json';save_snapshot(file,self.quote());before=file.read_bytes()
            for payload in [self.quote(None),self.quote(10,'2026-12-01T21:00:00+00:00'),self.quote(10,'2099-01-01T00:00:00+00:00')]:
                with self.assertRaises(ValueError):save_snapshot(file,payload)
                self.assertEqual(file.read_bytes(),before)

    def test_interrupted_atomic_replace_retains_old_file(self):
        with tempfile.TemporaryDirectory() as tmp:
            file=Path(tmp)/'quotes.json';save_snapshot(file,self.quote());before=file.read_bytes()
            with patch('api.snapshot_files.os.replace',side_effect=OSError('interrupted')),self.assertRaises(OSError):save_snapshot(file,self.quote(101))
            self.assertEqual(file.read_bytes(),before)
            self.assertEqual(len(list(Path(tmp).iterdir())),1)

    def test_unavailable_calendar_days_keep_previous_events(self):
        old={'coverage':[{'date':'2026-12-01','status':'available','events':[{'symbol':'MU'}]}]}
        new={'fetchedAt':'2026-12-03T00:00:00Z','coverage':[{'date':'2026-12-01','status':'unavailable','events':[]},{'date':'2026-12-02','status':'available','events':[]}]}
        result=merge_snapshot('calendar',old,new)
        self.assertEqual(result['coverage'][0]['events'],[{'symbol':'MU'}])

    def test_news_rejects_script_links_and_preserves_reviewed_translation(self):
        stamp='2026-12-03T00:00:00Z';row={'title':'Headline','url':'https://example.com/news','publishedAt':'2026-12-02T00:00:00Z'}
        result=merge_snapshot('news',{'items':[{**row,'titleZh':'核对后的译文'}]},{'fetchedAt':stamp,'items':[row]})
        self.assertEqual(result['items'][0]['titleZh'],'核对后的译文')
        with self.assertRaises(ValueError):merge_snapshot('news',{}, {'fetchedAt':stamp,'items':[{**row,'url':'javascript:alert(1)'}]})

    def test_collector_import_is_inert_and_window_is_not_fixed_to_november(self):
        file=Path('stocks-preview/collect-public-snapshots.py')
        with patch('urllib.request.urlopen') as network:
            spec=importlib.util.spec_from_file_location('manual_collector',file);module=importlib.util.module_from_spec(spec);spec.loader.exec_module(module)
            network.assert_not_called()
        self.assertNotIn('date(2026,11,1)',file.read_text())


class WeChatFavoritesTests(unittest.TestCase):
    def setUp(self):
        self.records={}
        self.redis=Mock(get=lambda key:self.records.get(key),set=lambda key,value,**kwargs:self.records.update({key:value}))

    def test_bare_openid_cannot_read_or_modify_favorites(self):
        with patch.object(api,'_get_redis',return_value=self.redis):
            for operation in [lambda:api.get_favorites('victim',Response(),None),lambda:api.save_favorites(api.FavoritesBody(openid='victim',favorites=['019172']),Response(),None)]:
                with self.assertRaises(HTTPException) as raised:operation()
                self.assertEqual(raised.exception.status_code,401)
        self.assertEqual(self.records,{})

    def test_real_code_exchange_token_is_owner_scoped_and_does_not_expose_session_key(self):
        provider=SimpleNamespace(ok=True,json=lambda:{'openid':'owner','session_key':'server-only-key'})
        with patch.dict(api.os.environ,{'WX_APPID':'id','WX_SECRET':'secret'}),patch.object(api,'_get',return_value=provider),patch.object(api,'_get_redis',return_value=self.redis):
            login=api.wx_login(api.WxLoginBody(code='valid-code'))
            self.assertNotIn('server-only-key',json.dumps(login))
            token='Bearer '+login['session_token']
            with self.assertRaises(HTTPException) as raised:api.get_favorites('victim',Response(),token)
            self.assertEqual(raised.exception.status_code,403)
            api.save_favorites(api.FavoritesBody(openid='owner',favorites=['019172']),Response(),token)
            self.assertEqual(api.get_favorites('owner',Response(),token),{'favorites':['019172']})

    def test_missing_wechat_credentials_has_real_failure_status(self):
        with patch.dict(api.os.environ,{},clear=True),self.assertRaises(HTTPException) as raised:api.wx_login(api.WxLoginBody(code='code'))
        self.assertEqual(raised.exception.status_code,503)

    def test_favorites_storage_failure_is_not_an_empty_success(self):
        with patch.object(api,'_require_wx_owner'),patch.object(api,'_get_redis',return_value=Mock(get=Mock(side_effect=OSError('private detail')),set=Mock(side_effect=OSError('private detail')))):
            for operation in [lambda:api.get_favorites('owner',Response(),'Bearer token'),lambda:api.save_favorites(api.FavoritesBody(openid='owner',favorites=[]),Response(),'Bearer token')]:
                with self.assertRaises(HTTPException) as raised:operation()
                self.assertEqual(raised.exception.status_code,503)
                self.assertNotIn('private detail',raised.exception.detail)


class ReleasePreflightTests(unittest.TestCase):
    def setUp(self):
        self.tmp=tempfile.TemporaryDirectory();self.addCleanup(self.tmp.cleanup)
        self.root=Path(self.tmp.name)
        self.env={'APP_ENV':'production','KV_REST_API_URL':'https://redis.example','KV_REST_API_TOKEN':'private-redis-value',
                  'CRON_SECRET':'private-cron-value','WISE_AUTH_CLIENT_SECRET':'private-sso-value'}
        self.now=datetime(2026,12,3,tzinfo=timezone.utc)
        directory=self.root/'stocks-preview/data';directory.mkdir(parents=True)
        for kind in ['quotes','news','calendar']:
            (directory/f'{kind}.json').write_text(json.dumps({'fetchedAt':'2026-12-02T23:00:00Z'}))

    def report(self,**kwargs):return audit(root=self.root,env=self.env,now=self.now,check_git=False,**kwargs)

    def test_preflight_never_prints_secrets_or_claims_cloud_verified(self):
        result=self.report()
        self.assertTrue(result['ready']);self.assertFalse(result['cloud_verified'])
        serialized=json.dumps(result)
        for secret in ['private-redis-value','private-cron-value','private-sso-value']:self.assertNotIn(secret,serialized)

    def test_stale_future_and_missing_inputs_block_release(self):
        (self.root/'stocks-preview/data/quotes.json').write_text('{"fetchedAt":"2026-11-25T00:00:00Z"}')
        (self.root/'stocks-preview/data/news.json').write_text('{"fetchedAt":"2099-01-01T00:00:00Z"}')
        (self.root/'stocks-preview/data/calendar.json').unlink()
        result=self.report();codes={row['code'] for row in result['blockers']}
        self.assertFalse(result['ready'])
        self.assertTrue({'stale_stock_quotes','future_snapshot','missing_stock_calendar'}<=codes)

    def test_production_cannot_ship_local_bypasses(self):
        self.env.update(ALLOW_INSECURE_LOCAL_JOBS='1',VITE_LOCAL_AUTH_BYPASS='true',WISEETF_LOCAL_QDII_SNAPSHOT='/tmp/local.json')
        codes={row['code'] for row in self.report()['blockers']}
        self.assertTrue({'insecure_jobs','local_auth_flag','local_snapshot'}<=codes)

    def test_git_missing_runtime_files_are_detected_without_mutation(self):
        directory=self.root/'src';directory.mkdir();(directory/'RequiredPage.jsx').write_text('export default null;')
        with patch('scripts.check_release_readiness.subprocess.run',return_value=SimpleNamespace(stdout=b'package.json\0')) as git:
            result=audit(root=self.root,env=self.env,now=self.now)
        self.assertIn('untracked_runtime',{row['code'] for row in result['blockers']})
        self.assertEqual(git.call_args.args[0],['git','ls-files','-z'])

    def test_git_checks_public_learning_and_onchain_images_but_not_design_sources(self):
        required = ['public/learn/etf/example.jpg', 'public/onchain/guide.webp', 'assets/runtime/chart.svg']
        for name in required + [prefix + 'draft.png' for prefix in prepare_release.IMAGE_SOURCE_DIRS]:
            path = self.root / name
            path.parent.mkdir(parents=True, exist_ok=True)
            path.write_bytes(b'fixture')
        tracked = ['package.json','package-lock.json','requirements.txt','requirements.constraints.txt',
                   'vercel.json','.python-version','.vercelignore']
        tracked += [f'stocks-preview/data/{name}.json' for name in ('news','calendar','quotes')]
        with patch('scripts.check_release_readiness.subprocess.run',
                   return_value=SimpleNamespace(stdout='\0'.join(tracked).encode())):
            result = audit(root=self.root, env=self.env, now=self.now)
        [blocker] = result['blockers']
        self.assertEqual(blocker['code'], 'untracked_runtime')
        self.assertTrue(blocker['message'].startswith('3 runtime files'))
        for name in required:
            self.assertIn(name, blocker['message'])

    def test_git_preflight_checks_merged_inputs_but_not_generated_hold_data(self):
        expected=['data/hold/13f/index.json','public/hold/avatars/example.jpg','public/ipo-data/hk.json',
                  'public/ipo-logos/example.png','.github/workflows/ipo-refresh.yml','.github/workflows/hold-public-actions.yml']
        for name in expected+['public/hold/data/index.json']:
            path=self.root/name
            path.parent.mkdir(parents=True,exist_ok=True)
            path.write_text('{"status":"ok"}')
        tracked=['package.json','package-lock.json','requirements.txt','requirements.constraints.txt','vercel.json',
                 '.python-version','.vercelignore']+[f'stocks-preview/data/{name}.json' for name in ('news','calendar','quotes')]
        with patch('scripts.check_release_readiness.subprocess.run',return_value=SimpleNamespace(stdout='\0'.join(tracked).encode())):
            result=audit(root=self.root,env=self.env,now=self.now)
        [blocker]=result['blockers']
        self.assertEqual(blocker['code'],'untracked_runtime')
        self.assertTrue(blocker['message'].startswith('6 runtime files'))
        for name in expected:self.assertIn(name,blocker['message'])

    def test_partial_ipo_update_is_distinct_from_last_success(self):
        directory=self.root/'public/ipo-data'
        directory.mkdir(parents=True)
        (directory/'us.json').write_text(json.dumps({'status':'stale','updatedAt':'2026-07-29','partialUpdatedAt':'2026-12-02'}))
        result=self.report()
        snapshot=next(s for s in result['sources'] if s['id']=='ipo_us')
        self.assertEqual(snapshot['last_success'],'2026-07-29')
        self.assertEqual(snapshot['partial_update'],'2026-12-02')
        self.assertTrue(any('IPO us snapshot is stale' in message for message in result['warnings']))

    def test_serverless_package_includes_catalog_and_all_seed_snapshots(self):
        config=json.loads(Path('vercel.json').read_text())
        patterns = config['functions']['api/index.py']['includeFiles'].strip('{}').split(',')
        excluded = config['functions']['api/index.py']['excludeFiles'].strip('{}').split(',')
        for name in ('dist/ipo-social/us/example.jpg', 'public/ipo-data/us.json',
                     'public/hold/data/index.json', 'data/hold/13f/buffett.json'):
            self.assertTrue(any(fnmatchcase(name, pattern) for pattern in excluded), name)
        required = (
            'api/crypto_history_snapshot.json', 'api/index_history_snapshot.json',
            'api/index_reference_snapshot.json', 'api/macro_snapshot.json',
            'api/data/earnings-calendar.json', 'api/data/earnings-results.json',
            'catalog/products.v1.json', 'stocks-preview/taxonomy.json',
        )
        for name in required:
            with self.subTest(name=name):
                self.assertTrue(Path(name).is_file())
                self.assertTrue(any(fnmatchcase(name, pattern) for pattern in patterns))
                self.assertFalse(any(fnmatchcase(name, pattern) for pattern in excluded))


class ReleaseExportTests(unittest.TestCase):
    def test_export_omits_only_source_directories_and_keeps_the_checker(self):
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp) / 'repo'
            required = ['scripts/check-images.mjs', 'public/learn/etf/example.jpg', 'public/onchain/guide.webp',
                        'assets/source-images-other/logo.svg', 'skills/wiseticks-ui/SKILL.md']
            excluded = ['assets/source-images/originals/large.png',
                        'assets/fed-july-2026-illustrations/draft.jpg',
                        'skills/wiseticks-ui/references/example.png']
            for name in required + excluded:
                file = root / name
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_bytes(b'fixture')
            destination = Path(tmp) / 'candidate'
            prepare(destination, root=root)
            manifest = json.loads((destination / 'source-manifest.json').read_text())
            self.assertEqual({item['path'] for item in manifest['files']}, set(required))
            with zipfile.ZipFile(destination / 'wiseticks-source.zip') as archive:
                self.assertEqual(set(archive.namelist()), {'wiseticks/'+name for name in required})

    def test_cli_stops_before_writing_candidate_on_image_check_failure(self):
        with tempfile.TemporaryDirectory() as tmp:
            destination = Path(tmp) / 'candidate'
            with patch.object(prepare_release.subprocess, 'run', return_value=SimpleNamespace(returncode=2)) as run, \
                    patch.object(prepare_release, 'prepare') as export:
                self.assertEqual(prepare_release.main(['--output', str(destination)]), 2)
                run.assert_called_once_with(['node', 'scripts/check-images.mjs'], cwd=prepare_release.ROOT,
                                            stdout=prepare_release.sys.stderr)
                export.assert_not_called()
            self.assertFalse(destination.exists())

    def test_hold_build_inputs_are_included_without_other_private_data(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/'repo';root.mkdir()
            required=['data/hold/funds.json','data/hold/13f/index.json',
                      'data/hold/13f/buffett.json','data/hold/13f/raw/filing.xml.gz',
                      'data/hold/public-actions/companies.json','data/hold/public-actions/latest.json',
                      'data/hold/public-actions/raw/form4.xml.gz']
            excluded=['data/private/portfolio.json','data/other/secrets.json',
                      'data/hold/.env.local','data/hold/local.db']
            for name in required+excluded:
                file=root/name;file.parent.mkdir(parents=True,exist_ok=True);file.write_text('{}')
            destination=Path(tmp)/'candidate';prepare(destination,root=root)
            manifest=json.loads((destination/'source-manifest.json').read_text())
            self.assertEqual({item['path'] for item in manifest['files']},set(required))
            with zipfile.ZipFile(destination/'wiseticks-source.zip') as archive:
                self.assertEqual(set(archive.namelist()),{'wiseticks/'+name for name in required})

    def test_export_excludes_private_files_and_refuses_overwrite(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/'repo';root.mkdir();(root/'src').mkdir()
            (root/'src/App.jsx').write_text('export default null;')
            (root/'.env.local').write_text('API_SECRET=private-example-value')
            (root/'wise_etf.db').write_text('local history')
            destination=Path(tmp)/'candidate';result=prepare(destination,root=root)
            self.assertFalse(result['deployment_performed'])
            with zipfile.ZipFile(destination/'wiseticks-source.zip') as archive:
                self.assertEqual(archive.namelist(),['wiseticks/src/App.jsx'])
            with self.assertRaises(ValueError):prepare(destination,root=root)

    def test_embedded_local_secret_prevents_source_export(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/'repo';root.mkdir();(root/'src').mkdir()
            (root/'.env.local').write_text('API_SECRET=private-example-value')
            (root/'src/accidental-secret.js').write_text('const secret="private-example-value";')
            with self.assertRaises(ValueError) as error:prepare(Path(tmp)/'candidate',root=root)
            self.assertNotIn('private-example-value',str(error.exception))

    def test_private_production_env_setting_is_not_exported(self):
        with tempfile.TemporaryDirectory() as tmp:
            root=Path(tmp)/'repo';root.mkdir();(root/'.env.production').write_text('VITE_PRIVATE_KEY=private-value')
            with self.assertRaises(ValueError):prepare(Path(tmp)/'candidate',root=root)


if __name__=='__main__':unittest.main()

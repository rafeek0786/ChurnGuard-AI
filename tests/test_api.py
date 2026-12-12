"""Actual local API regressions. No customer dataset or private runtime state."""
from io import BytesIO
import threading
import time

import numpy as np
import pandas as pd
import pytest
from fastapi.testclient import TestClient

from churnguard.api import COOKIE, MAX_REQUEST, create_app
from churnguard.data import demo_data
from churnguard.modeling import predict


def client_for(app):
    return TestClient(app, base_url='http://127.0.0.1', client=('127.0.0.1', 50000))


def bootstrap(client):
    response = client.get('/api/state')
    assert response.status_code == 200, response.text
    return response.json(), {'X-CSRF-Token': response.json()['csrf_token']}


def wait_job(client):
    deadline = time.monotonic() + 60
    while time.monotonic() < deadline:
        job = client.get('/api/job').json()
        if job['status'] != 'running':
            return job
        time.sleep(.025)
    pytest.fail('Actual small-fixture model fit did not complete within60seconds.')


@pytest.fixture(scope='module')
def fitted():
    app = create_app()
    with client_for(app) as client:
        _, headers = bootstrap(client)
        frame = demo_data(600)
        frame['customer_id'] = ['fixture-' + str(i) for i in range(len(frame))]
        frame['monthly_charge'] = frame['monthly_charge'].astype(str)
        frame.loc[0, 'monthly_charge'] = '  '
        upload = client.post('/api/upload', headers=headers, files={'file': ('synthetic.csv', frame.to_csv(index=False).encode(), 'text/csv')})
        assert upload.status_code == 200, upload.text
        started = client.post('/api/train', headers=headers)
        assert started.status_code == 200, started.text
        job = wait_job(client)
        assert job['status'] == 'completed', job
        yield app, client, headers, frame


def test_bootstrap_truthful_empty_risk_and_security_cookie():
    with client_for(create_app()) as client:
        response = client.get('/api/state')
        state = response.json()
        assert state['dataset']['source'] == 'synthetic_demo'
        assert state['model'] is None and state['summary']['high_risk_count'] is None
        assert state['summary']['scored_count'] == 0 and state['analytics']['risk_distribution'] == []
        assert state['analytics']['risk_matrix'] == []
        assert len(state['csrf_token']) >= 32
        assert 'httponly' in response.headers['set-cookie'].lower()
        assert 'samesite=strict' in response.headers['set-cookie'].lower()
        assert response.headers['cache-control'] == 'no-store'


@pytest.mark.parametrize('headers', [
    {'Host': 'attacker.example'}, {'Origin': 'https://attacker.example'},
    {'Origin': 'http://localhost'}, {'X-Forwarded-For': '127.0.0.1'},
    {'X-Forwarded-Host': 'localhost'}, {'Forwarded': 'for=127.0.0.1'},
    {'Sec-Fetch-Site': 'cross-site'}, {'Host': '127.0.0.1:not-a-port'},
])
def test_loopback_boundary_rejects_unauthorized_hosts_origins_and_proxy_headers(headers):
    with client_for(create_app()) as client:
        assert client.get('/api/state', headers=headers).status_code == 403


def test_remote_peer_and_duplicate_host_rejected():
    app = create_app()
    with TestClient(app, base_url='http://127.0.0.1', client=('192.168.1.5', 50000)) as client:
        assert client.get('/api/state').status_code == 403
    with client_for(create_app()) as client:
        assert client.get('/api/state', headers=[('Host', '127.0.0.1'), ('Host', 'attacker.example')]).status_code == 403


def test_csrf_session_isolation_and_no_unauthorized_initialization():
    app = create_app()
    with client_for(app) as first, client_for(app) as second:
        assert first.get('/api/customers').status_code == 401
        state_a, headers_a = bootstrap(first)
        state_b, headers_b = bootstrap(second)
        assert first.cookies[COOKIE] != second.cookies[COOKIE]
        assert state_a['csrf_token'] != state_b['csrf_token']
        assert first.post('/api/dataset', json={'mode': 'demo'}).status_code == 403
        assert first.post('/api/dataset', headers=headers_b, json={'mode': 'demo'}).status_code == 403
        assert first.post('/api/dataset', headers={**headers_a, 'Origin': 'http://127.0.0.1'}, json={'mode': 'demo'}).status_code == 200
        assert second.get('/api/job').json()['status'] == 'idle'


def test_session_cap_and_expiration_are_bounded():
    app = create_app(max_sessions=1, ttl=30)
    with client_for(app) as first, client_for(app) as second:
        _, headers = bootstrap(first)
        assert second.get('/api/state').status_code == 429
        session = next(iter(app.state.store.sessions.values()))
        session.touched -= 31
        assert first.get('/api/customers').status_code == 401
        assert second.get('/api/state').status_code == 200


def test_upload_validation_preserves_existing_dataset():
    with client_for(create_app()) as client:
        state, headers = bootstrap(client)
        response = client.post('/api/upload', headers=headers, files={'file': ('invalid.csv', b'not,a,valid,training,file\n1,2,3,4,5', 'text/csv')})
        assert response.status_code == 422
        assert client.get('/api/state').json()['dataset']['id'] == state['dataset']['id']
        assert client.post('/api/dataset', headers=headers, json={'mode': 'unknown'}).status_code == 422


def test_request_size_and_pagination_limits():
    with client_for(create_app()) as client:
        _, headers = bootstrap(client)
        assert client.post('/api/dataset', headers={**headers, 'content-length': str(MAX_REQUEST + 1)}, content=b'{}').status_code == 413
        for query in ('page=0', 'page_size=101', 'risk=Critical', 'segment=Invented', 'search=' + 'x' * 121):
            assert client.get('/api/customers?' + query).status_code == 422
        assert client.post('/api/score', headers=headers).status_code == 409
        assert client.get('/api/export/evaluation.json').status_code == 409


def test_private_multipart_over_one_megabyte_remains_in_memory(monkeypatch):
    import starlette.formparsers as parsers
    original = parsers.SpooledTemporaryFile
    created = []

    def track(*args, **kwargs):
        file = original(*args, **kwargs)
        created.append(file)
        return file

    monkeypatch.setattr(parsers, 'SpooledTemporaryFile', track)
    frame = demo_data(600)
    frame['customer_name'] = ['Synthetic fixture ' + str(i) + 'x' * 1900 for i in range(len(frame))]
    payload = frame.to_csv(index=False).encode()
    assert len(payload) > 1024 * 1024
    with client_for(create_app()) as client:
        _, headers = bootstrap(client)
        response = client.post('/api/upload', headers=headers, files={'file': ('generated.csv', payload, 'text/csv')})
        assert response.status_code == 200, response.text
        assert response.json()['dataset']['rows'] == 600
    assert created and all(not file._rolled and file.closed for file in created)


def test_unauthorized_upload_is_rejected_before_file_parser(monkeypatch):
    import churnguard.api as api

    def forbidden(*args, **kwargs):
        pytest.fail('Untrusted session must never construct a multipart parser.')

    monkeypatch.setattr(api, 'MultiPartParser', forbidden)
    with client_for(create_app()) as client:
        assert client.post('/api/upload', files={'file': ('fixture.csv', b'data', 'text/csv')}).status_code == 401
        bootstrap(client)
        assert client.post('/api/upload', files={'file': ('fixture.csv', b'data', 'text/csv')}).status_code == 403


def test_multipart_shape_and_file_operation_limits_preserve_state():
    app = create_app()
    with client_for(app) as client:
        state, headers = bootstrap(client)
        assert client.post('/api/upload', headers=headers, json={}).status_code == 415
        files = [('file', ('a.csv', b'a', 'text/csv')), ('file', ('b.csv', b'b', 'text/csv'))]
        assert client.post('/api/upload', headers=headers, files=files).status_code == 422
        assert client.get('/api/state').json()['dataset']['id'] == state['dataset']['id']
        assert app.state.store.upload_lock.acquire(blocking=False)
        try:
            assert client.post('/api/upload', headers=headers, files={'file': ('a.csv', b'data', 'text/csv')}).status_code == 409
        finally:
            app.state.store.upload_lock.release()


def test_actual_training_supports_numeric_text_blanks_and_preserves_core_outputs(fitted):
    app, client, _, frame = fitted
    state = client.get('/api/state').json()
    assert state['model'] is not None and len(state['model']['comparison']) == 4
    assert state['summary']['scored_count'] == 600
    assert state['dataset']['source'] == 'uploaded_private'
    assert state['dataset']['excluded_columns'] == ['customer_id']
    assert state['dataset']['missing_values'] == 1
    assert len(state['analytics']['risk_matrix']) == 500
    assert 'train_indices' not in state['model']['metadata']
    session = next(iter(app.state.store.sessions.values()))
    actual = predict(session.bundle, session.x)
    np.testing.assert_allclose(actual.model_churn_score.values, session.scored.model_churn_score.values)
    assert session.scored.customer_id.tolist() == frame.customer_id.tolist()
    assert sum(row['value'] for row in state['analytics']['risk_distribution']) == 600


def test_filtered_pagination_and_generated_record_identifiers(fitted):
    _, client, _, _ = fitted
    first = client.get('/api/customers?page=1&page_size=5').json()
    second = client.get('/api/customers?page=2&page_size=5').json()
    assert first['total'] == 600 and first['pages'] == 120
    assert first['items'][0]['record_id'] == 'CG-00001'
    assert not ({row['record_id'] for row in first['items']} & {row['record_id'] for row in second['items']})
    found = client.get('/api/customers?search=fixture-14&page_size=100').json()
    assert found['total'] > 0 and all('fixture-14' in row['fields']['customer_id'] for row in found['items'])
    high = client.get('/api/customers?risk=High&page_size=100').json()
    assert all(row['risk_band'] == 'High' for row in high['items'])
    new = client.get('/api/customers?segment=New&page_size=100').json()
    assert all(row['fields']['tenure_months'] <= 12 for row in new['items'])


def test_individual_and_actual_batch_exports(fitted):
    _, client, headers, frame = fitted
    schema = client.get('/api/state').json()['feature_schema']
    values = {row['name']: row['default'] for row in schema}
    response = client.post('/api/predict', headers=headers, json={'values': values})
    assert response.status_code == 200, response.text
    assert 0 <= response.json()['risk_score'] <= 1 and response.json()['record_id'] == 'individual'
    assert client.post('/api/predict', headers=headers, json={'values': {}}).status_code == 422
    batch = frame.drop(columns=['churn']).iloc[1:12]
    response = client.post('/api/batch', headers=headers, files={'file': ('batch.csv', batch.to_csv(index=False).encode(), 'text/csv')})
    assert response.status_code == 200, response.text
    assert response.json()['total'] == 11 and len(response.json()['items']) == 11
    assert response.json()['source'] == response.json()['input_source'] == 'uploaded_private'
    assert response.json()['training_source'] == 'uploaded_private'
    downloaded = client.get('/api/export/batch.csv')
    out = pd.read_csv(BytesIO(downloaded.content))
    assert len(out) == 11 and set(out.dataset_source) == {'uploaded_private'}
    assert out.model_churn_score.between(0, 1).all() and 'model' in out and 'trained_at_utc' in out


def test_reports_derive_from_same_actual_model_and_records(fitted):
    _, client, _, _ = fitted
    state = client.get('/api/state').json()
    report = client.get('/api/export/evaluation.json').json()
    assert report['comparison'] == state['model']['comparison']
    assert report['dataset_provenance'] == 'uploaded_private'
    assert 'train_indices' not in report['metadata']
    csv = pd.read_csv(BytesIO(client.get('/api/export/predictions.csv').content))
    assert len(csv) == 600 and 'customer_id' in csv and 'churn' in csv
    assert b'ChurnGuard' in client.get('/api/export/report.html').content
    assert len(pd.read_csv(BytesIO(client.get('/api/export/sample.csv').content))) == 1800
    assert client.get('/api/export/unknown').status_code == 404


def test_dataset_change_invalidates_previous_model_and_batch(fitted):
    _, client, headers, _ = fitted
    previous = client.get('/api/state').json()['dataset']['id']
    updated = client.post('/api/dataset', headers=headers, json={'mode': 'demo'}).json()
    assert updated['dataset']['id'] != previous and updated['model'] is None
    assert updated['summary']['scored_count'] == 0
    assert client.get('/api/export/batch.csv').status_code == 409


def test_worker_failure_and_dataset_change_never_commit_stale_results(monkeypatch):
    import churnguard.api as api
    entered, release = threading.Event(), threading.Event()

    def controlled(frame, target):
        entered.set()
        assert release.wait(5)
        raise DataError('Injected controlled model failure')

    from churnguard.data import DataError
    monkeypatch.setattr(api, 'train', controlled)
    app = create_app()
    with client_for(app) as client:
        _, headers = bootstrap(client)
        assert client.post('/api/train', headers=headers).status_code == 200
        assert entered.wait(2)
        assert client.post('/api/train', headers=headers).status_code == 409
        assert client.post('/api/dataset', headers=headers, json={'mode': 'demo'}).status_code == 200
        release.set()
        job = wait_job(client)
        assert job['status'] == 'failed'
        assert client.get('/api/state').json()['model'] is None
        assert client.post('/api/score', headers=headers).status_code == 409


def test_static_fallback_serves_build_only_and_blocks_api_or_traversal(tmp_path):
    build = tmp_path / 'dist'
    build.mkdir()
    (build / 'index.html').write_text('<h1>Fixture build only</h1>', encoding='utf-8')
    (build / 'brand.svg').write_text('<svg/>', encoding='utf-8')
    with client_for(create_app(frontend_dir=build)) as client:
        assert 'Fixture build only' in client.get('/customers').text
        assert client.get('/customers').headers['cache-control'] == 'no-cache'
        assert client.get('/brand.svg').text == '<svg/>'
        assert client.get('/api/unknown').status_code == 404
        assert client.get('/%2e%2e%5cprivate').status_code == 404


def test_successful_but_stale_training_is_discarded_before_inference(monkeypatch):
    import churnguard.api as api
    entered, release = threading.Event(), threading.Event()

    def controlled(frame, target):
        entered.set()
        assert release.wait(5)
        return None  # Must never reach inference because this dataset was replaced.

    def forbidden_prediction(*args):
        pytest.fail('Stale trained state must be discarded before prediction.')

    monkeypatch.setattr(api, 'train', controlled)
    monkeypatch.setattr(api, 'predict', forbidden_prediction)
    with client_for(create_app()) as client:
        _, headers = bootstrap(client)
        assert client.post('/api/train', headers=headers).status_code == 200
        assert entered.wait(2)
        assert client.post('/api/dataset', headers=headers, json={'mode': 'demo'}).status_code == 200
        release.set()
        assert wait_job(client)['status'] == 'discarded'
        assert client.get('/api/state').json()['model'] is None

def test_batch_input_provenance_is_distinct_from_model_training_source():
    # Source-label-only adapter fixture: no scores or predictions are fabricated.
    app = create_app()
    with client_for(app) as client:
        bootstrap(client)
        session = next(iter(app.state.store.sessions.values()))
        assert session.source == 'synthetic_demo'
        session.bundle = {'selected_model': 'Provenance-only controlled fixture', 'metadata': {'trained_at_utc': '2026-01-01T00:00:00+00:00'}}
        session.batch = pd.DataFrame({'fixture_row': ['No model score in this fixture']})
        session.scored = session.batch.copy()
        batch = pd.read_csv(BytesIO(client.get('/api/export/batch.csv').content))
        assert set(batch.dataset_source) == {'uploaded_private'}
        assert set(batch.input_source) == {'uploaded_private'}
        assert set(batch.training_source) == {'synthetic_demo'}
        current = pd.read_csv(BytesIO(client.get('/api/export/predictions.csv').content))
        assert set(current.dataset_source) == {'synthetic_demo'}
        assert set(current.input_source) == {'synthetic_demo'}
        assert set(current.training_source) == {'synthetic_demo'}

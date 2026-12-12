"""Local browser adapter for the existing, unchanged ChurnGuard ML pipeline.

No datasets/models are written to source or disk. This is a single-user loopback
workstation service, not a LAN/multi-tenant authentication service.
"""
from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor
from contextlib import asynccontextmanager
from dataclasses import dataclass, field
from datetime import datetime, timezone
import ipaddress
import json
import math
from pathlib import Path
import secrets
import threading
import time
from urllib.parse import urlsplit

import numpy as np
import pandas as pd
from fastapi import FastAPI, HTTPException, Request, Response
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field
from starlette.concurrency import run_in_threadpool
from starlette.datastructures import UploadFile
from starlette.formparsers import MultiPartParser, MultiPartException

from .data import DataError, MAX_BYTES, demo_data, prepare, read_csv, safe_csv
from .modeling import predict, train
from .reporting import comparison_csv, html_report, public_evaluation

COOKIE = 'churnguard_session'
MAX_REQUEST = MAX_BYTES + 256 * 1024
MAX_TRAIN_ROWS = 6000
MAX_DENSE_CELLS = 2_000_000
MAX_SESSION_BYTES = 32 * 1024 * 1024
NOW = lambda: datetime.now(timezone.utc).isoformat()
LIMITATIONS = [
    'Synthetic demonstration data is not actual customer evidence.',
    'Model scores are not independently calibrated business probabilities.',
    'Feature importance describes model associations, not physical causes.',
    'Record IDs are generated local row pointers, not verified customer identities.',
    'Tenure segments are explicit descriptive rules, not learned clusters.',
    'Retention guidance is advisory; no customer or subscription action is executed.',
]


class BodyTooLarge(Exception):
    pass


class LocalBoundary:
    """Reject remote/DNS-rebound/cross-site traffic before session data is read."""
    def __init__(self, app):
        self.app = app

    async def __call__(self, scope, receive, send):
        if scope['type'] not in ('http', 'websocket'):
            return await self.app(scope, receive, send)
        if scope['type'] == 'websocket':
            return await send({'type': 'websocket.close', 'code': 1008})
        headers = {k.decode('latin1').lower(): v.decode('latin1') for k, v in scope['headers']}
        host = headers.get('host', '')
        try:
            parsed = urlsplit('http://' + host)
            valid_host = parsed.hostname in ('localhost', '127.0.0.1', '::1') and parsed.path == '' and parsed.username is None and parsed.password is None
            if parsed.port is not None and not 1 <= parsed.port <= 65535:
                valid_host = False
            peer = scope.get('client', ('', 0))[0]
            valid_peer = ipaddress.ip_address(peer).is_loopback
        except (ValueError, TypeError):
            valid_host = valid_peer = False
        if sum(k.lower() == b'host' for k, _ in scope['headers']) != 1 or not valid_host or not valid_peer:
            return await JSONResponse({'detail': 'Loopback host and client required.'}, status_code=403)(scope, receive, send)
        if any(k.startswith('x-forwarded-') or k == 'forwarded' for k in headers):
            return await JSONResponse({'detail': 'Proxy headers are not trusted.'}, status_code=403)(scope, receive, send)
        expected_origin = scope.get('scheme', 'http') + '://' + host
        if headers.get('origin') is not None and headers['origin'] != expected_origin:
            return await JSONResponse({'detail': 'Same-origin requests only.'}, status_code=403)(scope, receive, send)
        if headers.get('sec-fetch-site') == 'cross-site':
            return await JSONResponse({'detail': 'Cross-site requests refused.'}, status_code=403)(scope, receive, send)
        try:
            if int(headers.get('content-length', '0')) > MAX_REQUEST:
                return await JSONResponse({'detail': 'Request exceeds the 15 MB upload limit.'}, status_code=413)(scope, receive, send)
        except ValueError:
            return await JSONResponse({'detail': 'Invalid content length.'}, status_code=400)(scope, receive, send)
        total = 0
        started = False

        async def bounded_receive():
            nonlocal total
            event = await receive()
            if event['type'] == 'http.request':
                total += len(event.get('body', b''))
                if total > MAX_REQUEST:
                    raise BodyTooLarge()
            return event

        async def secured_send(event):
            nonlocal started
            if event['type'] == 'http.response.start':
                started = True
                extra = [(b'x-content-type-options', b'nosniff'), (b'x-frame-options', b'DENY'), (b'referrer-policy', b'no-referrer')]
                extra.append((b'content-security-policy', b"default-src 'self'; connect-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'"))
                if scope['path'].startswith('/api/'):
                    extra.append((b'cache-control', b'no-store'))
                event = {**event, 'headers': list(event.get('headers', [])) + extra}
            await send(event)
        try:
            return await self.app(scope, bounded_receive, secured_send)
        except BodyTooLarge:
            if not started:
                return await JSONResponse({'detail': 'Request exceeds the 15 MB upload limit.'}, status_code=413)(scope, receive, send)


def scalar(value):
    if value is None or pd.isna(value):
        return None
    if isinstance(value, np.generic):
        value = value.item()
    if isinstance(value, float) and not math.isfinite(value):
        return None
    return value


def segmentation(x):
    if 'tenure_months' not in x or not pd.api.types.is_numeric_dtype(x['tenure_months']):
        return pd.Series('Unsegmented', index=x.index)
    return x['tenure_months'].map(lambda value: 'Unsegmented' if pd.isna(value) else 'New' if value <= 12 else 'Established' if value <= 36 else 'Long-tenure')


@dataclass
class Session:
    sid: str = field(default_factory=lambda: secrets.token_urlsafe(32))
    csrf: str = field(default_factory=lambda: secrets.token_urlsafe(32))
    touched: float = field(default_factory=time.monotonic)
    dataset_id: str = ''
    source: str = ''
    name: str = ''
    target: str = 'churn'
    frame: pd.DataFrame | None = None
    x: pd.DataFrame | None = None
    y: pd.Series | None = None
    audit: dict = field(default_factory=dict)
    bundle: dict | None = None
    scored: pd.DataFrame | None = None
    batch: pd.DataFrame | None = None
    job: dict = field(default_factory=lambda: {'status': 'idle'})


class SessionStore:
    def __init__(self, max_sessions=4, ttl=1800):
        if not 1 <= max_sessions <= 4 or not 1 <= ttl <= 1800:
            raise ValueError('Local workspaces are bounded to1–4sessions and1–1800seconds idle TTL.')
        self.sessions = {}
        self.max_sessions = max_sessions
        self.ttl = ttl
        self.lock = threading.RLock()
        self.training_lock = threading.Lock()
        self.upload_lock = threading.BoundedSemaphore(1)
        self.executor = ThreadPoolExecutor(max_workers=1, thread_name_prefix='churnguard-fit')

    def get(self, request, create=False):
        with self.lock:
            now = time.monotonic()
            for key, session in list(self.sessions.items()):
                if now - session.touched > self.ttl and session.job.get('status') != 'running':
                    del self.sessions[key]
            session = self.sessions.get(request.cookies.get(COOKIE))
            if session is None and create:
                if len(self.sessions) >= self.max_sessions:
                    raise HTTPException(429, 'Four local workspaces are already active. Close idle workspaces or wait for expiry.')
                session = Session()
                load_dataset(session, demo_data(), 'churn', 'synthetic_demo', 'Synthetic demonstration · seed 42')
                self.sessions[session.sid] = session
            if session is None:
                raise HTTPException(401, 'Workspace expired or unavailable. Reload to create a new local session.')
            session.touched = now
            if request.method not in ('GET', 'HEAD', 'OPTIONS') and not secrets.compare_digest(request.headers.get('x-csrf-token', ''), session.csrf):
                raise HTTPException(403, 'Missing or invalid workspace CSRF token.')
            return session

    def close(self):
        self.executor.shutdown(wait=True, cancel_futures=True)
        self.sessions.clear()


def load_dataset(session, frame, target, source, name):
    if frame.memory_usage(deep=True).sum() > MAX_SESSION_BYTES:
        raise DataError('Dataset exceeds the 32 MB in-memory workspace bound. Narrow the CSV first.')
    if any(not isinstance(c, str) or not 1 <= len(c) <= 80 for c in frame.columns):
        raise DataError('Column names must contain 1–80 characters.')
    x, y, audit = prepare(frame, target)
    session.frame = frame.loc[x.index].copy()
    session.x, session.y, session.audit = x, y, audit
    session.dataset_id = secrets.token_hex(12)
    session.target, session.source, session.name = target, source, name
    session.bundle = session.scored = session.batch = None
    if session.job.get('status') != 'running':
        session.job = {'status': 'idle'}


def feature_schema(session):
    output = []
    for name in session.x:
        values = session.x[name]
        if pd.api.types.is_numeric_dtype(values):
            available = values.dropna()
            output.append({'name': name, 'type': 'number', 'default': scalar(available.median()) if len(available) else None,
                           'min': scalar(available.min()) if len(available) else None, 'max': scalar(available.max()) if len(available) else None})
        else:
            options = sorted(str(value) for value in values.dropna().unique())
            output.append({'name': name, 'type': 'category', 'default': options[0] if options else None, 'options': options})
    return output


def item(session, position):
    index = session.x.index[position]
    scored = session.scored.loc[index] if session.scored is not None else None
    return {'record_id': f'CG-{position + 1:05d}', 'fields': {str(k): scalar(v) for k, v in session.frame.loc[index].items() if k != session.target},
            'outcome': int(session.y.loc[index]), 'risk_score': scalar(scored['model_churn_score']) if scored is not None else None,
            'risk_band': str(scored['risk_band']) if scored is not None else None,
            'recommendation': str(scored['recommendation']) if scored is not None else None,
            'segment': str(segmentation(session.x.iloc[[position]]).iloc[0])}


def state_payload(session):
    segments = segmentation(session.x)
    grouped = []
    for name in sorted(segments.unique()):
        indices = segments.index[segments == name]
        grouped.append({'name': str(name), 'customers': len(indices), 'churn_rate': float(session.y.loc[indices].mean())})
    numeric = list(session.x.select_dtypes(include=np.number).columns)
    axes = numeric[:2]
    matrix = []
    if session.scored is not None and len(axes) == 2:
        for position, (index, values) in enumerate(session.x.iloc[:500].iterrows()):
            score = session.scored.loc[index]
            matrix.append({'record_id': f'CG-{position + 1:05d}', 'x': scalar(values[axes[0]]), 'y': scalar(values[axes[1]]),
                           'risk_score': scalar(score['model_churn_score']), 'risk_band': str(score['risk_band']), 'segment': str(segments.loc[index])})
    risks = [] if session.scored is None else [{'name': name, 'value': int((session.scored.risk_band == name).sum())} for name in ('Low', 'Medium', 'High')]
    model = None
    if session.bundle is not None:
        model = {**public_evaluation(session.bundle, session.source), 'feature_importance': session.bundle['feature_importance']}
    return {'csrf_token': session.csrf,
            'dataset': {'id': session.dataset_id, 'source': session.source, 'name': session.name, 'rows': len(session.x), 'features': len(session.x.columns),
                        'missing_values': int(session.x.isna().sum().sum()), 'duplicates_removed': session.audit['duplicates_removed'],
                        'excluded_columns': session.audit['excluded_columns'], 'columns': list(session.frame.columns), 'target': session.target},
            'summary': {'customer_count': len(session.x), 'churn_rate': float(session.y.mean()), 'scored_count': len(session.scored) if session.scored is not None else 0,
                        'high_risk_count': int((session.scored.risk_band == 'High').sum()) if session.scored is not None else None},
            'model': model, 'feature_schema': feature_schema(session),
            'analytics': {'outcomes': [{'name': 'Retained', 'value': int((session.y == 0).sum())}, {'name': 'Churned', 'value': int((session.y == 1).sum())}],
                          'segments': grouped, 'segment_method': 'Descriptive tenure rule: ≤12 months New; ≤36 Established; >36 Long-tenure. Unavailable tenure is Unsegmented.',
                          'numeric_features': numeric, 'risk_distribution': risks, 'risk_matrix': matrix,
                          'risk_axes': {'x': axes[0] if axes else None, 'y': axes[1] if len(axes) > 1 else None},
                          'risk_matrix_limit': 500, 'risk_matrix_total': len(session.x)},
            'filters': {'risk_bands': ['Low', 'Medium', 'High'], 'segments': sorted(str(s) for s in segments.unique())},
            'limits': {'upload_rows': 20000, 'upload_bytes': MAX_BYTES, 'training_rows': MAX_TRAIN_ROWS, 'dense_training_cells': MAX_DENSE_CELLS},
            'limitations': LIMITATIONS}


class DatasetRequest(BaseModel):
    model_config = ConfigDict(extra='forbid')
    mode: str = 'demo'
    target: str = Field(default='churn', min_length=1, max_length=80)


class PredictionRequest(BaseModel):
    model_config = ConfigDict(extra='forbid', allow_inf_nan=False)
    values: dict[str, str | float | int | None]


async def memory_upload(request, *, allow_target=False):
    """Authenticate before calling this. Never roll private uploads onto OS temp."""
    if request.headers.get('content-type', '').split(';', 1)[0].strip().lower() != 'multipart/form-data':
        raise HTTPException(415, 'Use a multipart CSV upload.')
    parser = MultiPartParser(request.headers, request.stream(), max_files=1, max_fields=1, max_part_size=8192)
    # Per-instance, not a process-wide parser change. The streaming boundary caps
    # the entire request below this threshold, so SpooledTemporaryFile stays RAM.
    parser.spool_max_size = MAX_REQUEST + 1
    try:
        form = await parser.parse()
    except MultiPartException as error:
        raise HTTPException(422, 'Invalid multipart upload; use one CSV file and optional target field.') from error
    try:
        allowed = {'file', 'target'} if allow_target else {'file'}
        if any(name not in allowed for name, _ in form.multi_items()) or len(form.getlist('file')) != 1:
            raise HTTPException(422, 'Use exactly one file field; unexpected multipart fields are not accepted.')
        file = form.get('file')
        if not isinstance(file, UploadFile):
            raise HTTPException(422, 'A CSV file is required.')
        target = form.get('target', 'churn')
        if not isinstance(target, str) or not 1 <= len(target) <= 80:
            raise HTTPException(422, 'Target field must contain1–80characters.')
        return await file.read(MAX_BYTES + 1), target
    finally:
        await form.close()


def create_app(*, max_sessions=4, ttl=1800, frontend_dir: Path | None = None):
    store = SessionStore(max_sessions=max_sessions, ttl=ttl)

    @asynccontextmanager
    async def lifespan(app):
        yield
        store.close()

    app = FastAPI(title='ChurnGuard AI · Local API', docs_url=None, redoc_url=None, openapi_url=None, lifespan=lifespan)
    app.state.store = store
    app.add_middleware(LocalBoundary)

    @app.exception_handler(DataError)
    async def data_error(request, error):
        return JSONResponse({'detail': str(error)}, status_code=422)

    @app.exception_handler(BodyTooLarge)
    async def body_error(request, error):
        return JSONResponse({'detail': 'Request exceeds the 15 MB upload limit.'}, status_code=413)

    @app.get('/api/health')
    def health():
        return {'status': 'ready', 'mode': 'loopback_only', 'storage': 'bounded memory only'}

    @app.get('/api/state')
    def state(request: Request, response: Response):
        with store.lock:
            session = store.get(request, create=True)
            response.set_cookie(COOKIE, session.sid, httponly=True, samesite='strict', path='/api', max_age=int(ttl), secure=False)
            return state_payload(session)

    @app.post('/api/dataset')
    def dataset(body: DatasetRequest, request: Request):
        with store.lock:
            session = store.get(request)
            if body.mode != 'demo':
                raise HTTPException(422, 'Use mode=demo or the CSV upload endpoint.')
            load_dataset(session, demo_data(), body.target, 'synthetic_demo', 'Synthetic demonstration · seed 42')
            return state_payload(session)

    @app.post('/api/upload')
    async def upload(request: Request):
        with store.lock:
            session = store.get(request)
            expected_dataset = session.dataset_id
        if not store.upload_lock.acquire(blocking=False):
            raise HTTPException(409, 'A CSV operation is already running. Wait before submitting another file.')
        try:
            payload, target = await memory_upload(request, allow_target=True)
            frame = await run_in_threadpool(read_csv, payload)
            def commit():
                with store.lock:
                    if store.sessions.get(session.sid) is not session or session.dataset_id != expected_dataset:
                        raise HTTPException(409, 'Workspace changed during upload. The older file was discarded; submit it again only if intended.')
                    load_dataset(session, frame, target, 'uploaded_private', 'Private uploaded CSV · local session')
                    return state_payload(session)
            return await run_in_threadpool(commit)
        finally:
            store.upload_lock.release()

    @app.get('/api/customers')
    def customers(request: Request, search: str = '', risk: str = '', segment: str = '', page: int = 1, page_size: int = 10):
        if len(search) > 120 or page < 1 or not 1 <= page_size <= 100:
            raise HTTPException(422, 'Use page≥1, page_size1–100 and a search up to120characters.')
        if risk not in ('', 'Low', 'Medium', 'High'):
            raise HTTPException(422, 'Unknown risk band.')
        with store.lock:
            session = store.get(request)
            segments = segmentation(session.x)
            if segment and segment not in set(segments):
                raise HTTPException(422, 'Unsupported segment for this dataset.')
            mask = pd.Series(True, index=session.x.index)
            if segment:
                mask &= segments == segment
            if risk:
                mask &= session.scored.risk_band == risk if session.scored is not None else False
            if search.strip():
                needle = search.strip().casefold()
                found = pd.Series(False, index=session.frame.index)
                for column in session.frame:
                    found |= session.frame[column].astype('string').str.casefold().str.contains(needle, regex=False, na=False)
                ids = pd.Series([f'cg-{i + 1:05d}' for i in range(len(session.x))], index=session.x.index)
                mask &= found | ids.str.contains(needle, regex=False)
            positions = np.flatnonzero(mask.to_numpy())
            total = len(positions)
            selected = positions[(page - 1) * page_size:page * page_size]
            return {'items': [item(session, int(i)) for i in selected], 'total': total, 'page': page, 'pages': math.ceil(total / page_size), 'page_size': page_size}

    def require_model(session):
        if session.bundle is None:
            raise HTTPException(409, 'Train the current dataset successfully before inference or model exports.')

    @app.post('/api/train')
    def start_training(request: Request):
        with store.lock:
            session = store.get(request)
            if len(session.x) > MAX_TRAIN_ROWS:
                raise HTTPException(422, 'This laptop API trains at most6,000unique rows. Narrow the CSV; data is never silently sampled.')
            encoded = sum(1 if pd.api.types.is_numeric_dtype(session.x[c]) else max(1, session.x[c].nunique(dropna=True) + int(session.x[c].isna().any())) for c in session.x)
            if len(session.x) * encoded > MAX_DENSE_CELLS:
                raise HTTPException(422, 'Encoded training matrix exceeds2million cells. Reduce rows or categorical fields; no silent sampling.')
            if not store.training_lock.acquire(blocking=False):
                raise HTTPException(409, 'One model analysis is already running. Wait for its completion; collection/navigation remain available.')
            frame = session.frame.copy(deep=True)
            feature_snapshot = session.x.copy(deep=True)
            dataset_id, target = session.dataset_id, session.target
            session.job = {'status': 'running', 'dataset_id': dataset_id, 'started_at': NOW()}

            def fit():
                try:
                    bundle = train(frame, target)
                    with store.lock:
                        if session.dataset_id != dataset_id:
                            session.job = {**session.job, 'status': 'discarded', 'finished_at': NOW(), 'detail': 'Dataset changed while analysis ran. No stale model or scores were committed.'}
                            return
                    actual = predict(bundle, feature_snapshot)
                    scores = frame.copy()
                    for name in ('model_churn_score', 'risk_band', 'recommendation'):
                        scores[name] = actual[name]
                    with store.lock:
                        if session.dataset_id != dataset_id:
                            session.job = {**session.job, 'status': 'discarded', 'finished_at': NOW(), 'detail': 'Dataset changed while analysis ran. No stale model or scores were committed.'}
                        else:
                            session.bundle, session.scored = bundle, scores
                            session.job = {**session.job, 'status': 'completed', 'finished_at': NOW()}
                except Exception as error:
                    with store.lock:
                        session.job = {**session.job, 'status': 'failed', 'finished_at': NOW(), 'detail': str(error) if isinstance(error, (DataError, ValueError)) else 'Model computation failed; current data was preserved.', 'error_type': type(error).__name__}
                finally:
                    store.training_lock.release()
            try:
                store.executor.submit(fit)
            except RuntimeError:
                store.training_lock.release()
                raise HTTPException(503, 'Analysis worker unavailable during shutdown.')
            return dict(session.job)

    @app.get('/api/job')
    def job(request: Request):
        with store.lock:
            return dict(store.get(request).job)

    @app.post('/api/score')
    def score(request: Request):
        with store.lock:
            session = store.get(request)
            require_model(session)
            actual = predict(session.bundle, session.x)
            session.scored = session.frame.copy()
            for name in ('model_churn_score', 'risk_band', 'recommendation'):
                session.scored[name] = actual[name]
            return {'status': 'completed', 'scored_count': len(session.scored), 'dataset_id': session.dataset_id}

    @app.post('/api/predict')
    def individual(body: PredictionRequest, request: Request):
        with store.lock:
            session = store.get(request)
            require_model(session)
            if set(body.values) != set(session.bundle['features']):
                raise HTTPException(422, 'Supply exactly the current model feature names.')
            if any(isinstance(value, str) and len(value) > 256 for value in body.values.values()):
                raise HTTPException(422, 'Individual values must not exceed256characters.')
            result = predict(session.bundle, pd.DataFrame([body.values])).iloc[0]
            return {'record_id': 'individual', 'fields': body.values, 'outcome': None, 'risk_score': float(result.model_churn_score),
                    'risk_band': str(result.risk_band), 'recommendation': str(result.recommendation), 'segment': str(segmentation(pd.DataFrame([body.values])).iloc[0])}

    @app.post('/api/batch')
    async def batch(request: Request):
        with store.lock:
            session = store.get(request)
            require_model(session)
            bundle, dataset_id, training_source = session.bundle, session.dataset_id, session.source
        if not store.upload_lock.acquire(blocking=False):
            raise HTTPException(409, 'A CSV operation is already running. Wait before submitting another file.')
        try:
            payload, _ = await memory_upload(request)
            frame = await run_in_threadpool(read_csv, payload)
            if frame.memory_usage(deep=True).sum() > MAX_SESSION_BYTES:
                raise HTTPException(422, 'Batch exceeds32MB in-memory bound. Narrow the CSV.')
            encoded_width = len(bundle['pipeline'].named_steps['preprocess'].get_feature_names_out())
            if len(frame) * encoded_width > MAX_DENSE_CELLS:
                raise HTTPException(422, 'Batch matrix exceeds2million encoded cells. Narrow this batch; no rows were silently omitted.')
            result = await run_in_threadpool(predict, bundle, frame)
            with store.lock:
                if store.sessions.get(session.sid) is not session or session.dataset_id != dataset_id or session.bundle is not bundle:
                    raise HTTPException(409, 'Dataset/model changed. Batch was discarded; run against the current model.')
                session.batch = result
            records = json.loads(result.head(100).to_json(orient='records'))
            return {'items': records, 'total': len(result), 'preview_limit': 100, 'source': 'uploaded_private', 'input_source': 'uploaded_private', 'training_source': training_source, 'download_url': '/api/export/batch.csv'}
        finally:
            store.upload_lock.release()

    @app.get('/api/export/{kind}')
    def export(kind: str, request: Request):
        with store.lock:
            session = store.get(request)
            if kind == 'sample.csv':
                payload, media = safe_csv(demo_data()), 'text/csv'
            elif kind in ('predictions.csv', 'batch.csv'):
                require_model(session)
                frame = session.scored if kind == 'predictions.csv' else session.batch
                if frame is None:
                    raise HTTPException(409, 'No actual scored records available for this export.')
                input_source = 'uploaded_private' if kind == 'batch.csv' else session.source
                labelled = frame.assign(dataset_source=input_source, input_source=input_source, training_source=session.source, dataset_id=session.dataset_id, model=session.bundle['selected_model'], trained_at_utc=session.bundle['metadata']['trained_at_utc'])
                payload, media = safe_csv(labelled), 'text/csv'
            elif kind in ('evaluation.json', 'comparison.csv', 'report.html'):
                require_model(session)
                if kind == 'evaluation.json':
                    payload, media = json.dumps(public_evaluation(session.bundle, session.source), allow_nan=False).encode(), 'application/json'
                elif kind == 'comparison.csv':
                    payload, media = comparison_csv(session.bundle), 'text/csv'
                else:
                    payload, media = html_report(session.bundle, session.source), 'text/html'
            else:
                raise HTTPException(404, 'Unknown export format.')
            return Response(payload, media_type=media, headers={'Content-Disposition': f'attachment; filename="churnguard_{kind}"'})

    @app.delete('/api/session')
    def end_session(request: Request, response: Response):
        with store.lock:
            session = store.get(request)
            if session.job.get('status') == 'running':
                session.dataset_id = secrets.token_hex(12)
            del store.sessions[session.sid]
            response.delete_cookie(COOKIE, path='/api')
            return {'status': 'cleared', 'detail': 'This local session was cleared. An already executing native fit finishes privately and its results are discarded.'}

    build = frontend_dir or Path(__file__).resolve().parents[1] / 'frontend' / 'dist'
    if (build / 'assets').is_dir():
        app.mount('/assets', StaticFiles(directory=build / 'assets'), name='assets')

    @app.get('/{path:path}')
    def frontend(path: str):
        if path.startswith('api/'):
            raise HTTPException(404, 'Unknown API endpoint.')
        if '..' in Path(path).parts or '\\' in path:
            raise HTTPException(404, 'Invalid path.')
        if (build / 'index.html').is_file():
            candidate = (build / path).resolve()
            if build.resolve() in candidate.parents and candidate.is_file():
                return FileResponse(candidate)
            return FileResponse(build / 'index.html', headers={'Cache-Control': 'no-cache'})
        return JSONResponse({'detail': 'Frontend build unavailable. Run npm install && npm run build in frontend.'}, status_code=503)

    return app


app = create_app()

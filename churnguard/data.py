"""Bounded CSV validation and explicitly synthetic demonstration data."""
from io import BytesIO
import re
import numpy as np
import pandas as pd

MAX_BYTES=15*1024*1024
MAX_ROWS=20000
ID_COLUMN=re.compile(r'(^id$|customer.?id|account.?id|email|phone|address|(^|_)name$)',re.I)
LEAKAGE_COLUMNS={'churn_reason','cancellation_date','cancelled_at','customer_status','retention_outcome','exit_date'}

class DataError(ValueError):pass

def demo_data(rows=1800,seed=42):
    if not 100<=rows<=MAX_ROWS:raise DataError('Demo size must be 100–20,000 rows.')
    rng=np.random.default_rng(seed)
    tenure=rng.integers(1,73,rows);charge=np.round(rng.uniform(20,120,rows),2)
    contract=rng.choice(['Monthly','One year','Two years'],rows,p=[.55,.28,.17])
    tickets=rng.poisson(1.2,rows);autopay=rng.choice(['Yes','No'],rows)
    security=rng.choice(['Yes','No'],rows,p=[.55,.45])
    score=-1.6+1.35*(contract=='Monthly')+.032*(charge-65)+.38*tickets-.035*tenure+.5*(autopay=='No')+.4*(security=='No')
    churn=rng.binomial(1,1/(1+np.exp(-score)))
    return pd.DataFrame({'tenure_months':tenure,'monthly_charge':charge,
        'support_tickets':tickets,'contract':contract,'autopay':autopay,
        'online_security':security,'churn':churn})

def read_csv(payload):
    if not payload or len(payload)>MAX_BYTES:raise DataError('Upload a nonempty CSV of at most 15 MB.')
    try:
        frame=pd.read_csv(BytesIO(payload),nrows=MAX_ROWS+1)
    except (ValueError,UnicodeError,pd.errors.ParserError) as exc:
        raise DataError('CSV could not be read. Use a UTF-8 CSV with a header.') from exc
    if len(frame)>MAX_ROWS:raise DataError('Maximum 20,000 rows; narrow the file instead of silently truncating.')
    if len(frame.columns)>40:raise DataError('Maximum 40 columns. Remove identifiers and irrelevant fields first.')
    return frame

def prepare(frame,target='churn'):
    if target not in frame:raise DataError('Choose the binary churn outcome column.')
    if len(frame)<80 or len(frame)>MAX_ROWS:raise DataError('Training requires 80–20,000 rows.')
    if frame.columns.duplicated().any():raise DataError('Column names must be unique.')
    clean=frame.drop_duplicates().copy()
    raw=clean[target]
    if raw.isna().any():raise DataError('Outcome values are missing; labels are never imputed.')
    mapping={'yes':1,'no':0,'true':1,'false':0,'1':1,'0':0,'1.0':1,'0.0':0,'churn':1,'retained':0}
    y=raw.astype(str).str.strip().str.lower().map(mapping)
    if y.isna().any() or y.nunique()!=2:raise DataError('Outcome must contain both classes: 0/1, No/Yes or Retained/Churn.')
    if y.value_counts().min()<10:raise DataError('Each outcome class needs at least 10 records for stratified validation.')
    x=clean.drop(columns=[target])
    dropped=[name for name in x if ID_COLUMN.search(str(name)) or str(name).lower() in LEAKAGE_COLUMNS]
    x=x.drop(columns=dropped)
    if not 1<=len(x.columns)<=39:raise DataError('Keep 1–39 eligible pre-outcome features.')
    if len(clean)<80:raise DataError('Fewer than 80 unique rows remain after removing exact duplicates.')
    for name in x:
        if not pd.api.types.is_numeric_dtype(x[name]):
            trimmed=x[name].replace(r'^\s*$',np.nan,regex=True)
            numeric=pd.to_numeric(trimmed,errors='coerce')
            if trimmed.notna().any() and numeric.notna().sum()==trimmed.notna().sum():x[name]=numeric
        if pd.api.types.is_numeric_dtype(x[name]):
            if np.isinf(pd.to_numeric(x[name],errors='coerce')).any():raise DataError(f'{name}: infinite values are not valid.')
            if x[name].dropna().abs().max()>1e12:raise DataError(f'{name}: numeric magnitude exceeds the supported bound.')
        else:
            if x[name].nunique(dropna=True)>100:raise DataError(f'{name}: more than 100 categories; remove identifiers.')
            x[name]=x[name].map(lambda value:np.nan if pd.isna(value) else str(value))
    return x,y.astype(int),{'input_rows':len(frame),'unique_rows':len(clean),'duplicates_removed':len(frame)-len(clean),'excluded_columns':dropped,'target':str(target)}

def safe_csv(frame):
    export=frame.copy()
    for column in export.select_dtypes(include=['object','string']):
        export[column]=export[column].map(lambda v:"'"+v if isinstance(v,str) and v.startswith(('=','+','-','@','\t','\r')) else v)
    return export.to_csv(index=False).encode('utf-8')


import json
import numpy as np
import pandas as pd
import pytest
from churnguard.data import demo_data,prepare,read_csv,safe_csv,DataError
from churnguard.modeling import train,predict
from churnguard.reporting import json_report,comparison_csv,html_report

@pytest.fixture(scope='module')
def trained():
    frame=demo_data(600)
    return frame,train(frame)

def test_demo_reproducible_and_explicit_generator():
    assert demo_data(100).equals(demo_data(100))
    assert set(demo_data(100).churn)=={0,1}

def test_training_split_and_preprocessing_have_no_test_leakage(trained):
    frame,bundle=trained;meta=bundle['metadata']
    assert set(meta['train_indices']).isdisjoint(meta['test_indices'])
    assert len(meta['train_indices'])+len(meta['test_indices'])==len(frame)
    numeric=frame.loc[meta['train_indices'],bundle['numeric_features']]
    imputer=bundle['pipeline'].named_steps['preprocess'].named_transformers_['numeric'].named_steps['impute']
    np.testing.assert_allclose(imputer.statistics_,numeric.median().values)
    expected=max(bundle['comparison'],key=lambda row:row['train_cv_f1'])['model']
    assert bundle['selected_model']==expected
    assert len(bundle['comparison'])==4 and meta['cv_folds']==3
    for row in bundle['comparison']:
        for key in ('test_accuracy','test_precision','test_recall','test_f1','test_roc_auc'):assert 0<=row[key]<=1
        assert sum(map(sum,bundle['confusion_matrices'][row['model']]))==meta['test_rows']

def test_missing_features_imputed_and_unseen_category_supported(trained):
    frame,bundle=trained;x=frame[bundle['features']].head(3).copy();x.loc[x.index[0],'monthly_charge']=np.nan;x['contract']='Never seen in training'
    result=predict(bundle,x)
    assert len(result)==3 and result.model_churn_score.between(0,1).all()
    assert set(result.risk_band).issubset({'Low','Medium','High'})
    assert result.recommendation.str.len().min()>10

@pytest.mark.parametrize('mutation', ['labels_missing','one_class','infinity','tiny'])
def test_invalid_training_input_rejected(mutation):
    frame=demo_data(100)
    if mutation=='labels_missing':frame.loc[0,'churn']=np.nan
    elif mutation=='one_class':frame['churn']=0
    elif mutation=='infinity':frame.loc[0,'monthly_charge']=np.inf
    else:frame=frame.head(10)
    with pytest.raises(DataError):prepare(frame)

def test_identifier_and_known_post_outcome_fields_not_model_inputs():
    frame=demo_data(100);frame['customer_id']=range(100);frame['email']='private@example.invalid';frame['churn_reason']='future outcome'
    x,y,audit=prepare(frame)
    assert not set(x)&{'customer_id','email','churn_reason'}
    assert len(audit['excluded_columns'])==3

def test_numeric_text_and_blanks_are_converted_without_fitting():
    frame=demo_data(100);frame['monthly_charge']=frame.monthly_charge.astype(str);frame.loc[0,'monthly_charge']='  '
    x,_,_=prepare(frame);assert pd.api.types.is_numeric_dtype(x.monthly_charge) and pd.isna(x.loc[0,'monthly_charge'])

def test_prediction_and_csv_limits(trained):
    frame,bundle=trained
    with pytest.raises(DataError):predict(bundle,frame.drop(columns=['contract']))
    with pytest.raises(DataError):predict(bundle,frame.head(0))
    bad=frame.head(1).copy();bad['monthly_charge']='not numeric'
    with pytest.raises(DataError):predict(bundle,bad)
    with pytest.raises(DataError):read_csv(b'')
    with pytest.raises(DataError):read_csv(b'x'*16*1024*1024)

def test_exports_contain_actual_evaluation_and_no_training_rows(trained):
    _,bundle=trained;report=json.loads(json_report(bundle,'Synthetic test data'))
    assert report['selected_model']==bundle['selected_model']
    assert report['comparison']==bundle['comparison']
    assert 'train_indices' not in report['metadata'] and 'test_indices' not in report['metadata']
    csv=comparison_csv(bundle).decode();assert 'test_f1' in csv and bundle['selected_model'] in csv
    html=html_report(bundle,'<script>untrusted provenance</script>').decode()
    assert '<script>untrusted' not in html and '&lt;script&gt;' in html

def test_csv_export_neutralizes_spreadsheet_formula_payload():
    text=safe_csv(pd.DataFrame({'note':['=1+1','@SUM(A1)','normal']})).decode()
    assert "'=1+1" in text and "'@SUM(A1)" in text

def test_preparation_does_not_mutate_input():
    frame=demo_data(100);original=frame.copy(deep=True);prepare(frame);assert frame.equals(original)

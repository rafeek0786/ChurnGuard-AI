"""ChurnGuard AI · local, functional, leakage-safe portfolio dashboard."""
import hashlib,json,time
import numpy as np
import pandas as pd
import plotly.express as px
import streamlit as st
from churnguard.data import demo_data,read_csv,prepare,safe_csv,DataError
from churnguard.modeling import train,predict
from churnguard.reporting import json_report,comparison_csv,html_report

st.set_page_config(page_title='ChurnGuard AI',page_icon='◈',layout='wide',initial_sidebar_state='expanded')
st.markdown('''<style>
.stApp{background:#f4f7f5;color:#17362e}header[data-testid="stHeader"]{background:transparent}
[data-testid="stSidebar"]{background:#103d32}[data-testid="stSidebar"] *{color:#e8f2ed}
[data-testid="stSidebar"] input,[data-testid="stSidebar"] button{color:#17362e}
[data-testid="stSidebar"] button *{color:#17362e}
[data-testid="stCaptionContainer"]{color:#466255}
[data-testid="stSidebar"] [data-testid="stCaptionContainer"] *{color:#c2d8cc}
.brand{font-size:30px;font-weight:800;letter-spacing:-1px}.brand span{color:#b3e7b0}
.hero{background:linear-gradient(120deg,#103d32,#17664e);border-radius:20px;padding:30px 34px;color:white;margin:8px 0 22px}
.hero h1{font-size:38px;line-height:1.2;color:white;margin:10px 0}.hero p{color:#d6e9df;max-width:750px}
.eyebrow{font-size:12px;font-weight:700;letter-spacing:2px;color:#bee4c5}
.badge{display:inline-block;background:#e4f3e9;color:#17664e;padding:5px 12px;border-radius:20px;font-size:12px;font-weight:700}
[data-testid="stMetric"]{background:white;border:1px solid #dce8df;padding:18px;border-radius:14px}
[data-testid="stMetricLabel"]{color:#586e65}[data-testid="stMetricValue"]{font-size:30px;color:#123d2e}
.note{background:#edf2eb;border-left:3px solid #4b8c5b;padding:14px 18px;border-radius:8px;color:#334e3d;font-size:14px}
.stButton button[kind="primary"]{background:#087f69;border:none;border-radius:9px;padding:9px 20px}
div[data-testid="stVerticalBlockBorderWrapper"]{border-radius:14px}h2,h3{letter-spacing:-.5px}
</style>''',unsafe_allow_html=True)

with st.sidebar:
    st.markdown('<div class="brand">◈ ChurnGuard <span>AI</span></div>',unsafe_allow_html=True)
    st.caption('CUSTOMER RETENTION INTELLIGENCE')
    st.divider()
    source=st.radio('Workspace data',['Synthetic demo','Private CSV upload'])
    uploaded=None
    if source=='Private CSV upload':uploaded=st.file_uploader('Customer dataset (CSV)',type=['csv'])
    st.divider();st.markdown('**A decision aid. A measurable workflow.**')
    st.caption('Local processing · No paid APIs · CPU only')
    st.caption('Rebuilt portfolio edition · 2026')

if source=='Private CSV upload' and uploaded is None:
    st.info('Upload a CSV to begin. Customer data is processed locally; it is never sent to a model API.')
    st.stop()
try:frame=demo_data() if source=='Synthetic demo' else read_csv(uploaded.getvalue())
except DataError as e:st.error(str(e));st.stop()
provenance='Explicitly synthetic demonstration data; not actual customer records' if source=='Synthetic demo' else 'Private uploaded dataset — local processing only'
with st.sidebar:
    target=st.selectbox('Binary churn outcome',list(frame.columns),index=list(frame.columns).index('churn') if 'churn' in frame else 0)
    st.download_button('Download synthetic sample CSV',safe_csv(demo_data()),file_name='churnguard_synthetic_demo.csv',mime='text/csv',on_click='ignore')
try:x,y,audit=prepare(frame,target)
except DataError as e:st.error(str(e));st.stop()
key=hashlib.sha256(pd.util.hash_pandas_object(frame,index=True).values.tobytes()+target.encode()).hexdigest()
if st.session_state.get('dataset_key')!=key:
    st.session_state.dataset_key=key;st.session_state.bundle=None;st.session_state.batch=None
bundle=st.session_state.get('bundle')

st.markdown('<div class="hero"><div class="eyebrow">CHURNGUARD INTELLIGENCE WORKSPACE</div><h1>Understand churn.<br>Build better retention.</h1><p>Turn customer signals into evidence, compare real model results, and make informed retention decisions.</p></div>',unsafe_allow_html=True)
st.caption(provenance+' · '+('Model ready' if bundle else 'No model trained for this dataset yet'))
a,b,c,d=st.columns(4)
a.metric('Customer records',f'{len(frame):,}');b.metric('Recorded churn rate',f'{y.mean():.1%}')
c.metric('Eligible input signals',str(len(x.columns)));d.metric('Evaluation split','80 / 20')
tabs=st.tabs(['Overview','Train & compare','Customer risk','Reports & methods'])

def chart_style(fig):
    fig.update_layout(paper_bgcolor='rgba(0,0,0,0)',plot_bgcolor='rgba(0,0,0,0)',font_color='#234c3d',margin=dict(t=30,b=20,l=10,r=10))
    return fig

with tabs[0]:
    left,right=st.columns([1.25,1])
    with left:
        st.subheader('The customer landscape')
        counts=pd.DataFrame({'Outcome':['Retained','Churned'],'Customers':[(y==0).sum(),(y==1).sum()]})
        st.plotly_chart(chart_style(px.bar(counts,x='Outcome',y='Customers',color='Outcome',color_discrete_sequence=['#1a876b','#d68a46'])),width='stretch')
    with right:
        st.subheader('Data quality, before prediction')
        st.dataframe(pd.DataFrame({'Check':['Missing feature values','Exact duplicate rows removed','Excluded ID / post-outcome columns'],
            'Count':[int(x.isna().sum().sum()),audit['duplicates_removed'],len(audit['excluded_columns'])]}),hide_index=True,width='stretch')
        st.caption('Missing features are imputed inside each training fold. Missing labels are rejected.')
        if audit['excluded_columns']:st.warning('Excluded from training: '+', '.join(audit['excluded_columns']))
        if 'contract' in x:
            rates=pd.DataFrame({'Contract':x['contract'],'Churn rate':y}).groupby('Contract',dropna=False)['Churn rate'].mean().reset_index()
            st.plotly_chart(chart_style(px.bar(rates,x='Contract',y='Churn rate',color_discrete_sequence=['#24896c'])),width='stretch')
    with st.expander('Inspect local dataset and field summary'):
        st.dataframe(frame.head(50),width='stretch',hide_index=True)
        st.dataframe(frame.describe(include='all').astype(str),width='stretch')
        st.caption('Only the first 50 rows are previewed; the complete validated dataset is used for modelling.')

with tabs[1]:
    st.subheader('Four models. One honest evaluation.')
    st.write('Preprocessing is fitted only on training data. Three-fold training cross-validation selects the model; the untouched holdout is evaluated afterward.')
    if st.button('Train & evaluate four models',type='primary'):
        try:
            with st.spinner('Fitting independent pipelines and measuring held-out performance…'):
                began=time.perf_counter();st.session_state.bundle=train(frame,target);st.session_state.training_seconds=time.perf_counter()-began
            st.rerun()
        except (DataError,ValueError) as e:st.error('Training could not complete: '+str(e))
    if bundle:
        st.success('Evaluation completed from actual computations. Selected: '+bundle['selected_model'])
        comparison=pd.DataFrame(bundle['comparison']);chosen=comparison.loc[comparison['selected_by_train_cv']].iloc[0]
        st.markdown('**Active model: '+bundle['selected_model']+'** · chosen using training CV F1')
        c1,c2,c3,c4=st.columns(4)
        for col,label,value in [(c1,'Test accuracy',chosen.test_accuracy),(c2,'Test precision',chosen.test_precision),(c3,'Test recall',chosen.test_recall),(c4,'Test F1',chosen.test_f1)]:col.metric(label,f'{value:.3f}')
        st.dataframe(comparison.round(4),hide_index=True,width='stretch')
        st.caption(f"{bundle['metadata']['train_rows']:,} training rows · {bundle['metadata']['test_rows']:,} untouched test rows · seed {bundle['metadata']['seed']} · measured training time {st.session_state.training_seconds:.2f} s")
        left,right=st.columns(2)
        with left:
            inspect=st.selectbox('Inspect evaluated model',list(bundle['confusion_matrices']))
            st.plotly_chart(chart_style(px.imshow(bundle['confusion_matrices'][inspect],x=['Predicted retained','Predicted churn'],y=['Actual retained','Actual churn'],text_auto=True,color_continuous_scale='Greens',title='Held-out confusion matrix')),width='stretch')
        with right:
            st.markdown('**Selected model · feature contributions**')
            if bundle['feature_importance']:
                imp=pd.DataFrame(bundle['feature_importance'][:10]).sort_values('importance')
                st.plotly_chart(chart_style(px.bar(imp,x='importance',y='feature',orientation='h',color_discrete_sequence=['#24896c'])),width='stretch')
            else:st.info('This SVM has no native feature importance. No importance values are invented.')
            st.caption('Native tree importance or absolute standardized logistic coefficients. Association with model behavior, not causation.')
    else:st.info('Train a model to see measured evaluation, confusion matrices and supported importance.')

with tabs[2]:
    st.subheader('From signals to a considered next step')
    st.caption('Risk bands are product heuristics: Low < 0.35, Medium 0.35–<0.65, High ≥ 0.65. Scores are not independently calibrated business probabilities.')
    if not bundle:st.info('Train on the current dataset before scoring customers.')
    else:
        with st.form('single-customer'):
            values={};columns=st.columns(3)
            for i,name in enumerate(bundle['features']):
                with columns[i%3]:
                    if name in bundle['numeric_features']:
                        default=float(bundle['training_reference'][name].iloc[0]);default=0.0 if not np.isfinite(default) else default
                        values[name]=st.number_input(name.replace('_',' ').title(),value=default,key='score-'+name)
                    else:
                        choices=sorted(str(v) for v in x[name].dropna().unique());values[name]=st.selectbox(name.replace('_',' ').title(),choices or ['Unavailable'],key='score-'+name)
            submitted=st.form_submit_button('Assess customer risk',type='primary')
        if submitted:
            try:
                result=predict(bundle,pd.DataFrame([values])).iloc[0]
                st.metric('Model churn score',f"{result.model_churn_score:.1%}",delta=str(result.risk_band)+' risk',delta_color='off')
                st.info(result.recommendation);st.caption('No customer is contacted and no subscription/payment setting is changed.')
            except DataError as e:st.error(str(e))
        st.divider();st.markdown('**Batch scoring**')
        scoring=st.file_uploader('Customers to score (CSV, required feature columns)',type=['csv'],key='score-upload')
        if st.button('Score batch'):
            try:
                rows=read_csv(scoring.getvalue()) if scoring else x.head(10)
                st.session_state.batch=predict(bundle,rows);st.success('Scored '+str(len(rows))+' rows. '+('Private uploaded data.' if scoring else 'First ten rows of the current dataset.'))
            except DataError as e:st.error(str(e))
        if st.session_state.get('batch') is not None:
            st.dataframe(st.session_state.batch.head(100),width='stretch',hide_index=True)
            st.download_button('Download scored customers CSV',safe_csv(st.session_state.batch),file_name='churnguard_scored_customers.csv',mime='text/csv',on_click='ignore')

with tabs[3]:
    st.subheader('Evidence you can explain')
    st.markdown('''1. Validate the dataset and reject missing/invalid outcome labels.
2. Remove identifiers and recognized post-outcome leakage fields.
3. Stratify the split **before fitting** imputation, encoding or scaling.
4. Compare four pipelines using training-only cross-validation.
5. Evaluate every model on the holdout; select using training CV, never holdout rank.
6. Score with the exact fitted pipeline; keep results advisory.''')
    st.warning('Synthetic demo performance does not validate this system on real customers. Review temporal leakage, protected attributes, consent and business impact before operational use.')
    if bundle:
        st.download_button('Download evaluation JSON',json_report(bundle,provenance),file_name='churnguard_evaluation.json',mime='application/json',on_click='ignore')
        st.download_button('Download comparison CSV',comparison_csv(bundle),file_name='churnguard_comparison.csv',mime='text/csv',on_click='ignore')
        st.download_button('Download HTML report',html_report(bundle,provenance),file_name='churnguard_report.html',mime='text/html',on_click='ignore')
        if st.button('Save model to private local storage'):
            try:
                import joblib
                from churnguard.storage import private_home
                destination=private_home()/('model-'+bundle['metadata']['trained_at_utc'].replace(':','-')+'.joblib')
                joblib.dump(bundle,destination);st.success('Model saved outside OneDrive and GitHub in protected local storage.')
            except (OSError,RuntimeError,ValueError) as e:st.error('Model not saved: '+str(e))
        st.caption('Never load untrusted Joblib/pickle files. Uploaded models are not supported.')
    else:st.caption('Reports become available after actual model evaluation.')
st.divider();st.caption('CHURNGUARD AI · Rebuilt portfolio edition · Local evidence, human decisions')

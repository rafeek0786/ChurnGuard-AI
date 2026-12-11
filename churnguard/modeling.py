"""Train-only preprocessing/CV selection; untouched holdout evaluation afterward."""
from datetime import datetime,timezone
import platform
import numpy as np
import pandas as pd
import sklearn
from sklearn.base import clone
from sklearn.compose import ColumnTransformer
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder,StandardScaler
from sklearn.impute import SimpleImputer
from sklearn.model_selection import train_test_split,StratifiedKFold,cross_val_score
from sklearn.linear_model import LogisticRegression
from sklearn.tree import DecisionTreeClassifier
from sklearn.ensemble import RandomForestClassifier
from sklearn.svm import SVC
from sklearn.metrics import accuracy_score,precision_score,recall_score,f1_score,roc_auc_score,confusion_matrix
from .data import prepare,DataError

def train(frame,target='churn',seed=42):
    x,y,audit=prepare(frame,target)
    numeric=list(x.select_dtypes(include=np.number).columns);categorical=[c for c in x if c not in numeric]
    preprocessing=ColumnTransformer([
        ('numeric',Pipeline([('impute',SimpleImputer(strategy='median',keep_empty_features=True)),('scale',StandardScaler())]),numeric),
        ('categorical',Pipeline([('impute',SimpleImputer(strategy='constant',fill_value='Unavailable',keep_empty_features=True)),
                                 ('encode',OneHotEncoder(handle_unknown='ignore',sparse_output=False))]),categorical)])
    # No fit/fit_transform is called before this split.
    x_train,x_test,y_train,y_test=train_test_split(x,y,test_size=.2,stratify=y,random_state=seed)
    models={
        'Logistic Regression':LogisticRegression(max_iter=1500,class_weight='balanced',random_state=seed),
        'Decision Tree':DecisionTreeClassifier(max_depth=6,min_samples_leaf=8,class_weight='balanced',random_state=seed),
        'Random Forest':RandomForestClassifier(n_estimators=100,max_depth=12,min_samples_leaf=4,class_weight='balanced',random_state=seed,n_jobs=1),
        'SVM':SVC(C=1,kernel='rbf',probability=True,class_weight='balanced',random_state=seed)}
    cv=StratifiedKFold(n_splits=3,shuffle=True,random_state=seed)
    candidates={};cv_scores={}
    for name,estimator in models.items():
        pipeline=Pipeline([('preprocess',clone(preprocessing)),('model',estimator)])
        scores=cross_val_score(pipeline,x_train,y_train,cv=cv,scoring='f1',n_jobs=1,error_score='raise')
        cv_scores[name]=(float(scores.mean()),float(scores.std()));candidates[name]=pipeline
    selected=max(cv_scores,key=lambda name:cv_scores[name][0])  # Never select using test outcomes.
    rows=[];matrices={}
    for name,pipeline in candidates.items():
        pipeline.fit(x_train,y_train);pred=pipeline.predict(x_test);prob=pipeline.predict_proba(x_test)[:,1]
        rows.append({'model':name,'train_cv_f1':cv_scores[name][0],'train_cv_f1_std':cv_scores[name][1],
            'test_accuracy':float(accuracy_score(y_test,pred)),'test_precision':float(precision_score(y_test,pred,zero_division=0)),
            'test_recall':float(recall_score(y_test,pred,zero_division=0)),'test_f1':float(f1_score(y_test,pred,zero_division=0)),
            'test_roc_auc':float(roc_auc_score(y_test,prob)),'selected_by_train_cv':name==selected})
        matrices[name]=confusion_matrix(y_test,pred,labels=[0,1]).tolist()
    model=candidates[selected];estimator=model.named_steps['model'];importance=[]
    weights=getattr(estimator,'feature_importances_',None)
    if weights is None and hasattr(estimator,'coef_'):weights=np.abs(estimator.coef_[0])
    if weights is not None:
        names=model.named_steps['preprocess'].get_feature_names_out()
        importance=sorted([{'feature':str(n),'importance':float(v)} for n,v in zip(names,weights)],key=lambda row:row['importance'],reverse=True)
    return {'pipeline':model,'comparison':rows,'selected_model':selected,'confusion_matrices':matrices,'feature_importance':importance,
        'features':list(x.columns),'numeric_features':numeric,'training_reference':x_train.head(1).copy(),
        'metadata':{**audit,'trained_at_utc':datetime.now(timezone.utc).isoformat(),'seed':seed,'train_rows':len(x_train),'test_rows':len(x_test),
            'cv_folds':3,'selection':'Highest training-only cross-validation F1; held-out test not used for selection',
            'train_indices':x_train.index.tolist(),'test_indices':x_test.index.tolist(),'python_version':platform.python_version(),'sklearn_version':sklearn.__version__}}

def predict(bundle,frame):
    if not 1<=len(frame)<=20000:raise DataError('Score 1–20,000 rows at once.')
    missing=set(bundle['features'])-set(frame.columns)
    if missing:raise DataError('Missing required features: '+', '.join(sorted(missing)))
    x=frame[bundle['features']].copy()
    for name in x:
        if name in bundle['numeric_features']:
            converted=pd.to_numeric(x[name],errors='coerce')
            if (x[name].notna()&converted.isna()).any() or np.isinf(converted).any():raise DataError(f'{name}: enter valid finite numeric values.')
            x[name]=converted
        else:x[name]=x[name].map(lambda v:np.nan if pd.isna(v) else str(v))
    risk=bundle['pipeline'].predict_proba(x)[:,1]
    out=frame.copy();out['model_churn_score']=risk
    out['risk_band']=pd.cut(risk,[-np.inf,.35,.65,np.inf],labels=['Low','Medium','High'],right=False).astype(str)
    out['recommendation']=[recommendation(row,score) for (_,row),score in zip(x.iterrows(),risk)]
    return out

def recommendation(row,score):
    if score<.35:return 'Maintain service quality; monitor engagement. Avoid unnecessary discounting.'
    tips=[]
    if 'support_tickets' in row and pd.notna(row['support_tickets']) and row['support_tickets']>=2:tips.append('Review unresolved support issues with consent')
    if str(row.get('contract','')).lower()=='monthly':tips.append('Offer an optional longer-term plan with transparent terms')
    if str(row.get('autopay','')).lower()=='no':tips.append('Explain optional payment reminders; do not enroll automatically')
    return '; '.join(tips) or 'Review service experience and contact preferences; validate the score before outreach.'


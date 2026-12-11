import html,json
import pandas as pd
from .data import safe_csv

def public_evaluation(bundle,provenance):
    metadata={k:v for k,v in bundle['metadata'].items() if k not in ('train_indices','test_indices')}
    return {'project':'ChurnGuard AI','version':'Rebuilt portfolio edition','dataset_provenance':provenance,
        'selected_model':bundle['selected_model'],'metadata':metadata,'comparison':bundle['comparison'],
        'confusion_matrices':bundle['confusion_matrices'],
        'limitations':['Synthetic demo evaluation does not establish performance on real customers.',
            'Scores are model outputs, not independently calibrated business probabilities.',
            'Importance is association with model behavior, not causation. Retention recommendations are advisory.']}

def json_report(bundle,provenance):return json.dumps(public_evaluation(bundle,provenance),indent=2).encode('utf-8')
def comparison_csv(bundle):return safe_csv(pd.DataFrame(bundle['comparison']))
def html_report(bundle,provenance):
    report=public_evaluation(bundle,provenance)
    table=pd.DataFrame(bundle['comparison']).round(4).to_html(index=False,escape=True)
    return ('<!doctype html><html lang="en"><meta charset="utf-8"><title>ChurnGuard evaluation</title>'
        '<style>body{font:16px/1.6 system-ui;max-width:1100px;margin:50px auto;color:#173c32;padding:20px}table{border-collapse:collapse;width:100%}td,th{padding:10px;border:1px solid #ccd9d3}h1{color:#087f69}</style>'
        '<h1>ChurnGuard AI · Evaluation report</h1><p>Rebuilt portfolio edition</p><p>'+html.escape(provenance)+'</p>'
        '<p>Selected model: '+html.escape(bundle['selected_model'])+'</p><p>'+html.escape(bundle['metadata']['selection'])+'</p>'+table+
        '<h2>Limitations</h2><ul>'+''.join('<li>'+html.escape(t)+'</li>' for t in report['limitations'])+'</ul></html>').encode('utf-8')

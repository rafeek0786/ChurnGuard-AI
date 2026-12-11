"""Reproducible actual synthetic-demo evaluation. No fabricated benchmark values."""
from pathlib import Path
import sys,json,time,argparse
sys.path.insert(0,str(Path(__file__).resolve().parents[1]))
from churnguard.data import demo_data
from churnguard.modeling import train
from churnguard.reporting import json_report
parser=argparse.ArgumentParser();parser.add_argument('--output',type=Path,required=True);parser.add_argument('--rows',type=int,default=1800);args=parser.parse_args()
began=time.perf_counter();bundle=train(demo_data(args.rows));report=json.loads(json_report(bundle,'Explicit synthetic demonstration, seed 42; not real customer validation'))
report['evaluation_wall_seconds']=round(time.perf_counter()-began,3)
args.output.parent.mkdir(parents=True,exist_ok=True);args.output.write_text(json.dumps(report,indent=2),encoding='utf-8')
print(json.dumps({'status':'evaluated','selected_model':bundle['selected_model'],'comparison':bundle['comparison'],'elapsed_seconds':report['evaluation_wall_seconds']},indent=2))

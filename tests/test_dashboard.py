from pathlib import Path
from streamlit.testing.v1 import AppTest

APP = Path(__file__).resolve().parents[1] / 'app.py'

def click(app, label):
    next(button for button in app.button if button.label == label).click().run(timeout=90)
    assert not app.exception

def test_dashboard_actual_training_scoring_and_reports():
    app = AppTest.from_file(str(APP)).run(timeout=30)
    assert not app.exception
    assert any('synthetic' in item.value.lower() for item in app.caption)
    assert app.session_state['bundle'] is None
    click(app, 'Train & evaluate four models')
    assert len(app.session_state['bundle']['comparison']) == 4
    click(app, 'Assess customer risk')
    assert any(item.label == 'Model churn score' for item in app.metric)
    click(app, 'Score batch')
    assert len(app.session_state['batch']) == 10
    assert any('Scored 10 rows' in item.value for item in app.success)
    assert any('Download evaluation JSON' == item.label for item in app.get('download_button'))

def test_upload_empty_state_and_invalid_target():
    app = AppTest.from_file(str(APP)).run(timeout=30)
    app.radio[0].set_value('Private CSV upload').run()
    assert not app.exception
    assert any('Upload a CSV' in item.value for item in app.info)
    app.radio[0].set_value('Synthetic demo').run()
    app.selectbox[0].set_value('monthly_charge').run()
    assert not app.exception
    assert any('Outcome must contain both classes' in item.value for item in app.error)

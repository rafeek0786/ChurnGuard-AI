// Real integrated API/React regression. No mocked model metrics or customer rows.
const {chromium}=require(process.env.PLAYWRIGHT_MODULE||'../frontend/node_modules/playwright');
const assert=require('node:assert/strict');const fs=require('node:fs/promises');const path=require('node:path');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.CHROME_EXECUTABLE||undefined});
 const page=await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:false,reducedMotion:'reduce'});
 const failures=[];page.on('pageerror',e=>failures.push(e.message));
 const shots=path.resolve(__dirname,'../docs/screenshots');await fs.mkdir(shots,{recursive:true});
 try{
  await page.goto('http://127.0.0.1:8601');await page.getByRole('heading',{name:'Clarity for every customer decision.',exact:true}).waitFor();
  await page.getByText('Synthetic demonstration',{exact:true}).first().waitFor();
  await page.getByRole('button',{name:'Train & analyze',exact:true}).waitFor();
  await page.screenshot({path:path.join(shots,'premium-before-analysis-desktop.png')});
  await page.getByRole('button',{name:'Train & analyze',exact:true}).click();
  await page.getByText('Actual model evaluation and customer scoring completed.',{exact:true}).waitFor({timeout:120000});
  await page.getByRole('button',{name:'Re-evaluate models',exact:true}).waitFor();
  const state=await page.evaluate(async()=>await(await fetch('/api/state')).json());
  assert(state.model&&state.model.comparison.length===4);assert.equal(state.summary.scored_count,state.summary.customer_count);
  assert(state.analytics.risk_matrix.length>0);assert.equal(state.dataset.source,'synthetic_demo');
  await page.screenshot({path:path.join(shots,'premium-overview-desktop.png'),fullPage:true});
  await page.screenshot({path:path.join(shots,'premium-overview-desktop-viewport.png')});
  await page.getByRole('button',{name:'Customer intelligence',exact:true}).click();
  await page.getByRole('button',{name:'Open CG-00001',exact:true}).waitFor();
  await page.getByRole('button',{name:/CG-00001/}).first().click();
  await page.getByRole('dialog',{name:'Customer record',exact:true}).waitFor();
  await page.getByText('Retention recommendation',{exact:true}).waitFor();
  await page.screenshot({path:path.join(shots,'premium-customer-profile.png'),fullPage:true});
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Next',exact:true}).click();
  await page.getByRole('button',{name:'Open CG-00011',exact:true}).waitFor();
  await page.getByRole('textbox',{name:'Search customer records'}).fill('CG-00001');
  await page.getByText('1 matching record · Page 1 of 1',{exact:true}).waitFor();
  await page.getByRole('textbox',{name:'Search customer records'}).fill('');
  await page.getByRole('combobox',{name:'Model risk'}).selectOption('High');
  const high=page.locator('.customer-table tbody tr');await page.waitForFunction(()=>document.querySelector('.customer-table tbody')?.innerText.includes('High risk'));
  assert((await high.count())>0);assert(!(await page.locator('.customer-table tbody').innerText()).includes('Low risk'));
  await page.getByRole('button',{name:'Model studio',exact:true}).click();
  await page.getByText('Logistic Regression',{exact:true}).first().waitFor();
  await page.screenshot({path:path.join(shots,'premium-models-desktop.png'),fullPage:true});
  await page.getByRole('button',{name:'Prediction desk',exact:true}).click();
  await page.getByRole('button',{name:'Assess model risk',exact:true}).click();
  await page.getByText('Actual model churn score',{exact:true}).waitFor();
  const sample=await page.request.get('http://127.0.0.1:8601/api/export/sample.csv');assert(sample.ok());const csv=await sample.body();
  await page.getByLabel('Batch customer CSV').setInputFiles({name:'synthetic-batch.csv',mimeType:'text/csv',buffer:csv});
  await page.getByRole('button',{name:'Score uploaded records',exact:true}).click();
  await page.getByText('Batch scored with the actual fitted pipeline.',{exact:true}).waitFor();
  const batchExport=await page.request.get('http://127.0.0.1:8601/api/export/batch.csv');assert(batchExport.ok());assert((await batchExport.text()).includes('model_churn_score'));
  await page.getByRole('button',{name:'Evidence & reports',exact:true}).click();
  const exported=page.waitForEvent('download');await page.getByRole('button',{name:'Download JSON',exact:true}).click();
  const download=await exported;assert.equal(download.suggestedFilename(),'churnguard_evaluation.json');const response=await page.request.get('http://127.0.0.1:8601/api/export/evaluation.json');assert(response.ok());assert((await response.text()).includes('selected_model'));
  for(const kind of ['report.html','comparison.csv','predictions.csv']){const actual=await page.request.get('http://127.0.0.1:8601/api/export/'+kind);assert(actual.ok());assert((await actual.body()).length>100);}
  await page.getByRole('button',{name:'Executive overview',exact:true}).click();
  await page.setViewportSize({width:390,height:844});
  await page.screenshot({path:path.join(shots,'premium-overview-mobile.png')});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Mobile page must reflow without horizontal overflow');
  await page.setViewportSize({width:720,height:450});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'200% equivalent 720px reflow must not overflow');
  await page.getByRole('button',{name:'Import dataset',exact:true}).click();
  const modal=page.getByRole('dialog',{name:'Import a customer dataset'});await modal.waitFor();
  await page.keyboard.press('Shift+Tab');assert(await modal.evaluate(el=>el.contains(document.activeElement)),'Dialog must trap keyboard focus');
  await page.getByLabel('Customer dataset CSV').setInputFiles({name:'invalid.csv',mimeType:'text/csv',buffer:Buffer.from('value,churn\n1,not-binary\n')});
  await page.getByRole('button',{name:'Validate & import dataset',exact:true}).click();
  await page.getByRole('alert').waitFor();
  const unchanged=await page.evaluate(async()=>await(await fetch('/api/state')).json());assert.equal(unchanged.dataset.id,state.dataset.id);assert(unchanged.model,'Rejected CSV must preserve the active model');
  await page.keyboard.press('Escape');
  await page.getByRole('button',{name:'Import dataset',exact:true}).click();
  await page.getByLabel('Customer dataset CSV').setInputFiles({name:'synthetic-validation.csv',mimeType:'text/csv',buffer:csv});
  await page.getByRole('button',{name:'Validate & import dataset',exact:true}).click();
  await page.getByRole('dialog',{name:'Import a customer dataset'}).waitFor({state:'hidden'});
  const replaced=await page.evaluate(async()=>await(await fetch('/api/state')).json());assert.equal(replaced.model,null);assert.equal(replaced.dataset.source,'uploaded_private');assert.notEqual(replaced.dataset.id,state.dataset.id);
  await page.getByText('Private uploaded data',{exact:true}).first().waitFor();
  assert.deepEqual(failures,[]);
  const contrast=await page.evaluate(()=>{
    const luminance=c=>{const rgb=c.match(/[\d.]+/g).slice(0,3).map(Number).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return rgb.reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0)};
    return ['.page-heading p','.eyebrow','.kpi-card small','.panel-head p','.workspace-footer'].map(selector=>{const el=document.querySelector(selector);let parent=el;let bg='rgb(255,255,255)';while(parent){const c=getComputedStyle(parent).backgroundColor;if(c!=='rgba(0, 0, 0, 0)'){bg=c;break}parent=parent.parentElement}const fg=getComputedStyle(el).color;const a=luminance(fg),b=luminance(bg);return {selector,ratio:(Math.max(a,b)+.05)/(Math.min(a,b)+.05)}})
  });assert(contrast.every(x=>x.ratio>=4.5),JSON.stringify(contrast));console.log('Measured text contrast:',JSON.stringify(contrast));
  console.log(JSON.stringify({status:'passed',source:'actual local API and native trained pipelines',models:state.model.comparison.length,scored_records:state.summary.scored_count,screenshots:6,native_file_save:'not tested; download event and HTTP evidence verified'}));
 }catch(error){console.error('Browser diagnostics:',JSON.stringify({url:page.url(),body:(await page.locator('body').innerText()).slice(0,6000),failures}));const diagnostic=path.resolve(__dirname,'../test-results');await fs.mkdir(diagnostic,{recursive:true});await page.screenshot({path:path.join(diagnostic,'premium-audit-failure.png'),fullPage:true});throw error;}finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});

// Run with PLAYWRIGHT_MODULE and CHROME_EXECUTABLE pointing to local test tools.
const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
(async () => {
  const browser = await chromium.launch({headless:true, executablePath:process.env.CHROME_EXECUTABLE || undefined, downloadsPath:process.env.CHURN_BROWSER_DOWNLOADS || undefined});
  // Assert download events and fetch their actual response bytes without depending
  // on an automation host's permission to rename native browser temp downloads.
  const page = await browser.newPage({viewport:{width:1440,height:1000},acceptDownloads:false});
  const errors=[]; page.on('pageerror',e=>errors.push(e.message));
  page.on('requestfailed',r=>console.log('Test request failed:',r.url(),r.failure()?.errorText));
  const shots=path.resolve(__dirname,'../docs/screenshots');await fs.mkdir(shots,{recursive:true});
  try {
    await page.goto('http://127.0.0.1:8501');
    await page.getByRole('heading',{name:/Understand churn/}).waitFor();
    await page.getByText(/Explicitly synthetic demonstration data/).waitFor();
    await page.locator('[data-testid="stPlotlyChart"] .main-svg').first().waitFor();
    await page.locator('[data-testid="stDataFrame"]').first().waitFor();
    let sampleDownload=page.waitForEvent('download');
    await page.getByRole('button',{name:'Download synthetic sample CSV',exact:true}).click();
    let sample=await sampleDownload;let sampleResponse=await page.request.get(sample.url());assert(sampleResponse.ok());
    const sampleCsv=await sampleResponse.body();
    await page.screenshot({path:path.join(shots,'overview-desktop.png'),fullPage:true});
    await page.getByRole('tab',{name:'Train & compare'}).click();
    await page.getByRole('button',{name:'Train & evaluate four models',exact:true}).click();
    await page.getByText(/Evaluation completed from actual computations/).waitFor({timeout:90000});
    await page.getByText('Held-out confusion matrix',{exact:true}).waitFor();
    await page.locator('[role="tabpanel"]:visible [data-testid="stPlotlyChart"] .main-svg').first().waitFor();
    await page.setViewportSize({width:1440,height:1700});
    await page.screenshot({path:path.join(shots,'evaluation-desktop.png'),fullPage:true});
    await page.getByRole('tab',{name:'Customer risk',exact:true}).click();
    await page.getByRole('button',{name:'Assess customer risk',exact:true}).click();
    await page.getByText('Model churn score',{exact:true}).waitFor();
    await page.getByRole('button',{name:'Score batch',exact:true}).click();
    await page.getByText(/Scored 10 rows/).waitFor();
    let downloaded=page.waitForEvent('download');
    await page.getByRole('button',{name:'Download scored customers CSV',exact:true}).click();
    let dl=await downloaded;let response=await page.request.get(dl.url());assert(response.ok());
    const scored=await response.text();assert(scored.includes('model_churn_score'));assert.equal(scored.trim().split('\n').length,11);
    await page.screenshot({path:path.join(shots,'customer-risk-desktop.png'),fullPage:true});
    await page.getByRole('tab',{name:'Reports & methods',exact:true}).click();
    for (const [name,needle] of [['Download evaluation JSON','selected_model'],['Download comparison CSV','test_f1'],['Download HTML report','ChurnGuard']]) {
      downloaded=page.waitForEvent('download');await page.getByRole('button',{name,exact:true}).click();
      dl=await downloaded;response=await page.request.get(dl.url());assert(response.ok());
      assert((await response.text()).includes(needle));
    }
    await page.setViewportSize({width:390,height:844});
    await page.getByRole('tab',{name:'Overview',exact:true}).click();
    await page.locator('[role="tabpanel"]:visible [data-testid="stPlotlyChart"] .main-svg').first().waitFor();
    await page.evaluate(()=>{for(const el of document.querySelectorAll('*'))if(el.scrollTop)el.scrollTop=0;window.scrollTo(0,0)});
    await page.screenshot({path:path.join(shots,'overview-mobile.png'),fullPage:true});
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'Page must not horizontally overflow');
    await page.setViewportSize({width:1440,height:1000});
    await page.getByText('Private CSV upload',{exact:true}).click();
    await page.getByText(/Upload a CSV to begin/).waitFor();
    await page.locator('input[type=file]').first().setInputFiles({name:'synthetic_browser_fixture.csv',mimeType:'text/csv',buffer:sampleCsv});
    await page.getByText(/Private uploaded dataset/).waitFor();
    // Same bytes represent a changed provenance: model invalidation is verified by
    // choosing a different eligible target and then restoring churn below.
    await page.getByRole('combobox').first().click();
    await page.getByRole('option',{name:'autopay',exact:true}).click();
    await page.getByText(/No model trained for this dataset yet/).waitFor();
    assert.deepEqual(errors,[]);
    console.log(JSON.stringify({status:'passed',checks:['demo-label','actual-four-model-training','confusion-matrix','single-inference','batch-inference','five-download-events-and-http-response-contents','mobile-no-overflow','csv-upload-and-target-model-invalidation','no-page-errors'],screenshots:4,native_download_file_save:'not tested; automation-host rename denied in previous attempt'}));
  } finally {await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1});

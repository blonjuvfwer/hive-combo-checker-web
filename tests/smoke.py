import subprocess, time, pathlib, os
from playwright.sync_api import sync_playwright
root=pathlib.Path(__file__).resolve().parents[1]
server=subprocess.Popen(['python','-m','http.server','8705','--bind','127.0.0.1','--directory',str(root/'public')],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
try:
  time.sleep(.5)
  with sync_playwright() as p:
    opts={'headless':True,'args':['--disable-gpu','--no-sandbox']}
    if os.environ.get('HIVE_TEST_SINGLE_PROCESS'):opts['args'].append('--single-process')
    if os.environ.get('HIVE_TEST_BROWSER'):opts['executable_path']=os.environ['HIVE_TEST_BROWSER']
    browser=p.chromium.launch(**opts)
    page=browser.new_page()
    errors=[]
    page.on('pageerror',lambda e: errors.append(str(e)))
    page.goto('http://127.0.0.1:8705/')
    page.wait_for_function('!document.querySelector("#manual").disabled')
    screenshot=os.environ.get('HIVE_TEST_SCREENSHOT')
    if screenshot:
      page.locator('#file').set_input_files(screenshot)
      page.wait_for_function('!working',timeout=60000)
      assert page.locator('#workspace').is_visible(),page.locator('#msg').inner_text()
      print('detected',page.evaluate('state.board.filter(Boolean).map(b=>[b.name,b.level,b.uncertain,b.gifted,b.giftedUncertain])'))
    else:
      page.locator('#manual').click()
      page.locator('#sizing button.primary').click()
      page.wait_for_selector('#workspace')
    if screenshot and page.locator('#reviewLevels').is_visible():
      page.locator('#reviewLevels').click()
      assert page.locator('#levelReviewPhoto canvas').count()==1
      assert page.locator('#levelReviewZoom canvas').count()==1
      page.locator('#levelReviewDialog button.close').click()
    if not screenshot:
      assert page.locator('#reviewLevels').inner_text()=='Review 25 uncertain levels'
      page.locator('#reviewLevels').click()
      assert 'A1' in page.locator('#levelReviewTitle').inner_text()
      page.locator('#reviewLevelInput').fill('8')
      page.locator('#levelReviewForm button[type=submit]').click()
      assert 'A2' in page.locator('#levelReviewTitle').inner_text()
      page.locator('#skipLevel').click()
      assert 'A3' in page.locator('#levelReviewTitle').inner_text()
      page.locator('#levelReviewDialog button.close').click()
      assert page.locator('#reviewLevels').inner_text()=='Review 24 uncertain levels'
      assert page.evaluate('state.board[0].uncertain && state.board[0].level===8')
    assert page.locator('#confirmHive').is_disabled()
    page.locator('#review').click()
    page.locator('#bee').select_option('Music')
    page.locator('#beeLevel').fill('9')
    page.locator('#editor button.primary').click()
    if not screenshot:
      page.locator('#bulkLevels').click()
      page.locator('#allLevel').fill('8')
      page.locator('#levelsForm button.primary').click()
      assert page.evaluate('state.board.filter(b=>b?.level===9).length')==1
      assert page.evaluate('state.board.filter(b=>b?.level===8).length')==24
    page.evaluate("""() => {for(const b of state.board) if(b){b.name ||= 'Music';b.uncertain=false;}recompute()}""")
    page.locator('#confirmHive').click()
    page.locator('#openAdvisor').click()
    assert page.locator('#profile').is_visible()
    print('profile:',page.locator('#profile').inner_text())
    page.locator('#startProgression').click()
    assert page.locator('.combo-assessment').is_visible()
    assert page.locator('#progressionView a').count()==0
    assert page.locator('.source-notes a').get_attribute('href')=='credits.html'
    if page.locator('#skipRec').count():page.locator('#skipRec').click()
    while page.locator('#acceptRec').count():page.locator('#acceptRec').click()
    assert 'Your progression plan' in page.locator('#progressionView').inner_text()
    page.locator('#backUtils').click()
    page.locator('#openCombos').click()
    assert 'Available' in page.locator('#tabs').inner_text()
    page.locator('#library').click()
    assert '204' in page.locator('#total').inner_text()
    assert 'Discovery reward' in page.locator('#details').inner_text()
    assert page.locator('#version').inner_text()=='v1.3.0'
    assert not errors, errors
    browser.close()
    print('Browser smoke test passed')
finally: server.terminate()

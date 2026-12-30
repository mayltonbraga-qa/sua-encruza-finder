import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright,expect
expect.set_options(timeout=15000)
ROOT=Path('/tmp/browser/search-recovery')
ROOT.mkdir(parents=True,exist_ok=True)
ERROR='A busca está temporariamente indisponível. Tente novamente em instantes.'
STALE='Mostrando dados salvos desta região. Não foi possível atualizá-los agora.'
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width,height in [(1280,1800),(375,812)]:
   context=await browser.new_context(viewport={'width':width,'height':height})
   await context.add_init_script("""if(location.origin==='http://localhost:8080'){
    localStorage.clear();localStorage.setItem('se.geoConsent','denied');window.events=[];
    window.__lovableEvents={track:(e,p)=>window.events.push({e,p})};
   }""")
   # Isolate Google imagery: this check covers result/error state, not real map rendering.
   await context.route('https://maps.googleapis.com/**',lambda r:r.abort())
   state={'mode':'success','calls':0,'direct':0}
   crossing={'id':123456,'lat':-22.36,'lng':-46.94,'type':'t','degree':3,'streets':['Rua A','Rua B'],'distanceMeters':10}
   async def rpc(route):
    if route.request.method=='POST':
     state['calls']+=1
     if state['mode']=='once': state['mode']='success';await route.fulfill(status=200,content_type='application/json',body=json.dumps({'result':{'ok':False,'reason':'HTTP 429'},'context':{}}));return
     value={'ok':False,'reason':'Overpass indisponível HTTP 429 runtime error licença'} if state['mode']=='failure' else {'ok':True,'crossings':[crossing],'source':'stale-cache' if state['mode']=='stale' else 'overpass'}
    else:
     value={'lat':-22.47 if state.get('moved') else -22.37,'lng':-46.95,'formatted':'Outro lugar','municipality':{'city':'Mogi Guaçu','state':'SP','country':'BR'}}
    await route.fulfill(status=200,content_type='application/json',body=json.dumps({'result':value,'context':{}}))
   # No copy of the region here: the answers come from the simulated server.
   await context.route('**/crossings/*.json', lambda r: r.abort())
   await context.route('**/_serverFn/**',rpc)
   async def direct(r): state['direct']+=1;await r.fulfill(status=503,body='unavailable')
   await context.route('**/api/interpreter',direct)
   page=await context.new_page();errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   try:
    await page.goto('http://localhost:8080/?lat=-22.36&lng=-46.94',wait_until='domcontentloaded')
    item=page.get_by_role('button',name='Rua A × Rua B',exact=False)
    await expect(item).to_be_visible()
    await expect(page.get_by_role('status',name='Preparando o mapa',exact=True)).to_have_count(0)
    print('PASS initial result',width)
    state['mode']='failure';state['calls']=0
    await page.get_by_label('Buscar endereço ou bairro',exact=True).fill('Outro lugar')
    await page.get_by_role('button',name='Buscar',exact=True).click()
    await expect(page.get_by_text(ERROR,exact=True)).to_be_visible()
    assert state['calls']==2,state
    await expect(item).to_have_count(0)
    await expect(page.get_by_text('Ajuste os filtros ou amplie o raio para encontrar mais encruzilhadas.',exact=True)).to_have_count(0)
    await expect(page.get_by_text('Servidor:',exact=False)).to_have_count(0)
    retry=page.get_by_role('button',name='Tentar novamente',exact=True)
    await expect(retry).to_be_enabled()
    await retry.screenshot(path=str(ROOT/f'failure-{width}.png'))
    print('PASS failure hides old results, shows clear retry, no technical dump',width)
    state['mode']='success'
    await retry.click()
    await expect(item).to_be_visible()
    await expect(page.get_by_text(ERROR,exact=True)).to_have_count(0)
    print('PASS retry restores result and clears error',width)
    state['mode']='once';state['calls']=0
    await page.get_by_label('Buscar endereço ou bairro',exact=True).fill('Mais um lugar')
    state['moved']=True
    await page.get_by_role('button',name='Buscar',exact=True).click()
    for _ in range(50):  # the last results stay until the new place is found
     if state['calls']==2: break
     await page.wait_for_timeout(100)
    await expect(item).to_be_visible()
    await expect(page.get_by_text(ERROR,exact=True)).to_have_count(0)
    assert state['calls']==2,state
    print('PASS one failure is retried without bothering the person',width)
    # A saved server answer must be identified as such, rather than silently fresh.
    state['mode']='stale'
    await page.reload(wait_until='domcontentloaded')
    await expect(page.get_by_role('status',name='Preparando o mapa',exact=True)).to_have_count(0)
    await expect(page.get_by_text(STALE,exact=True)).to_be_visible()
    await expect(item).to_be_visible()
    await expect(page.get_by_role('button',name='Tentar novamente',exact=True)).to_be_enabled()
    await page.screenshot(path=str(ROOT/f'stale-{width}.png'))
    assert not errors,errors
    assert state['direct']==0,state
    print('PASS cached result is explicitly labeled',width)
   except Exception:
    print(await page.locator('body').aria_snapshot())
    await page.screenshot(path=str(ROOT/'failed.png'))
    raise
   await context.close()
  await browser.close()
asyncio.run(main())

import asyncio, json
from pathlib import Path
from playwright.async_api import async_playwright, expect
from lovable_playwright_defaults import signed_in_context
expect.set_options(timeout=15000)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width,height in [(1280,1800),(375,834)]:
   context=await signed_in_context(browser,viewport={'width':width,'height':height})
   state={'fail':False,'posted':False}
   favorite={'id':'00000000-0000-4000-8000-000000000042','osm_node_id':42,'name':'Rua A × Rua B','address':'Cidade de teste','crossing_type':'t','latitude':-22.36,'longitude':-46.94,'created_at':'2026-12-21T00:00:00Z'}
   crossing={'id':42,'lat':-22.36,'lng':-46.94,'type':'t','degree':3,'streets':['Rua A','Rua B'],'traffic':'media'}
   async def favorites(r):
    await r.fulfill(status=500 if r.request.method=='DELETE' else 200,content_type='application/json',body='{"message":"Simulated failure"}' if r.request.method=='DELETE' else json.dumps([favorite]))
   async def ratings(r):
    if r.request.method=='POST':
     assert r.request.post_data_json['osm_node_id']==42
     state['posted']=True
    await r.fulfill(status=201 if r.request.method=='POST' else 200,content_type='application/json',body='[]')
   async def rpc(r):
    value=({'ok':False,'reason':'Unavailable'} if state['fail'] else {'ok':True,'crossings':[crossing],'source':'cache'}) if r.request.method=='POST' else {'address':'Cidade de teste','area':'Cidade de teste'}
    await r.fulfill(status=200,content_type='application/json',body=json.dumps({'result':value,'context':{}}))
   await context.route('**/rest/v1/favorites*',favorites)
   await context.route('**/rest/v1/ratings*',ratings)
   await context.route('**/rest/v1/rpc/get_public_ratings',lambda r:r.fulfill(status=200,content_type='application/json',body='[]'))
   # No copy of the region here: the answers come from the simulated server.
   await context.route('**/crossings/*.json', lambda r: r.abort())
   await context.route('**/_serverFn/**',rpc)
   await context.route('https://maps.googleapis.com/**',lambda r:r.abort())
   page=await context.new_page(); errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   page.on('console',lambda m: errors.append(m.text) if m.type=='error' and 'same key' in m.text else None)
   try:
    await page.goto('http://localhost:8080/favoritos',wait_until='domcontentloaded')
    card=page.get_by_role('button',name='Ver detalhes de Rua A × Rua B',exact=True)
    await expect(card).to_be_visible(); await card.focus(); await page.keyboard.press('Enter')
    sheet=page.get_by_role('dialog')
    await expect(sheet.get_by_role('heading',name='Rua A × Rua B',exact=True)).to_be_visible()
    await expect(sheet.get_by_text('Médio',exact=True)).to_be_visible()
    await expect(sheet.get_by_text('Street View',exact=True)).to_be_visible()
    await expect(sheet.get_by_role('link',name='Abrir rota no Google Maps',exact=True)).to_have_attribute('href','https://www.google.com/maps/dir/?api=1&destination=-22.36,-46.94&travelmode=walking')
    await sheet.get_by_text('Comentários (0)',exact=True).click()
    await expect(sheet.get_by_role('button',name='Enviar',exact=True)).to_be_visible()
    await sheet.get_by_role('radio',name='4 estrelas',exact=True).click()
    await sheet.get_by_placeholder('Comentário opcional (acesso, movimento, segurança…)',exact=True).fill('Comentário de teste')
    await sheet.get_by_role('button',name='Enviar',exact=True).click()
    await expect(page.get_by_text('Obrigado pela avaliação',exact=True)).to_be_visible(); assert state['posted']
    await sheet.get_by_role('button',name='Salvo',exact=True).click()
    await expect(page.get_by_text('Não foi possível atualizar favoritos',exact=True)).to_be_visible()
    await expect(sheet.get_by_role('button',name='Salvo',exact=True)).to_be_enabled()
    await page.keyboard.press('Escape');await expect(sheet).not_to_be_visible()
    state['fail']=True
    await card.click();await expect(sheet.get_by_text('Não disponível no momento',exact=True)).to_be_visible()
    await expect(sheet.get_by_text('Comentários (0)',exact=True)).to_be_visible()
    await page.keyboard.press('Escape');await expect(sheet).not_to_be_visible()
    await page.get_by_role('button',name='Remover',exact=True).click()
    await expect(page.get_by_text('Não foi possível remover o favorito. Tente novamente.',exact=True)).to_be_visible()
    await expect(card).to_be_visible();await expect(sheet).not_to_be_visible()
    assert not errors,errors
    print('PASS exact detail, signed-in comments, route, provider fallback, failed removal, no duplicate keys:',width)
   except Exception:
    print(await page.locator('body').aria_snapshot());raise
   await context.close()
  await browser.close()
asyncio.run(main())

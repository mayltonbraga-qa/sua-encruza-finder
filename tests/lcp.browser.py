import asyncio,json
from pathlib import Path
from playwright.async_api import async_playwright,expect
OUT=Path('/tmp/browser/lcp');OUT.mkdir(parents=True,exist_ok=True)
async def main():
 async with async_playwright() as p:
  browser=await p.chromium.launch(headless=True)
  for width,height in [(1280,1800),(375,812)]:
   context=await browser.new_context(viewport={'width':width,'height':height})
   page=await context.new_page()
   errors=[]
   page.on('pageerror',lambda e:errors.append(str(e)))
   release_fonts=asyncio.Event()
   async def hold_fonts(route):
    await release_fonts.wait();await route.abort()
   await page.route('https://fonts.googleapis.com/**',hold_fonts)
   await page.route('https://maps.googleapis.com/**',lambda route:route.abort())
   await page.add_init_script("""window.lcpEntries=[];new PerformanceObserver(l=>{for(const e of l.getEntries())window.lcpEntries.push({time:e.startTime,tag:e.element?.tagName,text:e.element?.textContent?.slice(0,100),url:e.url})}).observe({type:'largest-contentful-paint',buffered:true})""")
   try:
    await page.goto('http://localhost:8080',wait_until='domcontentloaded')
    await expect(page.get_by_role('button',name='Buscar por endereço',exact=True)).to_be_visible()
    await expect(page.get_by_role('status',name='Preparando o mapa',exact=True)).to_have_count(0)
    await expect(page.get_by_role('heading',name='Ative sua localização',exact=True)).to_be_visible()
    assert await page.locator('link[rel="preload"][as="image"][fetchpriority="high"]').first.get_attribute('fetchpriority')=='high'
    assert await page.locator('#app-fonts').get_attribute('media')=='all'
    print('PASS visible opening with font request still pending',width)
    print(json.dumps({'width':width,'lcp':await page.evaluate('window.lcpEntries'),'paint':await page.evaluate("performance.getEntriesByType('paint').map(e=>({name:e.name,time:e.startTime}))")},ensure_ascii=False))
    release_fonts.set()
    await page.get_by_role('button',name='Buscar por endereço',exact=True).click()
    await expect(page.get_by_role('textbox',name='Buscar endereço ou bairro',exact=True)).to_be_focused()
    await expect(page.get_by_role('heading',name='Onde você está?',exact=True)).to_be_visible()
    await expect(page.get_by_role('button',name='Usar minha localização',exact=True)).to_be_visible()
    assert not errors,errors
    await page.screenshot(path=str(OUT/f'after-{width}.png'))
    print('PASS address alternative and usable fallback without Maps/fonts',width)
   except:
    release_fonts.set();print(await page.locator('body').aria_snapshot());raise
   await context.close()
  # With JS unavailable, the logo and text must remain in the initial HTML.
  context=await browser.new_context(java_script_enabled=False,viewport={'width':1280,'height':1800})
  page=await context.new_page()
  await page.route('https://fonts.googleapis.com/**',lambda route:route.abort())
  await page.goto('http://localhost:8080',wait_until='domcontentloaded')
  logo=page.get_by_role('status',name='Preparando o mapa',exact=True).locator('img')
  await expect(logo).to_be_visible()
  assert await logo.get_attribute('fetchpriority')=='high'
  assert await page.locator('#app-fonts').get_attribute('media')=='print'
  print('PASS initial HTML exposes prioritized logo without blocking fonts')
  await browser.close()
asyncio.run(main())

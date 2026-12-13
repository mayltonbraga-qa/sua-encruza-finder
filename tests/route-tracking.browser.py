import asyncio
from playwright.async_api import async_playwright, expect
expect.set_options(timeout=15000)

async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        context = await browser.new_context(viewport={"width": 1280, "height": 1800})
        await context.add_init_script("""if(location.origin==='http://localhost:8080'){
          localStorage.setItem('se.geoConsent','denied');
          window.recordedEvents=[];
          window.__lovableEvents={track:(event,properties)=>{window.recordedEvents.push({event,properties});return null}};
        }""")
        await context.route('https://www.google.com/maps/dir/**', lambda route: route.fulfill(status=200, content_type='text/html', body='<p>Navigation target intercepted for testing</p>'))
        page = await context.new_page()
        errors=[]
        page.on('pageerror', lambda e: errors.append(str(e)))
        try:
            await page.goto('http://localhost:8080/', wait_until='domcontentloaded')
            await expect(page.get_by_role('heading', name='Onde você está?', exact=True)).to_be_visible()
            await page.get_by_label('Buscar endereço ou bairro', exact=True).fill('Mogi Guaçu SP')
            await page.get_by_role('button', name='Buscar', exact=True).click()
            # Any crossing will do: the route action is shared by all detail views.
            crossing = page.get_by_role('list').filter(has=page.get_by_role('button', name='Rua Ângelo Bombo × Rua Henrique Coppi', exact=False)).get_by_role('button', name='Rua Ângelo Bombo × Rua Henrique Coppi', exact=False)
            await expect(crossing).to_be_visible()
            await crossing.click()
            link = page.get_by_role('link', name='Abrir rota no Google Maps', exact=True)
            await expect(link).to_be_visible()
            target = await link.get_attribute('href')
            assert target.startswith('https://www.google.com/maps/dir/?api=1&destination=') and target.endswith('&travelmode=walking')
            assert await page.evaluate("window.recordedEvents.filter(e=>e.event==='project.crossing_route_opened').length") == 0
            for action in ['pointer', 'keyboard']:
                async with page.expect_popup() as popup_info:
                    if action == 'keyboard':
                        await link.focus()
                        await page.keyboard.press('Enter')
                    else:
                        await link.click()
                popup = await popup_info.value
                await expect(popup).to_have_url(target)
                await popup.close()
                events = await page.evaluate("window.recordedEvents.filter(e=>e.event==='project.crossing_route_opened')")
                assert len(events) == ['pointer','keyboard'].index(action)+1, events
                assert all(e['properties']=={} for e in events), events
                print('PASS', action, 'opens correct destination and emits one empty event')
            for mode in ['absent','throws']:
                await page.evaluate("delete window.__lovableEvents" if mode=='absent' else "window.__lovableEvents={track:()=>{throw new Error('Simulated analytics failure')}}")
                async with page.expect_popup() as popup_info:
                    await link.click()
                popup=await popup_info.value
                await expect(popup).to_have_url(target)
                await popup.close()
                print('PASS navigation preserved when tracking', mode)
            assert not errors, errors
        except Exception:
            print(await page.locator('body').aria_snapshot())
            raise
        await browser.close()

asyncio.run(main())

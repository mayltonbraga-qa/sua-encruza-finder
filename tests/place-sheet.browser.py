import asyncio
import json
import re
from pathlib import Path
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
        ratings = [{"id": f"demo-{i}", "rating": 4, "comment": f"Comentário de teste {i}" if i < 4 else None, "created_at": "2026-12-12T12:00:00Z"} for i in range(1, 5)]
        await context.route('**/rest/v1/rpc/get_public_ratings', lambda route: route.fulfill(status=200, content_type='application/json', body=json.dumps(ratings)))
        await context.grant_permissions(['clipboard-read', 'clipboard-write'])
        page = await context.new_page()
        page.on('console', lambda m: m.type == 'error' and print('CONSOLE ERROR:', m.text))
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
            await page.add_style_tag(content='*, *::before, *::after { animation: none !important; transition: none !important; }')
            await crossing.click()
            link = page.get_by_role('link', name='Abrir rota no Google Maps', exact=True)
            await expect(link).to_be_visible()
            sheet = page.get_by_role('dialog')
            comments = sheet.get_by_text('Comentários (3)', exact=True)
            await expect(comments).to_be_visible()
            details = sheet.locator('details').filter(has=page.get_by_text('Comentários (3)', exact=True))
            streets = sheet.locator('details').filter(has=page.get_by_text(re.compile(r'^Vias que se cruzam \(\d+\)$')))
            await expect(details).not_to_have_attribute('open', '')
            await expect(streets).not_to_have_attribute('open', '')
            await expect(sheet.get_by_placeholder('Comentário opcional (acesso, movimento, segurança…)', exact=True)).not_to_be_visible()
            await expect(sheet.get_by_text('Movimento estimado', exact=True)).to_be_visible()
            await expect(sheet.get_by_text('Estimativa pelo tipo das vias no mapa; não é contagem real de tráfego.', exact=True)).to_have_count(0)
            await expect(sheet.get_by_text('Lugares com pouco movimento podem ser isolados: prefira ir acompanhado e evite a noite.', exact=True)).to_have_count(0)
            for width, height in [(1280, 1800), (375, 710), (320, 710)]:
                await page.set_viewport_size({'width': width, 'height': height})
                actions = sheet.get_by_label('Ações da encruzilhada', exact=True)
                await expect(actions).to_be_visible()
                boxes = [await element.bounding_box() for element in [link, sheet.get_by_role('button', name='Favoritar', exact=True), sheet.get_by_role('button', name='Compartilhar', exact=True)]]
                assert all(b and b['x'] >= 0 and b['x'] + b['width'] <= width for b in boxes), boxes
                assert max(b['y'] for b in boxes) - min(b['y'] for b in boxes) < 2, boxes
                assert await actions.evaluate('(el)=>el.scrollWidth <= el.clientWidth'), 'actions overflow'
                await page.screenshot(path=str(Path(__file__).parent / f'compact-{width}.png'))
                print('PASS compact actions and collapsed sections at width', width)
            await comments.click()
            await expect(details).to_have_attribute('open', '')
            await expect(sheet.get_by_text('Comentário de teste 1', exact=True)).to_be_visible()
            await expect(sheet.get_by_text('Comentário de teste 3', exact=True)).to_be_visible()
            await expect(sheet.get_by_role('button', name='Entrar para avaliar', exact=True)).to_be_visible()
            await sheet.get_by_role('radio', name='4 estrelas', exact=True).click()
            field = sheet.get_by_placeholder('Comentário opcional (acesso, movimento, segurança…)', exact=True)
            await field.fill('Texto preservado')
            await comments.click()
            await expect(field).not_to_be_visible()
            await comments.click()
            await expect(field).to_have_value('Texto preservado')
            await expect(sheet.get_by_role('radio', name='4 estrelas', exact=True)).to_have_attribute('aria-checked', 'true')
            await streets.locator('summary').click()
            await expect(streets).to_have_attribute('open', '')
            await expect(streets.get_by_text('Rua Ângelo Bombo', exact=True)).to_be_visible()
            await expect(streets.get_by_text('Rua Henrique Coppi', exact=True)).to_be_visible()
            await streets.locator('summary').click()
            await comments.click()
            await sheet.get_by_role('button', name='Favoritar', exact=True).click()
            await expect(page.get_by_text('Entre para salvar favoritos', exact=True)).to_be_visible()
            await sheet.get_by_role('button', name='Compartilhar', exact=True).click()
            await expect(page.get_by_text('Link copiado', exact=True)).to_be_visible()
            print('PASS comment count, form state, street names, favorite login and sharing')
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
            await page.screenshot(path=str(Path(__file__).parent / 'failure.png'))
            raise
        await browser.close()

asyncio.run(main())

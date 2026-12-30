"""Filtro Pedreira com os dados reais do app; servidor simulado e sem Google Maps.
Uso: bun run dev (porta 8080) e python3 tests/quarry.browser.py"""
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright, expect

expect.set_options(timeout=15000)
OUT = Path('/tmp/browser/quarry')
OUT.mkdir(parents=True, exist_ok=True)


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        for theme in ('light', 'dark'):
            context = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, color_scheme=theme)
            await context.add_init_script("localStorage.setItem('se.geoConsent','denied')")
            await context.route('https://maps.googleapis.com/**', lambda r: r.abort())
            await context.route('**/crossings/*.json', lambda r: r.abort())

            async def server(route):
                value = {'ok': True, 'crossings': [], 'source': 'overpass'} if route.request.method == 'POST' else {
                    'lat': None, 'lng': None, 'address': 'Rua A, 1', 'area': 'Pirituba, São Paulo', 'municipality': None}
                await route.fulfill(status=200, content_type='application/json', body=json.dumps({'result': value, 'context': {}}))
            await context.route('**/_serverFn/**', server)
            page = await context.new_page()
            errors = []
            page.on('pageerror', lambda e: errors.append(str(e)))
            await page.goto('http://localhost:8080/?lat=-23.45&lng=-46.75', wait_until='domcontentloaded')
            await page.get_by_role('button', name='Pontos de força', exact=True).first.click()
            await page.get_by_role('group', name='Distância').get_by_role('button', name='10 km').click()
            chip = page.get_by_role('group', name='Tipo de lugar').get_by_role('button', name='Pedreira')
            await chip.click()
            await expect(chip).to_have_attribute('aria-pressed', 'true')
            await expect(page.get_by_role('heading', name='Pedreiras próximas')).to_be_visible()
            await page.wait_for_timeout(500)
            await page.screenshot(path=OUT / f'lista-{theme}.png')
            named = page.get_by_role('button', name='Pedreira Universo')
            await named.first.click()
            sheet = page.get_by_role('dialog')
            await expect(sheet.get_by_text('Xangô')).to_be_visible()
            await expect(sheet.get_by_text('entre apenas com autorização', exact=False)).to_be_visible()
            await expect(sheet.get_by_text('pedras podem cair', exact=False)).to_be_visible()
            await expect(sheet.get_by_text('O mapa não traz o nome', exact=False)).to_have_count(0)
            await page.wait_for_timeout(500)
            await page.screenshot(path=OUT / f'ficha-{theme}.png')
            await sheet.get_by_role('button', name='Fechar').click()
            await expect(sheet).to_have_count(0)
            await page.locator('ul > li button').filter(has_text='Pedreira').filter(has_not_text='Universo').first.click()
            await expect(sheet.get_by_text('O mapa não traz o nome', exact=False)).to_be_visible()
            await page.wait_for_timeout(500)
            await page.screenshot(path=OUT / f'sem-nome-{theme}.png')
            assert not errors, errors
            await context.close()
            print('PASS quarry filter and sheet', theme)
        await browser.close()

asyncio.run(main())

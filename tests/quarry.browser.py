"""Filtro Pedreira com os dados reais do app; servidor simulado e sem Google Maps.
Uso: bun run dev (porta 8080) e python3 tests/quarry.browser.py"""
import asyncio
import importlib.util
import json
from pathlib import Path
from playwright.async_api import async_playwright, expect

expect.set_options(timeout=15000)
OUT = Path('/tmp/browser/quarry')
OUT.mkdir(parents=True, exist_ok=True)


# The signed-in user and the simulated database of the other script.
spec = importlib.util.spec_from_file_location('qa', Path(__file__).with_name('qa-report-1.10.8.browser.py'))


async def favorites(browser):
    """A quarry saved without a name shows the same notice as on the map, and no route forces walking."""
    qa = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(qa)
    backend = qa.Backend()
    backend.favorites = [
        {**qa.favorite(1, 'Pedreira'), 'crossing_type': 'pedreira', 'osm_node_id': 100001281299848},
        {**qa.favorite(2, 'Pedreira Universo'), 'crossing_type': 'pedreira', 'osm_node_id': 100001291544073},
    ]
    page = await qa.new_page(browser, backend, logged=True)
    await page.goto('http://localhost:8080/favoritos', wait_until='domcontentloaded')
    sheet = page.get_by_role('dialog')
    for name, unknown in (('Pedreira', 1), ('Pedreira Universo', 0)):
        await page.get_by_role('button', name=f'Ver detalhes de {name}', exact=True).click()
        await expect(sheet.get_by_text('entre apenas com autorização', exact=False)).to_be_visible()
        await expect(sheet.get_by_text('O mapa não traz o nome deste lugar', exact=False)).to_have_count(unknown)
        assert 'travelmode' not in await sheet.get_by_role('link', name='Abrir rota no Google Maps').get_attribute('href')
        await sheet.get_by_role('button', name='Fechar').click()
        await expect(sheet).to_have_count(0)
    for link in await page.get_by_role('link', name='Rota').all():
        assert 'travelmode' not in await link.get_attribute('href')
    await page.context.close()
    print('PASS favorites keep the whole notice and do not force walking')


async def walking(browser):
    """With the GPS on, a place close by is a walk and a far one is not."""
    context = await browser.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': -23.45, 'longitude': -46.75}, permissions=['geolocation'])
    await context.add_init_script("localStorage.setItem('se.geoConsent','granted')")
    await context.route('https://maps.googleapis.com/**', lambda r: r.abort())
    await context.route('**/_serverFn/**', lambda r: r.fulfill(status=200, content_type='application/json', body=json.dumps({'result': {'area': None, 'address': None}, 'context': {}})))
    page = await context.new_page()
    await page.goto('http://localhost:8080/', wait_until='domcontentloaded')
    await page.get_by_role('button', name='Pontos de força', exact=True).first.click()
    await expect(page.get_by_text('Distâncias a partir da sua localização')).to_be_visible()
    await page.get_by_role('group', name='Distância').get_by_role('button', name='10 km').click()
    await page.get_by_role('group', name='Tipo de lugar').get_by_role('button', name='Pedreira').click()
    rows = page.locator('ul[aria-busy] > li button')
    sheet = page.get_by_role('dialog')
    for row, walk in ((rows.first, True), (rows.last, False)):  # 2,33 km and more than 3 km
        await row.click()
        href = await sheet.get_by_role('link', name='Abrir rota no Google Maps').get_attribute('href')
        assert ('travelmode=walking' in href) == walk, href
        await sheet.get_by_role('button', name='Fechar').click()
        await expect(sheet).to_have_count(0)
    await context.close()
    print('PASS walking only when the person is close')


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
            await expect(page.get_by_text('CDR Pedreira')).to_have_count(0)
            where = await page.locator('ul[aria-busy] > li').all_inner_texts()
            assert sum(' de ' in w for w in where) >= len(where) - 1, where
            print('INFO', [w.replace('\n', ' | ') for w in where])
            await named.first.click()
            assert 'travelmode' not in await page.get_by_role('dialog').get_by_role('link', name='Abrir rota no Google Maps').get_attribute('href')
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
        await favorites(browser)
        await walking(browser)
        await browser.close()

if __name__ == '__main__':
    asyncio.run(main())

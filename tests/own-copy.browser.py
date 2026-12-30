"""Busca pela cópia própria das encruzilhadas (public/crossings), no app real com o servidor simulado.
Uso: bun run dev (porta 8080) e python3 tests/own-copy.browser.py"""
import asyncio
import json
import re
from playwright.async_api import async_playwright, expect

expect.set_options(timeout=15000)
APP = 'http://localhost:8080'
LIVE = {'id': 1, 'lat': -21.2, 'lng': -49.95, 'type': 't', 'degree': 3, 'streets': ['Rua ao Vivo', 'Rua do Servidor'], 'distanceMeters': 10}


async def visit(browser, lat, lng, broken=False):
    context = await browser.new_context(viewport={'width': 390, 'height': 844})
    await context.add_init_script("localStorage.setItem('se.geoConsent','denied')")
    await context.route('https://maps.googleapis.com/**', lambda r: r.abort())
    calls = {'search': 0, 'files': 0, 'errors': []}

    async def server(route):
        value = {'lat': lat, 'lng': lng, 'formatted': 'Lugar', 'municipality': None}
        if route.request.method == 'POST':
            calls['search'] += 1
            value = {'ok': True, 'crossings': [{**LIVE, 'lat': lat, 'lng': lng}], 'source': 'overpass'}
        await route.fulfill(status=200, content_type='application/json', body=json.dumps({'result': value, 'context': {}}))

    async def file(route):
        calls['files'] += 1
        await (route.abort() if broken else route.continue_())

    await context.route('**/_serverFn/**', server)
    await context.route('**/crossings/*.json', file)
    page = await context.new_page()
    page.on('pageerror', lambda e: calls['errors'].append(str(e)))
    await page.goto(f'{APP}/?lat={lat}&lng={lng}', wait_until='domcontentloaded')
    return context, page, calls


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)

        context, page, calls = await visit(browser, -23.5614, -46.6559)
        rows = page.locator('ul[aria-busy] > li')
        await expect(page.get_by_text('Avenida Paulista', exact=False).first).to_be_visible()
        assert calls['search'] == 0 and calls['files'] > 0, calls
        print('PASS São Paulo opens from the copy, without the server')
        wide = await rows.count()
        await page.get_by_role('button', name=re.compile('^Filtros')).first.click()
        counts = {}
        for name in ('500 m', '5 km', '1 km'):
            await page.get_by_role('button', name=re.compile(f'{name}$')).first.click()
            await expect(page.locator('ul[aria-busy="false"]')).to_have_count(1)
            await page.wait_for_timeout(400)
            counts[name] = await rows.count()
        assert min(counts.values()) > 0 and wide > 0 and calls['search'] == 0, (counts, calls)
        assert not calls['errors'], calls
        print('PASS 500 m, 5 km and 1 km come from the copy too', counts)
        await context.close()

        for name, args in (('region without a copy', (-21.2, -49.95)), ('file that fails', (-23.5614, -46.6559, True))):
            context, page, calls = await visit(browser, *args)
            await expect(page.get_by_text('Rua ao Vivo', exact=False).first).to_be_visible()
            assert calls['search'] >= 1 and not calls['errors'], calls
            print('PASS', name, 'asks the server')
            await context.close()
        await browser.close()

asyncio.run(main())

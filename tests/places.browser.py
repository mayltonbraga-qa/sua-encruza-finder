"""Pontos de força no app real, com arquivos de lugares, servidor, banco e Google Maps simulados.
Uso: bun run dev (porta 8080) e python3 tests/places.browser.py"""
import asyncio
import json
import re
from pathlib import Path
from urllib.parse import unquote
from playwright.async_api import async_playwright, expect

expect.set_options(timeout=15000)
APP = 'http://localhost:8080'
OUT = Path('/tmp/browser/places')
OUT.mkdir(parents=True, exist_ok=True)
DB = next(l.split('=', 1)[1].strip().strip('"') for l in Path('.env').read_text().splitlines() if l.startswith('VITE_SUPABASE_URL')).rstrip('/')
W = 100_000_000_000_000
PLACES = [
    (W + 1, 'mata', 'Floresta da Tijuca', 430, {}), (2, 'mina', None, 600, {}), (W + 3, 'lago', 'Lagoa Rodrigo de Freitas', 620, {}),
    (4, 'cachoeira', 'Cachoeira dos Primatas', 991, {}), (5, 'cachoeira', None, 1622, {}), (W + 6, 'praia', 'Praia do Leblon', 2334, {}),
    (W + 7, 'cemiterio', 'Cemitério de São João Batista', 3371, {'hours': 'Mo-Su 07:00-17:00'}), (8, 'cachoeira', 'Cachoeira Longe', 9000, {}),
]
KINDS = ['cachoeira', 'praia', 'mina', 'mata', 'lago', 'rio', 'mangue', 'cemiterio', 'pedreira']
# the file of the square -44,-23 to -43,-22, as scripts/build-places.py writes it. It rounds to about 11 m.
TILE = json.dumps({'v': 'x', 'p': [[i, KINDS.index(k), n or 0, x.get('hours', 0), [[7770, round((-22.966 + d / 111195 + 23) * 10000)]]] for i, k, n, d, x in PLACES]})
FAKE_MAPS = '''
window.markers = new Set(); window.pins = () => [...window.markers].filter(m => m.o.map === window.map); window.zooms = [];
class M { constructor(el, o) { this.o = o; this.z = o.zoom; this.on = {}; window.map = this; window.zooms.push(o.zoom); } setCenter() {} getCenter() { return null; } getZoom() { return this.z; } setZoom(z) { window.zooms.push(z); if (z !== this.z) { this.z = z; this.on.zoom_changed?.(); } } setOptions() {} panTo() {} addListener(n, f) { this.on[n] = f; } }
class K { constructor(o) { this.o = o; window.markers.add(this); } setMap(m) { if (!m) window.markers.delete(this); } setIcon(i) { this.o.icon = i; } setZIndex() {} setPosition() {} addListener(n, f) { this.click = f; } }
window.google = { maps: { Map: M, Marker: K, Size: class { constructor(w, h) { this.w = w; } }, Point: class {}, SymbolPath: { CIRCLE: 0 }, ControlPosition: { RIGHT_CENTER: 1 }, event: { trigger() {} } } };
window.__initSuaEncruzaMap();
'''


class Backend:
    def __init__(self):
        self.fail = False
        self.bodies = []
        self.files = []

    async def file(self, route):
        name = route.request.url.split('/')[-1]
        self.files.append(name)
        if self.fail:
            await route.fulfill(status=503, body='x')
        elif name == '-44_-23.json':
            await route.fulfill(status=200, content_type='application/json', body=TILE)
        else:
            await route.fulfill(status=404, body='')

    async def rpc(self, route):
        body = route.request.post_data or ''
        radius = re.search(r'\b(500|1000|5000|10000|20000)\b', body)
        if route.request.method != 'POST':
            value = {'lat': None, 'lng': None, 'address': 'Rua A, 1', 'area': 'Jardim Botânico, Rio de Janeiro', 'municipality': None}
        else:
            r = int(radius[1])
            self.bodies.append(r)
            value = {'ok': True, 'source': 'overpass', 'crossings': [{'id': 1000, 'lat': -22.966, 'lng': -43.223, 'type': 'cruz', 'degree': 4, 'streets': ['Rua A', 'Rua B'], 'distanceMeters': 5, 'traffic': 'baixa', 'isolated': True}]}
        await route.fulfill(status=200, content_type='application/json', body=json.dumps({'result': value, 'context': {}}))


async def new_page(browser, b, **opts):
    context = await browser.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, **opts)
    await context.add_init_script("if(location.origin==='%s')localStorage.setItem('se.geoConsent','denied')" % APP)
    await context.route('https://maps.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/javascript', body=FAKE_MAPS))
    await context.route('https://fonts.googleapis.com/**', lambda r: r.abort())
    await context.route('https://www.google.com/**', lambda r: r.fulfill(status=200, content_type='text/html', body=''))
    await context.route('**/api/interpreter', lambda r: r.fulfill(status=503, body='x'))
    # No copy of the region here: the answers come from the simulated server.
    await context.route('**/crossings/*.json', lambda r: r.abort())
    await context.route('**/_serverFn/**', b.rpc)
    await context.route('**/places/*.json', b.file)
    await context.route(DB + '/**', lambda r: r.fulfill(status=200, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}, content_type='application/json', body='[]'))
    page = await context.new_page()
    page.problems = []
    page.on('pageerror', lambda e: page.problems.append(str(e)))
    await page.goto(f'{APP}/?lat=-22.966&lng=-43.223', wait_until='domcontentloaded')
    await expect(page.get_by_text('1 ponto', exact=True)).to_be_visible()
    await expect(page.get_by_role('status', name='Preparando o mapa', exact=True)).to_have_count(0)
    return page


async def journey(browser):
    b = Backend()
    page = await new_page(browser, b)
    button = lambda n: page.get_by_role('button', name=n, exact=True)
    await expect(button('Encruzilhadas')).to_have_attribute('aria-pressed', 'true')
    assert set(b.bodies) == {1000} and not b.files, (b.bodies, b.files)
    print('PASS opens on Encruzilhadas and does not ask for places')
    await button('Pontos de força').click()
    await expect(page.get_by_text('7 lugares', exact=True)).to_be_visible()
    # no crossing left: the user marker, one circle for the 5 nearest places and another for the last 2
    titles = await page.evaluate("window.pins().filter(m => m.o.zIndex !== 999).map(m => m.o.title)")
    assert titles == ['5 lugares, toque para aproximar', '2 lugares, toque para aproximar'], titles
    icons = await page.evaluate("window.pins().map(m => m.o.icon.url).filter(Boolean)")
    assert len(icons) == 2 and all('<svg' in unquote(i) for i in icons) and '>5</text>' in unquote(icons[0])
    assert (await page.evaluate('window.zooms')).pop() == 12
    print('PASS places on the list and on the map, zoomed out')
    await page.evaluate("window.pins().find(m => m.o.title?.startsWith('5 lugares')).click()")
    await page.wait_for_function("window.pins().filter(m => m.o.title && m.o.zIndex !== 999).length > 3")
    assert await page.evaluate('window.map.z') > 12
    print('PASS touching a circle comes closer and shows its places')
    text = await page.locator('section', has=button('Pontos de força')).inner_text()
    assert 'sem nome' not in text.lower(), text
    await expect(page.get_by_role('button', name='Mina de água 600 m')).to_be_visible()
    assert text.count('600 m') == 1, text
    print('PASS a place without a name has its kind as title and the distance on the right')
    await page.wait_for_timeout(300)
    await page.screenshot(path=OUT / 'todos.png', full_page=True)

    await button('Cachoeira').click()
    await expect(page.get_by_role('heading', name='Cachoeiras próximas')).to_be_visible()
    await expect(page.get_by_text('2 lugares', exact=True)).to_be_visible()
    await page.wait_for_function('window.pins().length === 3')
    await button('10 km').click()
    await expect(page.get_by_text('3 lugares', exact=True)).to_be_visible()
    asked = len(b.files)
    await button('5 km').click()
    await expect(page.get_by_text('2 lugares', exact=True)).to_be_visible()
    await page.wait_for_timeout(300)
    assert len(b.files) == asked, 'a smaller radius loaded files again'
    print('PASS kind filter and distances; a smaller one comes from the list')
    await button('Mangue').click()
    await expect(page.get_by_text('Nenhum mangue registrado em até 5 km. Aumente a distância para procurar mais longe.')).to_be_visible()
    print('PASS empty kind explains what to do')

    sheet = page.get_by_role('dialog')
    await button('Todos').click()
    await page.get_by_role('button', name='Cachoeira dos Primatas').click()
    await expect(sheet.get_by_text('Oxum')).to_be_visible()
    await expect(sheet.get_by_text('Pode variar conforme a tradição.')).to_be_visible()
    await expect(sheet.get_by_text('Deixe a oferenda fora da água e da margem.')).to_be_visible()
    await expect(sheet.get_by_text('Movimento estimado')).to_have_count(0)
    await expect(sheet.get_by_text('Comentários (0)')).to_be_visible()
    await page.wait_for_timeout(500)
    await page.screenshot(path=OUT / 'cachoeira.png')
    await sheet.get_by_role('button', name='Fechar').click()
    await expect(sheet).to_have_count(0)
    print('PASS waterfall sheet')

    await page.get_by_role('button', name='Cemitério de São João Batista').click()
    await expect(sheet.get_by_text('Isso não quer dizer que oferendas sejam permitidas nele.', exact=False)).to_be_visible()
    await expect(sheet.get_by_role('heading', name='Antes de ir ao cemitério')).to_be_visible()
    await expect(sheet.get_by_text('seg a dom, 07:00 às 17:00', exact=False)).to_be_visible()
    text = await sheet.inner_text()
    assert not re.search(r'água|margem|decompõe|área particular', text), text
    route = await sheet.get_by_role('link', name='Abrir rota no Google Maps').get_attribute('href')
    assert 'walking' not in route, route
    await page.wait_for_timeout(500)
    await page.screenshot(path=OUT / 'cemiterio.png')
    await sheet.get_by_role('button', name='Fechar').click()
    await expect(sheet).to_have_count(0)
    print('PASS cemetery has its own text and no nature care')

    # another tab and back
    await button('Praia').click()
    asked = len(b.files)
    await page.get_by_role('link', name='Favoritos').click()
    await expect(page.get_by_text('Entre para salvar favoritos')).to_be_visible()
    await page.get_by_role('link', name='Mapa').click()
    await expect(page.get_by_text('1 lugar', exact=True)).to_be_visible()
    await expect(button('Praia')).to_have_attribute('aria-pressed', 'true')
    await page.wait_for_timeout(300)
    assert len(b.files) == asked, 'searched again'
    print('PASS comes back from Favoritos with the filter and without a new search')

    # the file is already here: a wider distance works even without internet
    b.fail = True
    await button('20 km').click()
    await expect(page.get_by_text('Não foi possível', exact=False)).to_have_count(0)
    await expect(page.get_by_role('button', name='Praia do Leblon')).to_be_visible()
    print('PASS a wider distance uses the file already loaded')
    await button('Encruzilhadas').click()
    await expect(page.get_by_text('1 ponto', exact=True)).to_be_visible()
    size = await page.evaluate('window.pins().length')
    assert size == 2, size
    assert not page.problems, page.problems
    print('PASS back to the crossings')
    await page.context.close()


async def back_button(browser):
    page = await new_page(browser, Backend())
    button = lambda n: page.get_by_role('button', name=n, exact=True)
    sheet = page.get_by_role('dialog')
    address = page.url
    # a crossing
    await page.locator('li button').first.click()
    await expect(sheet).to_be_visible()
    await page.go_back()
    await expect(sheet).to_have_count(0)
    assert page.url == address, page.url
    # a place, far down the list: the list stays where it was
    await button('Pontos de força').click()
    item = page.get_by_role('button', name='Cemitério de São João Batista')
    await item.scroll_into_view_if_needed()
    await page.wait_for_timeout(300)
    top = await page.evaluate('scrollY')
    entries = await page.evaluate('history.length')
    for close in ('back', 'x', 'back', 'x'):
        await item.click()
        await expect(sheet).to_be_visible()
        await (page.go_back() if close == 'back' else sheet.get_by_role('button', name='Fechar').click())
        await expect(sheet).to_have_count(0)
        await page.wait_for_timeout(400)
        assert page.url == address and await page.evaluate('scrollY') == top, (close, page.url, top, await page.evaluate('scrollY'))
    assert await page.evaluate('history.length') <= entries + 1, 'closing leaves entries behind'
    await expect(page.get_by_text('7 lugares', exact=True)).to_be_visible()
    print('PASS voltar closes the sheet and stays on the map, where it was')

    # reload: same mode, kind and distance
    await button('10 km').click()
    await button('Cachoeira').click()
    await page.reload()
    await expect(button('Pontos de força')).to_have_attribute('aria-pressed', 'true')
    await expect(button('Cachoeira')).to_have_attribute('aria-pressed', 'true')
    await expect(page.get_by_text('3 lugares', exact=True)).to_be_visible()
    print('PASS a reload keeps the choices')

    # after closing, voltar works as usual
    await page.get_by_role('link', name='Favoritos').click()
    await expect(page.get_by_text('Entre para salvar favoritos')).to_be_visible()
    await page.go_back()
    await expect(button('Pontos de força')).to_be_visible()
    assert not page.problems, page.problems
    print('PASS voltar between the tabs')
    # signing in from a sheet and giving up
    await page.get_by_role('button', name='Cachoeira dos Primatas').click()
    await sheet.get_by_role('button', name='Favoritar').click()
    await page.get_by_role('button', name='Entrar', exact=True).click()
    await expect(page).to_have_url(re.compile('/auth'))
    await page.go_back()
    await expect(button('Pontos de força')).to_be_visible()
    assert not page.problems, page.problems
    print('PASS voltar from the login goes to the map')
    await page.context.close()


async def origin(browser):
    """Without GPS: a city is one single point, and the screen says distances start there."""
    page = await new_page(browser, Backend())
    seen = []
    for how in ('button', 'typed', 'other spelling', 'reload', 'reload', 'reload'):
        if how == 'reload':
            await page.reload()
        else:
            await page.evaluate("localStorage.removeItem('se.lastCenter')")
            await page.goto(APP, wait_until='domcontentloaded')
            await expect(page.get_by_text('Onde você está?')).to_be_visible()
            await expect(page.get_by_role('status', name='Preparando o mapa', exact=True)).to_have_count(0)
            if how == 'button':
                await page.get_by_role('button', name='São Paulo', exact=True).click()
            else:
                box = page.get_by_role('textbox', name='Buscar endereço ou bairro')
                await box.fill('São Paulo' if how == 'typed' else 'sao paulo - sp')
                await box.press('Enter')
        await expect(page.get_by_text('Distâncias a partir de São Paulo, SP (busca)')).to_be_visible()
        await page.wait_for_function('window.pins?.().some(m => m.o.zIndex === 999)')
        start = await page.evaluate('window.pins().filter(m => m.o.zIndex === 999).map(m => [m.o.position, m.o.icon.fillColor, m.o.title])[0]')
        seen.append(json.dumps(start))
        if how == 'typed':
            await page.wait_for_timeout(600)
            await page.screenshot(path=OUT / 'origem.png')
    assert len(set(seen)) == 1, seen
    assert '#2563EB' not in seen[0] and '-23.5505' in seen[0], seen[0]
    print('PASS a city starts at the same point however it is chosen, and after 3 reloads, without a blue dot')
    await page.context.close()

    # with GPS: blue dot
    context = await browser.new_context(viewport={'width': 390, 'height': 844}, geolocation={'latitude': -22.966, 'longitude': -43.223}, permissions=['geolocation'])
    await context.add_init_script("localStorage.setItem('se.geoConsent','granted')")
    b = Backend()
    await context.route('https://maps.googleapis.com/**', lambda r: r.fulfill(status=200, content_type='text/javascript', body=FAKE_MAPS))
    await context.route('**/crossings/*.json', lambda r: r.abort())
    await context.route('**/_serverFn/**', b.rpc)
    await context.route(DB + '/**', lambda r: r.fulfill(status=200, content_type='application/json', body='[]'))
    page = await context.new_page()
    await page.goto(APP, wait_until='domcontentloaded')
    await expect(page.get_by_text('Distâncias a partir da sua localização')).to_be_visible()
    await page.wait_for_function("window.pins?.().some(m => m.o.icon.fillColor === '#2563EB' && m.o.title === 'Sua localização')")
    print('PASS the blue dot is only for the GPS position')
    await context.close()


async def slow_map(browser):
    """Google Maps arrives after the mode and the distance were chosen."""
    context = await browser.new_context(viewport={'width': 390, 'height': 844})
    await context.add_init_script("localStorage.setItem('se.geoConsent','denied')")
    b = Backend()
    arrived = asyncio.Event()

    async def late(route):
        await arrived.wait()
        await route.fulfill(status=200, content_type='text/javascript', body=FAKE_MAPS)
    await context.route('https://maps.googleapis.com/**', late)
    await context.route('**/crossings/*.json', lambda r: r.abort())
    await context.route('**/_serverFn/**', b.rpc)
    await context.route('**/places/*.json', b.file)
    await context.route(DB + '/**', lambda r: r.fulfill(status=200, content_type='application/json', body='[]'))
    page = await context.new_page()
    await page.goto(f'{APP}/?lat=-22.966&lng=-43.223', wait_until='domcontentloaded')
    await expect(page.get_by_text('1 ponto', exact=True)).to_be_visible()
    await expect(page.get_by_role('status', name='Preparando o mapa', exact=True)).to_have_count(0)
    await page.get_by_role('button', name='Pontos de força', exact=True).click()
    await expect(page.get_by_text('7 lugares', exact=True)).to_be_visible()
    arrived.set()
    await page.wait_for_function('window.pins?.().length > 1')
    await page.wait_for_timeout(300)
    titles = await page.evaluate('window.pins().filter(m => m.o.zIndex !== 999).map(m => m.o.title)')
    assert titles == ['5 lugares, toque para aproximar', '2 lugares, toque para aproximar'], titles
    assert await page.evaluate('window.pins().find(m => m.o.zIndex === 999).o.clickable') is False, 'the starting point takes the tap meant for a circle'
    print('PASS circles also appear when the map arrives late')
    await context.close()


async def hidden_filter(browser):
    page = await new_page(browser, Backend())
    button = lambda n: page.get_by_role('button', name=n, exact=True)
    await button('Pontos de força').click()
    await expect(page.get_by_text('7 lugares', exact=True)).to_be_visible()
    await button('Mangue').click()
    await expect(page.get_by_text('Há 7 lugares de outros tipos', exact=True)).to_be_visible()
    await button('Encruzilhadas').click()
    await button('Pontos de força').click()
    await expect(button('Mangue')).to_be_in_viewport(ratio=1)
    print('PASS the active filter is on screen when the tab opens again')
    await page.reload()
    await expect(button('Mangue')).to_have_attribute('aria-pressed', 'true')
    await expect(button('Mangue')).to_be_in_viewport(ratio=1)
    await expect(page.get_by_text('Há 7 lugares de outros tipos', exact=True)).to_be_visible()
    await page.wait_for_timeout(300)
    await page.screenshot(path=OUT / 'filtro-ativo.png', full_page=True)
    print('PASS and after a reload')
    await button('Ver todos').click()
    await expect(page.get_by_text('7 lugares', exact=True)).to_be_visible()
    await expect(button('Todos')).to_have_attribute('aria-pressed', 'true')
    await expect(button('Todos')).to_be_in_viewport(ratio=1)
    assert not page.problems, page.problems
    print('PASS "Ver todos" clears the filter')
    await page.context.close()


async def failure(browser):
    b = Backend()
    b.fail = True
    page = await new_page(browser, b)
    await page.get_by_role('button', name='Pontos de força', exact=True).click()
    await expect(page.get_by_text('Não foi possível carregar os pontos de força.', exact=False)).to_be_visible()
    b.fail = False
    await page.get_by_role('button', name='Tentar novamente').click()
    await expect(page.get_by_text('7 lugares', exact=True)).to_be_visible()
    await expect(page.get_by_text('Não foi possível', exact=False)).to_have_count(0)
    print('PASS a failure says so and can be retried')
    await page.context.close()


async def dark(browser):
    page = await new_page(browser, Backend(), color_scheme='dark')
    await page.get_by_role('button', name='Pontos de força', exact=True).click()
    await expect(page.get_by_text('7 lugares', exact=True)).to_be_visible()
    await page.wait_for_timeout(300)
    await page.screenshot(path=OUT / 'escuro.png', full_page=True)
    assert not page.problems, page.problems
    await page.context.close()


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch()
        await asyncio.gather(journey(browser), back_button(browser), origin(browser), slow_map(browser), hidden_filter(browser), failure(browser), dark(browser))
        await browser.close()
    print('ALL PASSED')

asyncio.run(main())

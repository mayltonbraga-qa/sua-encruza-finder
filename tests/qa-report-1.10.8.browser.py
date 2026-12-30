"""Itens do relatório de QA de 2026-12-24, no app real com servidor, login e banco simulados.
Uso: bun run dev (porta 8080) e python3 tests/qa-report-1.10.8.browser.py"""
import asyncio
import json
import re
import time
from pathlib import Path
from playwright.async_api import async_playwright, expect

expect.set_options(timeout=15000)
APP = 'http://localhost:8080'
OUT = Path('/tmp/browser/qa-1.10.8')
OUT.mkdir(parents=True, exist_ok=True)
DB = next(l.split('=', 1)[1].strip().strip('"') for l in Path('.env').read_text().splitlines() if l.startswith('VITE_SUPABASE_URL')).rstrip('/')
REF = DB.split('//')[1].split('.')[0]
UID = '11111111-1111-4111-8111-111111111111'
USER = {'id': UID, 'aud': 'authenticated', 'role': 'authenticated', 'email': 'teste@example.com', 'user_metadata': {}, 'app_metadata': {}, 'created_at': '2026-01-01T00:00:00Z'}
SESSION = {'access_token': 'a.b.c', 'refresh_token': 'r', 'token_type': 'bearer', 'expires_in': 36000, 'expires_at': int(time.time()) + 36000, 'user': USER}
KINDS = [('t', 3), ('cruz', 4), ('multipla', 5)]


def crossings(n):
    return [{'id': 1000 + i, 'lat': -23.5575 + i * 0.00002, 'lng': -46.66, 'type': KINDS[i % 3][0], 'degree': KINDS[i % 3][1],
             'streets': [f'Rua A{i}', f'Rua B{i}'], 'distanceMeters': i * 2.2, 'traffic': 'baixa' if i % 2 else 'alta', 'isolated': bool(i % 2)} for i in range(n)]


def favorite(i, name):
    return {'id': f'00000000-0000-4000-8000-00000000000{i}', 'user_id': UID, 'osm_node_id': 1000 + i, 'name': name, 'address': 'Centro, São Paulo', 'crossing_type': 't',
            'latitude': -23.5575, 'longitude': -46.66, 'note': None, 'created_at': f'2026-12-2{i}T12:00:00+00:00'}


class Backend:
    def __init__(self):
        self.mode = 'ok'
        self.searches = []
        self.geocodes = 0
        self.count = 60
        self.favorites = [favorite(3, 'Rua Leopoldo Couto de Magalhães Júnior × Avenida Presidente Juscelino Kubitschek'), favorite(2, 'Rua Dois × Rua X'), favorite(1, 'Rua Um × Rua X')]
        self.ratings = []

    async def rpc(self, route):
        body = route.request.post_data or ''
        if route.request.method == 'POST':
            self.searches.append(body)
            if self.mode == 'hang':
                await asyncio.sleep(40)
            value = {'ok': False, 'reason': 'Overpass fora'} if self.mode == 'fail' else {'ok': True, 'crossings': crossings(self.count), 'source': 'overpass'}
        else:
            self.geocodes += 1
            value = {'lat': None, 'lng': None, 'address': 'Rua A, 1', 'area': 'Centro, São Paulo', 'municipality': None}
        try:
            await route.fulfill(status=200, content_type='application/json', body=json.dumps({'result': value, 'context': {}}))
        except Exception:
            pass  # the page moved on

    async def database(self, route):
        req = route.request
        path = req.url[len(DB):]
        method = req.method
        single = 'vnd.pgrst.object' in (req.headers.get('accept') or '')
        cors = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'}

        async def reply(value, status=200):
            await route.fulfill(status=status, headers=cors, content_type='application/json', body=json.dumps(value))
        if method == 'OPTIONS':
            return await reply({})
        if path.startswith('/auth/v1/token'):
            return await reply(SESSION)
        if path.startswith('/auth/v1/user'):
            return await reply(USER if 'a.b.c' in (req.headers.get('authorization') or '') else {'msg': 'no'}, 200 if 'a.b.c' in (req.headers.get('authorization') or '') else 401)
        if 'get_public_ratings' in path:
            return await reply([{k: r[k] for k in ('id', 'rating', 'comment', 'created_at')} for r in self.ratings])
        table = 'favorites' if '/favorites' in path else 'ratings' if '/ratings' in path else None
        if not table:
            return await reply([])
        rows = getattr(self, table)
        if method == 'POST':
            data = json.loads(req.post_data)
            row = {'id': f'new-{len(rows)}-{time.time()}', 'created_at': '2026-12-24T12:00:00+00:00', 'hidden': False, **(data[0] if isinstance(data, list) else data)}
            rows.append(row)
            rows.sort(key=lambda r: r['created_at'], reverse=True)
            return await reply(row if single else [row], 201)
        ident = re.search(r'[?&]id=eq\.([^&]+)', path)
        node = re.search(r'osm_node_id=eq\.(\d+)', path)
        found = [r for r in rows if (not ident or r['id'] == ident[1]) and (not node or r['osm_node_id'] == int(node[1]))]
        if method == 'DELETE':
            setattr(self, table, [r for r in rows if r not in found])
        await reply((found[0] if found else None) if single else found)


async def new_page(browser, backend, logged=False, **opts):
    context = await browser.new_context(viewport={'width': 390, 'height': 844}, **opts)
    seed = f"localStorage.setItem('sb-{REF}-auth-token', {json.dumps(json.dumps(SESSION))});" if logged else ''
    await context.add_init_script("if(location.origin==='%s'){localStorage.setItem('se.geoConsent','denied');%s}" % (APP, seed))
    await context.route('https://maps.googleapis.com/**', lambda r: r.abort())
    await context.route('https://fonts.googleapis.com/**', lambda r: r.abort())
    await context.route('https://www.google.com/**', lambda r: r.fulfill(status=200, content_type='text/html', body=''))
    await context.route('**/api/interpreter', lambda r: r.fulfill(status=503, body='x'))
    # No copy of the region here: the answers come from the simulated server.
    await context.route('**/crossings/*.json', lambda r: r.abort())
    await context.route('**/_serverFn/**', backend.rpc)
    await context.route(DB + '/**', backend.database)
    page = await context.new_page()
    page.problems = []
    page.on('pageerror', lambda e: page.problems.append(str(e)))
    page.on('console', lambda m: page.problems.append(m.text) if 'Missing `Description`' in m.text or 'aria-describedby' in m.text else None)
    return page


async def open_map(page):
    await page.goto(f'{APP}/?lat=-23.5575&lng=-46.66', wait_until='domcontentloaded')
    await expect(page.get_by_text('60 pontos', exact=True)).to_be_visible()
    await expect(page.get_by_role('status', name='Preparando o mapa', exact=True)).to_have_count(0)


async def radius_and_filters(browser):
    b = Backend()
    page = await new_page(browser, b)
    await open_map(page)
    await page.wait_for_timeout(500)
    print(f'INFO opening a saved search: {len(b.searches)} searches, {b.geocodes} geocoder calls')
    assert len(b.searches) == 1, 'the same search ran twice'
    button = lambda n: page.get_by_role('button', name=n, exact=True)
    await button('Filtros').click()
    await expect(button('1 km')).to_have_attribute('aria-pressed', 'true')
    await expect(button('Limpar')).to_have_count(0)
    # 2: failure when changing the radius
    b.mode = 'fail'
    await button('5 km').click()
    await expect(page.get_by_text('Não foi possível buscar em até 5 km agora. Mantivemos os resultados de 1 km.')).to_be_visible()
    await expect(page.get_by_text('60 pontos', exact=True)).to_be_visible()
    await expect(button('1 km')).to_have_attribute('aria-pressed', 'true')
    await page.screenshot(path=OUT / 'raio-falhou.png')
    print('PASS 2: failed radius change keeps the list and the selector tells the truth')
    b.mode = 'ok'
    await button('Tentar novamente').click()
    await expect(button('5 km')).to_have_attribute('aria-pressed', 'true')
    assert '5000' in b.searches[-1], b.searches[-1]
    print('PASS 2: retry asks for the radius that failed')
    # 1: hanging source answers within 15 s, results stay
    await button('1 km').click()
    await expect(button('Procurar Encruza')).to_be_enabled()
    # v1.10.9: 500 m comes from the 1 km on screen, even with the source down
    b.mode = 'fail'
    asked = len(b.searches)
    await button('500 m').click()
    await expect(button('500 m')).to_have_attribute('aria-pressed', 'true')
    await expect(page.get_by_text('60 pontos', exact=True)).to_be_visible(timeout=1000)
    await page.wait_for_timeout(300)
    assert len(b.searches) == asked, 'asked the server'
    await expect(page.get_by_text('Não foi possível buscar', exact=False)).to_have_count(0)
    print('PASS 500 m from the loaded 1 km, no server needed')
    b.mode = 'hang'
    await page.evaluate("Object.keys(localStorage).filter(k => k.startsWith('se.crossings.')).forEach(k => localStorage.removeItem(k))")
    start = time.time()
    await button('5 km').click()
    await expect(page.get_by_text('Atualizando…', exact=True)).to_be_visible()
    await expect(page.get_by_role('button', name='Rua A1 × Rua B1')).to_be_visible()
    await expect(page.get_by_text('Não foi possível buscar em até 5 km agora.', exact=False)).to_be_visible(timeout=16000)
    assert time.time() - start < 15, time.time() - start
    print(f'PASS 1: hanging source reported after {time.time() - start:.1f} s with the list on screen')
    b.mode = 'ok'
    await button('1 km').click()
    await expect(button('Procurar Encruza')).to_be_enabled()
    # 5: Limpar
    await page.get_by_label('Apenas locais com pouca movimentação').check()
    await expect(page.get_by_text('30 de 60 pontos')).to_be_visible()
    await expect(button('Limpar')).to_be_visible()
    await page.get_by_role('button', name=re.compile(r'^Cruz \(')).click()
    # 10 + 3: other tab and back
    searches = len(b.searches)
    await page.get_by_role('link', name='Favoritos').click()
    await expect(page.get_by_text('Entre para salvar favoritos')).to_be_visible()
    start = time.time()
    await page.get_by_role('link', name='Mapa').click()
    await expect(page.get_by_text('10 de 60 pontos')).to_be_visible(timeout=1000)
    print(f'PASS 3 + 10: back on the map in {time.time() - start:.2f} s with filters kept')
    await page.wait_for_timeout(300)
    assert len(b.searches) == searches, 'searched again'
    await button('Filtros').click()
    await button('5 km').click()
    await expect(page.locator('button[aria-label=Filtros]')).to_contain_text('3')
    await button('Limpar').click()
    await expect(page.get_by_text('60 pontos', exact=True)).to_be_visible()
    await expect(button('1 km')).to_have_attribute('aria-pressed', 'true')
    await expect(page.get_by_label('Apenas locais com pouca movimentação')).not_to_be_checked()
    await expect(button('Limpar')).to_have_count(0)
    print('PASS 5: Limpar clears type, movement and radius')
    # 3: a reload shows the stored list while the server is slow
    b.mode = 'hang'
    await page.goto(f'{APP}/?lat=-23.5575&lng=-46.66', wait_until='domcontentloaded')
    await expect(page.get_by_text('Atualizando…', exact=True)).to_be_visible(timeout=5000)
    await expect(page.get_by_role('button', name='Rua A1 × Rua B1')).to_be_visible(timeout=1000)
    print('PASS 3: stored results appear before the server answers')
    assert not page.problems, page.problems
    await page.context.close()


async def visitor(browser):
    b = Backend()
    page = await new_page(browser, b)
    await open_map(page)
    await page.get_by_role('button', name='Rua A1 × Rua B1').click()
    sheet = page.get_by_role('dialog')
    await expect(sheet.get_by_role('button', name='Fechar')).to_be_visible()
    # 8: login from the toast
    await sheet.get_by_role('button', name='Favoritar').click()
    toast = page.locator('[data-sonner-toast]').filter(has_text='Entre para salvar favoritos')
    await page.wait_for_timeout(500)
    await page.screenshot(path=OUT / 'aviso-entrar.png')
    await toast.get_by_role('button', name='Entrar').click()
    await expect(page).to_have_url(re.compile('/auth$'))
    await page.get_by_role('button', name='Voltar ao mapa').click()
    await expect(sheet.get_by_text('Rua A1 × Rua B1')).to_be_visible()
    print('PASS 8: toast leads to the login and back to the crossing')
    # 7: draft
    await sheet.get_by_text('Comentários (0)').click()
    await sheet.get_by_role('radio', name='4 estrelas').click()
    await sheet.get_by_placeholder('Comentário opcional', exact=False).fill('Rascunho & <b>')
    await sheet.get_by_role('button', name='Entrar para avaliar').click()
    await page.get_by_role('button', name='Voltar ao mapa').click()
    field = sheet.get_by_placeholder('Comentário opcional', exact=False)
    await expect(field).to_have_value('Rascunho & <b>')
    await sheet.get_by_role('button', name='Entrar para avaliar').click()
    await page.locator('input[type=email]').fill('teste@example.com')
    await page.locator('input[type=password]').fill('segredo1')
    await page.locator('form button[type=submit]').click()
    await expect(page).to_have_url(re.compile('8080/$'))
    await expect(field).to_have_value('Rascunho & <b>')
    await expect(sheet.get_by_role('radio', name='4 estrelas')).to_have_attribute('aria-checked', 'true')
    print('PASS 7: draft and crossing survive the password login')
    # Google login reloads the app at "/"
    await page.evaluate("s => sessionStorage.setItem('se.loginReturn', s)", json.dumps({'at': int(time.time() * 1000), 'value': {'crossing': crossings(2)[1], 'center': {'lat': -23.5575, 'lng': -46.66}}}))
    await page.goto(APP + '/', wait_until='domcontentloaded')
    await expect(field).to_have_value('Rascunho & <b>')
    print('PASS 7: ...and a full page reload (Google login)')
    # rating: send, remove, undo
    await sheet.get_by_role('button', name='Enviar').click()
    await expect(sheet.get_by_text('Comentários (1)')).to_be_visible()
    await sheet.get_by_role('button', name='Remover').click()
    await expect(sheet.get_by_text('Comentários (0)')).to_be_visible()
    await page.locator('[data-sonner-toast]').filter(has_text='Avaliação removida').get_by_role('button', name='Desfazer').click()
    await expect(sheet.get_by_text('Comentários (1)')).to_be_visible()
    await expect(field).to_have_value('Rascunho & <b>')
    assert len(b.ratings) == 1 and b.ratings[0]['rating'] == 4
    print('PASS 4: removed review restored, sheet still open')
    assert not page.problems, page.problems
    await page.context.close()


async def favorites(browser):
    b = Backend()
    page = await new_page(browser, b, logged=True, color_scheme='dark')
    await page.goto(APP + '/favoritos', wait_until='domcontentloaded')
    first = page.get_by_role('button', name=re.compile('Ver detalhes de Rua Leopoldo'))
    await expect(first).to_be_visible()
    await page.screenshot(path=OUT / 'favoritos.png')
    await first.click()
    sheet = page.get_by_role('dialog')
    await expect(sheet.get_by_text('Movimento estimado')).to_be_visible()
    await expect(sheet.get_by_text('Distância')).to_have_count(0)
    await sheet.get_by_role('button', name='Fechar').click()
    await page.evaluate("localStorage.setItem('se.lastCenter','{\"lat\":-23.56,\"lng\":-46.66}')")
    await first.click()
    await expect(sheet.get_by_text('285 m')).to_be_visible()
    await sheet.get_by_role('button', name='Fechar').click()
    await expect(sheet).to_have_count(0)
    print('PASS 9: distance from the last place, hidden without one')
    box = await page.get_by_role('button', name='Remover').first.bounding_box()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    await page.mouse.click(x, y)
    await expect(first).to_have_count(0)
    # The next card's button is not necessarily under the pointer: press that button itself.
    await page.get_by_role('button', name='Remover').first.click()
    await page.wait_for_timeout(200)
    assert len(b.favorites) == 2, b.favorites
    await page.screenshot(path=OUT / 'desfazer.png')
    await page.locator('[data-sonner-toast]').get_by_role('button', name='Desfazer').click()
    await expect(first).to_be_visible()
    await page.reload(wait_until='domcontentloaded')
    await expect(first).to_be_visible()
    assert len(b.favorites) == 3 and b.favorites[0]['id'] == favorite(3, '')['id']
    print('PASS 4: double tap removes one, undo restores it for good')
    # 11: hover contrast in the dark theme
    for scheme in ('dark', 'light'):
        await page.emulate_media(color_scheme=scheme)
        target = page.get_by_role('button', name='Rota').first
        await target.hover()
        await page.wait_for_timeout(300)
        print('INFO 11 hover', scheme, await target.evaluate('e => [getComputedStyle(e).backgroundColor, getComputedStyle(e).color]'))
    assert not page.problems, page.problems
    await page.context.close()


async def main():
    async with async_playwright() as p:
        browser = await p.chromium.launch(headless=True)
        results = await asyncio.gather(*(f(browser) for f in (radius_and_filters, visitor, favorites)), return_exceptions=True)
        await browser.close()
        for r in results:
            if isinstance(r, BaseException):
                print('FAIL', repr(r)[:1500])
        raise SystemExit(any(isinstance(r, BaseException) for r in results))

if __name__ == '__main__':
    asyncio.run(main())

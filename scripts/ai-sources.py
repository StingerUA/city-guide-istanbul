import importlib.util, json, os, time
s = importlib.util.spec_from_file_location('g', 'scripts/wikimedia-gallery.py'); g = importlib.util.module_from_spec(s); s.loader.exec_module(g)
rows = json.load(open('scripts/ai-sources.json')); os.makedirs('ai-out', exist_ok=True); info = {}
t = [r['file'] for r in rows]
for i in range(0, len(t), 40):
    r = g.api({'action': 'query', 'titles': '|'.join(t[i:i+40]), 'prop': 'imageinfo|categories', 'cllimit': 'max', 'iiprop': 'url|size|extmetadata', 'iiurlwidth': '1920'})
    for p in r['query']['pages']:
        if 'imageinfo' in p: info[p['title']] = {**p['imageinfo'][0], 'cats': [c['title'][9:] for c in p.get('categories', [])]}
for r in rows:
    i = info.get(r['file'])
    if not i: print('missing', r['file']); continue
    r['w'], r['h'], r['cats'] = i['width'], i['height'], i['cats']
    r['desc'] = g.text(i['extmetadata'].get('ImageDescription', {}).get('value'))
    try: open(f"ai-out/{r['n']}.jpg", 'wb').write(g.get(g.upload_url(i.get('thumburl') or i['url'])))
    except Exception as e: print('failed', r['file'], e)
    time.sleep(1.5)
json.dump(rows, open('ai-out/info2.json', 'w'), ensure_ascii=False, indent=1)

#!/usr/bin/env python3
"""Extra gallery photos and short videos for the curated City Guide places, from Wikimedia Commons.

Two steps:

  fetch     (runs in GitHub Actions, see .github/workflows/media-fetch.yml)
            For every place in scripts/wikimedia-photos.json: finds its Commons category (Wikidata P373)
            and video (P10), picks free-licence photo candidates (CC0, CC BY, CC BY-SA, public domain),
            saves 800 px WebP previews to public/images/places/gallery/<place>/<n>.webp and writes
            scripts/wikimedia-gallery.json. With --videos it also downloads one free-licence video per
            place, cuts it to a short silent 720p MP4 in media-out/videos/<place>.mp4 (+ .webp poster).

  finalize  (run locally after the photos were checked by eye)
            Drops the files listed in scripts/wikimedia-gallery-rejects.json, keeps up to MAX_KEEP
            photos per place, rewrites lib/guide-data/photo-credits.json and scripts/wikimedia-gallery.sql.

Wikimedia answers HTTP 429 when asked too fast; the script waits as asked and can be run again:
places that already have candidates are skipped.
"""
import html, json, os, re, subprocess, sys, time, urllib.error, urllib.parse, urllib.request
from io import BytesIO

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLACES = os.path.join(ROOT, 'scripts', 'wikimedia-photos.json')
OUT = os.path.join(ROOT, 'scripts', 'wikimedia-gallery.json')
REJECTS = os.path.join(ROOT, 'scripts', 'wikimedia-gallery-rejects.json')
CREDITS = os.path.join(ROOT, 'lib', 'guide-data', 'photo-credits.json')
SQL = os.path.join(ROOT, 'scripts', 'wikimedia-gallery.sql')
GALLERY_DIR = os.path.join(ROOT, 'public', 'images', 'places', 'gallery')
VIDEO_DIR = os.path.join(ROOT, 'media-out', 'videos')
UA = 'CityGuideIstanbul/1.0 (https://cityguidetr.com; https://github.com/StingerUA/city-guide-istanbul) python-urllib'
FREE = re.compile(r'^(cc0|cc-by(-sa)?-[\d.]+(-\w+)?|pd.*|public domain)$', re.I)
CANDIDATES = 14          # photo candidates fetched per place (some are rejected by eye later)
MAX_KEEP = 15            # photos kept per place, main photo included
MAX_PER_AUTHOR = 3       # keeps one photographer's near-identical series from filling a gallery
SKIP_NAME = re.compile(
    r'portrait|selfie|wedding|bride|groom|couple|family|people|person|crowd|tourist|man |woman|girl|boy|child|kid|'
    r'face|smile|pose|visit of|meeting|ceremony|protest|demonstrat|funeral|map|plan|diagram|logo|coat of arms|'
    r'stamp|banknote|coin|poster|ticket|book|page|document|text|sign\b|signage|plaque|screenshot|drawing of|'
    r'mural|graffiti|advert|billboard|menu|receipt|car |taxi|bus |police|soldier|uniform|cat |dog |pigeon|seagull',
    re.I)
SKIP_CAT = re.compile(r'people|person|events?\b|ceremon|visit|protest|interior design|maps|plans|drawings|'
                      r'videos|audio|stamps|postcards|in art|paintings|logos|documents|signs|by year|\d{4}', re.I)


# ---------------------------------------------------------------- network helpers
def get(url: str, attempts: int = 8, timeout: int = 90) -> bytes:
    for _ in range(attempts):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=timeout).read()
        except urllib.error.HTTPError as e:
            if e.code not in (429, 502, 503, 504):
                raise
            wait = min(int(e.headers.get('retry-after') or 20), 300) + 3
            print(f'  {e.code}, waiting {wait}s', flush=True)
            time.sleep(wait)
        except (urllib.error.URLError, TimeoutError) as e:
            print('  network error, retrying:', e, flush=True)
            time.sleep(20)
    raise RuntimeError('gave up: ' + url)


def api(params: dict) -> dict:
    q = {**params, 'format': 'json', 'formatversion': '2', 'maxlag': '5'}
    return json.loads(get('https://commons.wikimedia.org/w/api.php?' + urllib.parse.urlencode(q)))


def sparql(query: str) -> list:
    url = 'https://query.wikidata.org/sparql?' + urllib.parse.urlencode({'query': query, 'format': 'json'})
    return json.loads(get(url))['results']['bindings']


def text(html_value: str) -> str:
    s = html.unescape(re.sub(r'<[^>]+>', '', html_value or '')).strip()
    s = re.sub(r'\s+', ' ', s)
    s = re.sub(r'^User:', '', s)
    return s[:80] or 'Bilinmeyen yazar'


def licence(e: dict) -> str:
    code = e.get('License', {}).get('value', '').lower()
    short = e.get('LicenseShortName', {}).get('value', '')
    return 'Kamu malı (Public domain)' if code.startswith('pd') or short.lower().startswith('public domain') else short


def upload_url(u: str) -> str:
    return u.split('?')[0].replace('https://thumb.wikimedia.org/', 'https://upload.wikimedia.org/')


# ---------------------------------------------------------------- fetch
def category_files(cat: str) -> list:
    """File titles in a Commons category and in a few of its subcategories (one level down)."""
    titles = []
    r = api({'action': 'query', 'list': 'categorymembers', 'cmtitle': 'Category:' + cat, 'cmtype': 'file|subcat',
             'cmlimit': '500'})
    subcats = []
    for m in r.get('query', {}).get('categorymembers', []):
        if m['ns'] == 6:
            titles.append(m['title'])
        elif m['ns'] == 14 and not SKIP_CAT.search(m['title']):
            subcats.append(m['title'])
    for sub in subcats[:10]:
        time.sleep(1)
        r = api({'action': 'query', 'list': 'categorymembers', 'cmtitle': sub, 'cmtype': 'file', 'cmlimit': '200'})
        titles += [m['title'] for m in r.get('query', {}).get('categorymembers', [])]
    return list(dict.fromkeys(titles))


def search_files(queries: list, video: bool = False) -> list:
    """Commons full-text file search, for places without a Commons category of their own."""
    titles = []
    for q in queries:
        time.sleep(1)
        r = api({'action': 'query', 'list': 'search', 'srnamespace': '6', 'srlimit': '40',
                 'srsearch': q + (' filetype:video' if video else ' filetype:bitmap')})
        titles += [m['title'] for m in r.get('query', {}).get('search', [])]
    return list(dict.fromkeys(titles))


def near(i: dict, place: dict) -> bool:
    """Drops geotagged files taken far from the place (e.g. a namesake beach elsewhere in Türkiye)."""
    centre = place.get('near') or ([place['lat'], place['lng']] if place.get('lat') else None)
    if not centre or 'geo' not in i:
        return True
    import math
    (a, b), (c, d) = centre, i['geo']
    km = 6371 * 2 * math.asin(math.sqrt(math.sin(math.radians(c - a) / 2) ** 2 + math.cos(math.radians(a))
                                         * math.cos(math.radians(c)) * math.sin(math.radians(d - b) / 2) ** 2))
    return km <= place.get('radiusKm', 3)


def file_info(titles: list) -> dict:
    out = {}
    for i in range(0, len(titles), 40):
        r = api({'action': 'query', 'titles': '|'.join(titles[i:i + 40]), 'prop': 'imageinfo|coordinates',
                 'iiprop': 'url|extmetadata|size|mime|mediatype', 'iiurlwidth': '960', 'colimit': 'max'})
        for p in r.get('query', {}).get('pages', []):
            if 'imageinfo' in p:
                info = p['imageinfo'][0]
                if p.get('coordinates'):
                    info['geo'] = [p['coordinates'][0]['lat'], p['coordinates'][0]['lon']]
                out[p['title']] = info
        time.sleep(1)
    return out


def photo_score(t: str, i: dict) -> float:
    e = i.get('extmetadata', {})
    assess = e.get('Assessments', {}).get('value', '')
    score = 0.0
    if 'poty' in assess or 'featured' in assess:
        score += 300
    if 'quality' in assess or 'qi' in assess:
        score += 150
    if 'valued' in assess:
        score += 80
    score += min(i['width'] * i['height'] / 1e6, 24) * 3          # resolution, capped
    date = re.search(r'(19|20)\d\d', e.get('DateTimeOriginal', {}).get('value', '') or '')
    if date:
        score += max(0, int(date.group(0)) - 2000) * 1.5          # newer photos first
    return score


def pick_photos(infos: dict, exclude: set, wide: bool = False) -> list:
    """wide: also portrait and smaller photos, for places where nothing better exists (cropped or edited later)."""
    rows = []
    for t, i in infos.items():
        e = i.get('extmetadata', {})
        if t in exclude or i.get('mime') not in ('image/jpeg', 'image/png', 'image/webp'):
            continue
        if not FREE.match(e.get('License', {}).get('value', '?')) or SKIP_NAME.search(t):
            continue
        w, h = i.get('width', 0), i.get('height', 0)
        if wide:
            if min(w, h) < 500 or not (0.5 <= w / h <= 3):
                continue
        elif w < 1400 or h < 900 or not (1.15 <= w / h <= 2.1):        # landscape only, fits the card
            continue
        if 'thumburl' not in i:
            continue
        rows.append((photo_score(t, i), t, i))
    rows.sort(key=lambda r: -r[0])
    chosen, per_author = [], {}
    for _, t, i in rows:
        a = text(i['extmetadata'].get('Artist', {}).get('value'))
        if per_author.get(a, 0) >= MAX_PER_AUTHOR:
            continue
        per_author[a] = per_author.get(a, 0) + 1
        chosen.append((t, i))
        if len(chosen) >= CANDIDATES:
            break
    return chosen


def save_webp(raw: bytes, path: str) -> None:
    from PIL import Image, ImageOps
    img = ImageOps.exif_transpose(Image.open(BytesIO(raw))).convert('RGB')
    if img.width > 800:
        img = img.resize((800, round(img.height * 800 / img.width)), Image.LANCZOS)
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, 'WEBP', quality=74, method=6)


def make_video(pid: str, title: str, i: dict) -> dict | None:
    """Short silent MP4 (H.264, max 720p, 20 s) + poster, ready for R2."""
    if i.get('size', 0) > 400 * 1024 * 1024:
        return None
    os.makedirs(VIDEO_DIR, exist_ok=True)
    src = os.path.join(VIDEO_DIR, pid + '.src')
    mp4 = os.path.join(VIDEO_DIR, pid + '.mp4')
    poster = os.path.join(VIDEO_DIR, pid + '.webp')
    with open(src, 'wb') as f:
        f.write(get(i['url'], timeout=600))
    try:
        dur = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', src],
                                   capture_output=True, text=True, check=True).stdout.strip() or 0)
        start = 0 if dur < 30 else min(5, dur * 0.1)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', str(start), '-i', src, '-t', '20', '-an',
                        '-vf', "scale='min(1280,iw)':-2,format=yuv420p", '-c:v', 'libx264', '-preset', 'veryfast',
                        '-crf', '28', '-movflags', '+faststart', mp4], check=True)
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-ss', '1', '-i', mp4, '-frames:v', '1',
                        '-vf', "scale='min(800,iw)':-2", poster], check=True)
    except Exception as e:
        print('  video failed:', pid, e, flush=True)
        return None
    finally:
        os.remove(src)
    if os.path.getsize(mp4) > 15 * 1024 * 1024 or dur < 3:
        os.remove(mp4)
        return None
    e = i['extmetadata']
    return {'src': f'/media/videos/{pid}.mp4', 'poster': f'/media/videos/{pid}.webp', 'file': title,
            'page': i['descriptionurl'], 'author': text(e.get('Artist', {}).get('value')), 'license': licence(e),
            'licenseUrl': e.get('LicenseUrl', {}).get('value', ''), 'bytes': os.path.getsize(mp4)}


def fetch(with_videos: bool, limit: int) -> None:
    places = json.load(open(PLACES, encoding='utf-8'))['places']
    data = json.load(open(OUT, encoding='utf-8')) if os.path.exists(OUT) else {'places': {}}
    qids = ' '.join('wd:' + p['wikidata'] for p in places.values() if p.get('wikidata'))
    rows = sparql('SELECT ?item ?cat ?video WHERE { VALUES ?item { %s } '
                  'OPTIONAL { ?item wdt:P373 ?cat } OPTIONAL { ?item wdt:P10 ?video } }' % qids)
    meta = {}
    for r in rows:
        q = r['item']['value'].rsplit('/', 1)[-1]
        m = meta.setdefault(q, {'cat': None, 'videos': []})
        if 'cat' in r:
            m['cat'] = r['cat']['value']
        if 'video' in r:
            v = 'File:' + urllib.parse.unquote(r['video']['value'].rsplit('/', 1)[-1]).replace('_', ' ')
            if v not in m['videos']:
                m['videos'].append(v)
    done = 0
    for pid, p in places.items():
        entry = data['places'].get(pid)
        need_photos = entry is None
        need_video = with_videos and (entry is None or 'video' not in entry)
        if not need_photos and not need_video:
            continue
        if limit and done >= limit:
            break
        done += 1
        m = meta.get(p.get('wikidata') or '', {'cat': None, 'videos': []})
        if p.get('commonsCategory'):
            m = {**m, 'cat': p['commonsCategory']}
        entry = entry or {'wikidata': p.get('wikidata'), 'category': m['cat'], 'photos': []}
        print(f'== {pid} ({m["cat"]})', flush=True)
        try:
            titles = []
            for cat in ([m['cat']] if isinstance(m['cat'], str) else m['cat'] or []):
                titles += [t for t in category_files(cat) if t not in titles]
            if p.get('search'):
                titles += [t for t in search_files(p['search']) if t not in titles]
                if need_video:
                    titles += [t for t in search_files(p['search'], video=True) if t not in titles]
            infos = file_info(titles + [v for v in m['videos'] if v not in titles])
            infos = {t: i for t, i in infos.items() if near(i, p)}
        except Exception as e:
            print('  skipped:', e, flush=True)
            continue
        if need_photos:
            exclude = {p.get('file')} if p.get('file') else set()
            for n, (t, i) in enumerate(pick_photos(infos, exclude, p.get('wide', False)), 1):
                rel = f'/images/places/gallery/{pid}/{n:02d}.webp'
                try:
                    save_webp(get(upload_url(i['thumburl'])), os.path.join(ROOT, 'public' + rel))
                except Exception as err:
                    print('  photo failed:', t, err, flush=True)
                    continue
                e = i['extmetadata']
                entry['photos'].append({'image': rel, 'file': t, 'page': i['descriptionurl'],
                                        'author': text(e.get('Artist', {}).get('value')), 'license': licence(e),
                                        'licenseUrl': e.get('LicenseUrl', {}).get('value', ''),
                                        **({'geo': i['geo']} if 'geo' in i else {})})
                time.sleep(1.5)
            print(f'  photos: {len(entry["photos"])}', flush=True)
        if need_video:
            vids = [(t, infos[t]) for t in m['videos'] if t in infos] + \
                   [(t, i) for t, i in infos.items() if i.get('mediatype') == 'VIDEO' and t not in m['videos']]
            vids = [(t, i) for t, i in vids if FREE.match(i.get('extmetadata', {}).get('License', {}).get('value', '?'))
                    and not SKIP_NAME.search(t)]
            vids.sort(key=lambda v: (v[0] not in m['videos'], -v[1].get('width', 0)))
            entry['video'] = None
            for t, i in vids[:3]:
                v = make_video(pid, t, i)
                if v:
                    entry['video'] = v
                    print('  video:', t, flush=True)
                    break
        data['places'][pid] = entry
        json.dump(data, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    print('fetched', done, 'places', flush=True)


# ---------------------------------------------------------------- finalize
def finalize() -> None:
    places = json.load(open(PLACES, encoding='utf-8'))['places']
    data = json.load(open(OUT, encoding='utf-8'))
    rejects = set(json.load(open(REJECTS, encoding='utf-8'))) if os.path.exists(REJECTS) else set()
    images, videos, statements = {}, {}, []
    main_credits = json.load(open(CREDITS, encoding='utf-8')).get('credits', {})
    for pid, c in main_credits.items():
        images[c['image']] = {k: c[k] for k in ('author', 'license', 'licenseUrl', 'page')}
    for pid, entry in data['places'].items():
        kept = []
        for ph in entry.get('photos', []):
            path = os.path.join(ROOT, 'public' + ph['image'])
            if ph['image'] in rejects or len(kept) >= MAX_KEEP - (1 if pid in main_credits else 0):
                if os.path.exists(path):
                    os.remove(path)
                continue
            if os.path.exists(path):
                kept.append(ph)
                images[ph['image']] = {k: ph[k] for k in ('author', 'license', 'licenseUrl', 'page', 'edited', 'ai') if k in ph}
        entry['photos'] = kept
        v = entry.get('video')
        if v and v['src'] not in rejects:
            videos[pid] = v
        main = main_credits.get(pid, {}).get('image')
        gallery = ([main] if main else []) + [ph['image'] for ph in kept]
        if not gallery:
            continue
        patch = {'gallery': gallery}
        if not main:
            patch['image'] = gallery[0]
        statements.append(
            'update cg_venues set version = version + 1, updated_at = now(), payload = payload || '
            + "'" + json.dumps(patch, ensure_ascii=False).replace("'", "''") + "'::jsonb"
            + " || jsonb_build_object('version', version + 1) where owner_id = 'city-guide' and id = '" + pid + "'"
            + " and (payload->>'image' like '/images/worship/%' or payload->>'image' like '/images/categories/%'"
            + " or payload->>'image' like '/images/places/%');")
    credits = json.load(open(CREDITS, encoding='utf-8'))
    credits['images'] = dict(sorted(images.items()))
    credits['videos'] = dict(sorted(videos.items()))
    with open(CREDITS, 'w', encoding='utf-8') as f:
        json.dump(credits, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    json.dump(data, open(OUT, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    with open(SQL, 'w', encoding='utf-8') as f:
        f.write('-- Generated by scripts/wikimedia-gallery.py finalize. Staff-uploaded photos are never overwritten.\n')
        f.write('\n'.join(statements) + '\n')
    print(f'{len(images)} credited images, {len(videos)} videos, {len(statements)} places updated')


if __name__ == '__main__':
    cmd = sys.argv[1] if len(sys.argv) > 1 else ''
    if cmd == 'fetch':
        limit = int(next((a.split('=')[1] for a in sys.argv if a.startswith('--limit=')), '0'))
        fetch('--videos' in sys.argv, limit)
    elif cmd == 'finalize':
        finalize()
    else:
        sys.exit(__doc__)

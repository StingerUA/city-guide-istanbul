#!/usr/bin/env python3
"""Photos and coordinates for the curated City Guide places, from Wikidata / Wikimedia Commons.

Input:  scripts/wikimedia-photos.json  (place id -> Wikidata item, coordinates, chosen Commons file
        with licence and author; only CC0, CC BY, CC BY-SA and public-domain files are listed)
Output: public/images/places/<id>.webp   (800 px wide WebP previews)
        lib/guide-data/photo-credits.json (author · licence · link, shown under the photo in the card)
        scripts/wikimedia-photos.sql      (UPDATE statements for cg_venues, owner_id = 'city-guide')

Usage:  python3 scripts/wikimedia-photos.py            # download missing previews, rebuild outputs
        python3 scripts/wikimedia-photos.py --offline  # rebuild outputs from images already on disk

Wikimedia rate-limits thumbnail downloads (HTTP 429 with Retry-After); the script waits as asked
and can simply be run again to fetch whatever is still missing. Needs Pillow (pip install pillow).
"""
import html, json, os, re, sys, time, urllib.error, urllib.request
from PIL import Image, ImageOps

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATA = os.path.join(ROOT, 'scripts', 'wikimedia-photos.json')
OUT_DIR = os.path.join(ROOT, 'public', 'images', 'places')
CREDITS = os.path.join(ROOT, 'lib', 'guide-data', 'photo-credits.json')
SQL = os.path.join(ROOT, 'scripts', 'wikimedia-photos.sql')
UA = 'CityGuideIstanbul/1.0 (https://cityguidetr.com; https://github.com/StingerUA/city-guide-istanbul) python-urllib'
FREE = re.compile(r'^(cc0|cc-by(-sa)?-[\d.]+(-\w+)?|pd.*|public domain)$', re.I)


def author(artist_html: str) -> str:
    s = html.unescape(re.sub(r'<[^>]+>', '', artist_html or '')).strip()
    s = re.sub(r'\s+', ' ', s)
    s = re.sub(r'^User:', '', s)
    return s[:80] or 'Bilinmeyen yazar'


def licence(p: dict) -> str:
    if p['licenseCode'].lower().startswith('pd') or p['license'].lower().startswith('public domain'):
        return 'Kamu malı (Public domain)'
    return p['license']


def download(url: str, attempts: int = 3) -> bytes:
    for _ in range(attempts):
        try:
            return urllib.request.urlopen(urllib.request.Request(url, headers={'User-Agent': UA}), timeout=60).read()
        except urllib.error.HTTPError as e:
            if e.code != 429:
                raise
            wait = min(int(e.headers.get('retry-after') or 30), 120) + 5
            print(f'  429, waiting {wait}s', file=sys.stderr)
            time.sleep(wait)
    raise RuntimeError('rate limit did not clear')


def save_webp(raw: bytes, path: str) -> None:
    from io import BytesIO
    img = ImageOps.exif_transpose(Image.open(BytesIO(raw))).convert('RGB')
    if img.width > 800:
        img = img.resize((800, round(img.height * 800 / img.width)), Image.LANCZOS)
    img.save(path, 'WEBP', quality=80, method=6)


def fetch_missing(places: dict) -> None:
    """Download missing previews; files that keep getting 429 are retried in later passes."""
    todo = [pid for pid, p in places.items() if p.get('file') and FREE.match(p['licenseCode'])
            and not os.path.exists(os.path.join(OUT_DIR, pid + '.webp'))]
    for rnd in range(3):
        if not todo:
            break
        print(f'pass {rnd + 1}: {len(todo)} to download', file=sys.stderr)
        left = []
        for pid in todo:
            try:
                save_webp(download(places[pid]['thumb']), os.path.join(OUT_DIR, pid + '.webp'))
                print('ok', pid, file=sys.stderr)
            except Exception as e:  # keep going; run again later for the rest
                print('  skipped', pid, e, file=sys.stderr)
                left.append(pid)
            time.sleep(20)
        todo = left
    if todo:
        print('still missing:', ', '.join(todo), file=sys.stderr)


def sql_str(s: str) -> str:
    return "'" + s.replace("'", "''") + "'"


def main() -> None:
    offline = '--offline' in sys.argv
    places = json.load(open(DATA, encoding='utf-8'))['places']
    os.makedirs(OUT_DIR, exist_ok=True)
    if not offline:
        fetch_missing(places)
    credits, statements = {}, []
    for pid, p in places.items():
        webp = os.path.join(OUT_DIR, pid + '.webp')
        image = None
        if p.get('file') and FREE.match(p['licenseCode']):
            if os.path.exists(webp):
                image = '/images/places/' + pid + '.webp'
                credits[pid] = {'image': image, 'author': author(p['artistHtml']), 'license': licence(p),
                                'licenseUrl': p['licenseUrl'], 'file': p['file'], 'page': p['page'],
                                'wikidata': 'https://www.wikidata.org/wiki/' + p['wikidata']}
        patch = {'lat': p['lat'], 'lng': p['lng']} if p.get('lat') is not None else {}
        if image:
            patch.update(image=image, gallery=[image])
        if not patch:
            continue
        statements.append(
            'update cg_venues set version = version + 1, updated_at = now(), payload = payload || '
            + sql_str(json.dumps(patch, ensure_ascii=False)) + "::jsonb || jsonb_build_object('version', version + 1, 'updatedAt', to_char(now() at time zone 'utc', 'YYYY-MM-DD\"T\"HH24:MI:SS.MS\"Z\"'))"
            + f" where owner_id = 'city-guide' and id = {sql_str(pid)}"
            + " and (payload->>'image' is null or payload->>'image' like '/images/worship/%' or payload->>'image' like '/images/categories/%' or payload->>'image' like '/images/places/%')"
            + ';')
    previous = json.load(open(CREDITS, encoding='utf-8')) if os.path.exists(CREDITS) else {}
    out = {'source': 'Wikimedia Commons / Wikidata', 'note': 'Generated by scripts/wikimedia-photos.py and wikimedia-gallery.py',
           'credits': dict(sorted(credits.items()))}
    for key in ('images', 'videos'):  # written by scripts/wikimedia-gallery.py finalize
        if key in previous:
            out[key] = previous[key]
    with open(CREDITS, 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
        f.write('\n')
    with open(SQL, 'w', encoding='utf-8') as f:
        f.write('-- Generated by scripts/wikimedia-photos.py. Staff-uploaded photos are never overwritten.\n')
        f.write('\n'.join(statements) + '\n')
    print(f'{len(places)} places, {len(credits)} with photos')


if __name__ == '__main__':
    main()

from pathlib import Path
from pypdf import PdfReader
import json

root = Path('D:/RPG/Neuroshima/Podręczniki')
out = Path('D:/Python_Kurs/foundry_neuroshima/tmp/grenade-research')
out.mkdir(parents=True, exist_ok=True)
books = [('basic', 'Neuroshima - Podręcznik Podstawowy 1.5.pdf'),
         ('moloch', 'NS_RPG_EdycjaRokMolocha.pdf'), ('olow', 'Ołów (Poprawiony).pdf')]
for label, name in books:
    reader = PdfReader(root / name)
    pages = [page.extract_text() or '' for page in reader.pages]
    (out / (label + '.json')).write_text(json.dumps(pages, ensure_ascii=False), encoding='utf-8')
    matches = []
    for i, text in enumerate(pages):
        words = ['granat', 'rozrzut', 'wybuch', 'eksploz']
        count = sum(text.lower().count(w) for w in words)
        if count >= 3:
            matches.append({'pdfPage': i+1, 'hits': count, 'excerpt': text[max(0,text.lower().find('granat')-80):text.lower().find('granat')+300]})
    print(json.dumps({'book': name, 'pages':len(pages), 'matches':matches}, ensure_ascii=False))

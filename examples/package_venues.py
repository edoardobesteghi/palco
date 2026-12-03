"""Rebuild the two downloadable archives from the checked-in venue plans."""

from pathlib import Path
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

EXAMPLES = Path(__file__).resolve().parent
ROOT = EXAMPLES.parent
DATASETS = EXAMPLES / 'datasets'
SHEETS = EXAMPLES / 'piante-venue'
BEATS = DATASETS / 'hk-seats'


def archive(path, folder, files):
    with ZipFile(path, 'w') as bundle:
        for name, source in sorted(files.items()):
            entry = ZipInfo(f'{folder}/{name}')
            entry.create_system = 3
            entry.external_attr = 0o100644 << 16
            bundle.writestr(entry, source.read_bytes(), compress_type=ZIP_DEFLATED)


def main():
    files = {path.name: path for path in SHEETS.iterdir() if path.suffix in {'.pdf', '.png'}}
    files.update({
        '01-The-Beats-Hong-Kong.png': BEATS / 'the-beats.png',
        'GUIDA-tester.md': ROOT / 'docs' / 'guida-tester.md',
        'Misure-e-fonti.txt': SHEETS / 'Misure-e-fonti.txt',
        'Progetti-pronti/The-Beats.palco.json': BEATS / 'the-beats.palco.json',
        'Progetti-pronti/Toronto.palco.json': EXAMPLES / 'toronto-opera-house.json',
    })
    archive(ROOT / 'Piante-Palco.zip', 'Piante-Palco', files)
    files.update({
        'The-Beats/ekcc-beats.csv': BEATS / 'source' / 'ekcc-beats.csv',
        'The-Beats/LICENSE-DATA': BEATS / 'source' / 'LICENSE-DATA',
        'The-Beats/Fonte-e-licenza.md': BEATS / 'README.md',
    })
    archive(DATASETS / 'Palco-dataset.zip', 'Palco-dataset', files)


if __name__ == '__main__':
    main()

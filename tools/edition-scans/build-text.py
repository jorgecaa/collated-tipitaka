"""Export Roman-script texts for the edition pages cited by the apparatus."""
import argparse
from pathlib import Path
import sys

from build import DEFAULT_OUT, cited_keys, pts_media_policy, se_pages


def export_texts(source, out):
    sys.path.insert(0, str(source / 'src'))
    from foureditions.sources import bjt, ke, ms, pts, se

    def thai(volume, number):
        page = se.page(int(volume), int(number))
        return '\n'.join(se.clean(line) for line in page.body_lines) if page else ''

    def cambodian(volume, number):
        return ke.page_text(f'Kh {volume}:{number}')

    def european(book, volume, number):
        aliases = {'Iti': 'It', 'Snp': 'Sn', 'Thag': 'Th & Th', 'Thig': 'Th & Th',
                   'Ps': f'Patis {volume}', 'Tha-ap': 'Ap'}
        ref = aliases.get(book, book if volume == '0' else f'{book} {volume}')
        # laid out: the printed page with its editorial instructions («(repeat from p. 85 …)»),
        # which the default text leaves out, and with the editorial amendments applied
        page = pts.page(ref, int(number), laid_out=True)
        return '\n'.join(line.strip() for line in pts.clean(page.text, sin_llaves=True).splitlines()) if page else ''

    def sri_lankan(book, number):
        page = bjt.page(book, int(number))
        return bjt.clean(page.crudo) if page else ''

    def mahasangiti(unit):
        files = ms.of_unit(unit)
        if files:
            segments = [text for file in files for _, text in ms.segments(file, raw=True, con_rotulos=True)]
        else:
            container = ms.file_of(unit)
            grouped = ms.segments(container, raw=True, con_rotulos=True) if container else []
            segments = [text for segment, text in grouped if segment.partition(':')[0] == unit]
        return '\n'.join(text.strip() for text in segments if text.strip())

    keys = cited_keys()
    blocked_text = set(pts_media_policy()['blockedText'])
    pts_refs = {tuple(key.split(':')[1:]) for key in keys['Ee']}
    pages = {
        'se': {(str(v), str(p)) for key in keys['Se'] for v, p in se_pages(key)},
        'ke': {tuple(key.removesuffix('?').split(':')[1:]) for key in keys['Ke']},
        'pts': {ref for ref in pts_refs if ':'.join(ref[:2]) not in blocked_text},
        'bjt': {tuple(key.split(':')[1:]) for key in keys['Ce']},
        'ms': {(key.split(':')[1],) for key in keys['Ms']},
    }
    readers = {'se': thai, 'ke': cambodian, 'pts': european, 'bjt': sri_lankan, 'ms': mahasangiti}
    missing_by_edition = {}
    for edition, refs in pages.items():
        missing = []
        for ref in sorted(refs):
            try:
                text = (readers[edition](*ref) or '').strip()
            except (bjt.BJTError, ke.KEError, ms.MSError, pts.PTSError, se.SEError) as error:
                missing.append((':'.join(ref), str(error)))
                continue
            if not text:
                missing.append((':'.join(ref), 'empty or absent page'))
                continue
            path = out.joinpath('text', edition, *ref[:-1], f'{ref[-1]}.txt')
            path.parent.mkdir(parents=True, exist_ok=True)
            temporary = path.with_suffix('.tmp')
            temporary.write_text(text + '\n', encoding='utf-8')
            temporary.replace(path)
        print(f'{edition}: {len(refs) - len(missing)}/{len(refs)} pages', flush=True)
        if missing:
            missing_by_edition[edition] = missing
    for edition, missing in missing_by_edition.items():
        print(f'{edition}: {len(missing)} missing, first examples: {missing[:10]}')


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('foureditions', type=Path)
    parser.add_argument('out', nargs='?', type=Path, default=Path(DEFAULT_OUT))
    args = parser.parse_args()
    export_texts(args.foureditions.resolve(), args.out)

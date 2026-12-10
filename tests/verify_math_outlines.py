#!/usr/bin/env python3
"""Compare rendered math glyph origins and scale with actual TeX SVG output."""
from pathlib import Path
import argparse, json, os, re, shutil, subprocess, tempfile
import xml.etree.ElementTree as ET
ROOT = Path(__file__).resolve().parents[1]
parser = argparse.ArgumentParser(description=__doc__)
parser.add_argument('--tex-root', type=Path, required=True)
args = parser.parse_args()
env = os.environ.copy()
for key in ['TEXINPUTS', 'TFMFONTS', 'VFFONTS', 'T1FONTS', 'TEXFONTMAPS', 'ENCFONTS']:
    env[key] = str(args.tex_root.resolve()) + '//:'
NS = {'s': 'http://www.w3.org/2000/svg'}
HREF = '{http://www.w3.org/1999/xlink}href'
def multiply(a, b):
    return (a[0]*b[0], a[1]*b[1], a[0]*b[2]+a[2], a[1]*b[3]+a[3])
def transform(value):
    matrix = (1, 1, 0, 0)
    for kind, values in re.findall(r'(translate|scale)\(([^)]*)\)', value):
        n = [float(v) for v in re.split(r'[ ,]+', values.strip())]
        item = (1,1,n[0],n[1] if len(n)>1 else 0) if kind=='translate' else (n[0],n[1] if len(n)>1 else n[0],0,0)
        matrix = multiply(matrix, item)
    return matrix
def paths(svg):
    definitions = {node.get('id'): node for node in svg.iter() if node.get('id')}
    out = []
    def visit(node, matrix=(1,1,0,0), definition=False):
        if node.tag.endswith('defs') and not definition: return
        matrix = multiply(matrix, transform(node.get('transform', '')))
        if node.tag.endswith('use'):
            matrix = multiply(matrix, (1,1,float(node.get('x','0')),float(node.get('y','0'))))
            visit(definitions[node.get(HREF)[1:]], matrix, True)
        elif node.tag.endswith('path'): out.append((node.get('d'), matrix))
        else:
            for child in node: visit(child,matrix,definition)
    visit(svg)
    return out
with tempfile.TemporaryDirectory(prefix='gloss-outlines-') as directory:
    work = Path(directory)
    shutil.copy(ROOT/'ling-200b.cls', work/'ling-200b.cls')
    (work/'fonts.map').write_text('\n'.join(p.read_text() for name in ['libertine.map','newtx.map','MnSymbol.map'] for p in args.tex_root.rglob(name)))
    for case in [r'dog$_i$', r'$x_i^{2}$', r'word\ind{i}', r'$\Phi_i^{2}$']:
        source = r'\documentclass{ling-200b}\begin{document}\noindent\special{dvisvgm:raw <g id="origin" data-x="{?x}" data-y="{?y}"/>}' + case + r'\end{document}'
        (work/'test.tex').write_text(source)
        result = subprocess.run(['latex','-interaction=nonstopmode','-halt-on-error','test.tex'],cwd=work,env=env,capture_output=True,text=True)
        assert result.returncode==0, result.stdout[-2000:]
        subprocess.run(['dvisvgm','--no-fonts','--fontmap=+'+str(work/'fonts.map'),'--output=test.svg','test.dvi'],cwd=work,env=env,check=True,capture_output=True)
        native = ET.parse(work/'test.svg').getroot()
        origin = native.find('.//s:g[@id="origin"]',NS)
        ox, oy = float(origin.get('data-x')), float(origin.get('data-y'))
        preview = ET.fromstring(subprocess.check_output(['gjs','-m',str(ROOT/'tests/render_preview_gjs.js'),'atom',case],text=True))
        actual = paths(preview)
        native_paths = paths(native)
        scale = 15.5/10.95 * 72.27/72
        assert actual, 'Expected math outline paths'
        expected = [(d,(m[0]*scale,m[1]*scale,(m[2]-ox)*scale,(m[3]-oy)*scale)) for d,m in native_paths]
        (work/'outlines.json').write_text(json.dumps(actual+expected))
        measured = json.loads(subprocess.check_output(['gjs','-m',str(ROOT/'tests/measure_svg_gjs.js'),str(work/'outlines.json')],text=True))
        for actual_bounds in measured[:len(actual)]:
            error = min(max(abs(a-b) for a,b in zip(actual_bounds,candidate)) for candidate in measured[len(actual):])
            assert error < .02, (case,'painted math glyph differs from native TeX',actual_bounds,error)
        print(f'Native glyph origins/scales match: {case}')

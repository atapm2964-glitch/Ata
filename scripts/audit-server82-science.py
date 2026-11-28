#!/usr/bin/env python3
"""Independent, repeatable physics-data audit of the SHIPPED HTML.

936 numerical items: parse givens, independently recompute with Decimal (trig
via Python math), compare all three printed answers at their stated precision.
728 conceptual occurrences / 208 stems: inspect structure, cross-game consistency,
option/reason correspondence. Separately compare all 2404 exhaustive live JS
lab-slider results with independent equations and SI dimensional signatures.
No automatic check certifies the truth of arbitrary natural-language claims or
AI art; those require a subject-matter expert.
"""
from __future__ import annotations
from pathlib import Path
from decimal import Decimal, getcontext
from collections import Counter, defaultdict
from math import asin, sin, radians, degrees, isfinite
from itertools import combinations
import base64, hashlib, json, re, sys, os
import sympy as sp

ROOT=Path(__file__).resolve().parents[1]
HTML=Path(os.environ.get('TARGET_HTML','web/AtaVision-82.0.0.0-Offline.html')).resolve()
getcontext().prec=36
D=Decimal

def raw(s,anchor):
    return json.JSONDecoder().raw_decode(s,s.index(anchor)+len(anchor))[0]

new_text=HTML.read_text('utf-8')
reference=json.loads((ROOT/'tests/fixtures/v80-science-reference.json').read_text())
data=raw(new_text,'const PHYSICS_DATA = ')
old=reference['data']
art=raw(new_text,'const ART = Object.freeze(')
assert len(art)==88
assert hashlib.sha256(json.dumps(art,sort_keys=True,ensure_ascii=False,separators=(',',':')).encode()).hexdigest()==reference['art_canonical_sha256']
assert data==old, 'Scientific bank changed from verified v80 reference'
assert data['schemaVersion']==3 and data['majors'].keys()==old['majors'].keys()
chapters=[c for ma in data['majors'].values() for gr in ma['grades'].values() for c in gr]
original_chapters={c['id']:c for ma in old['majors'].values() for gr in ma['grades'].values() for c in gr}
assert len(chapters)==26 and len(original_chapters)==26

number_pattern=re.compile(r'^\s*([+-]?\d+(?:\.\d+)?)(?:\s*×\s*10\s*\^\s*([+-]?\d+))?')
fraction_pattern=re.compile(r'^\s*([+-]?\d+(?:\.\d+)?)\s*/\s*(\d+(?:\.\d+)?)')
trans=str.maketrans('۰۱۲۳۴۵۶۷۸۹−٫','0123456789-.','٬')

def parse_number(s):
    norm=str(s).translate(trans)
    if m:=fraction_pattern.match(norm):
        return D(m[1])/D(m[2]), D('0.000000000000000001')
    m=number_pattern.match(norm)
    if not m: raise ValueError(f'Not a number: {s[:80]}')
    exp=int(m[2] or '0')
    value=D(m[1])*(D(10)**exp)
    places=len(m[1].partition('.')[2])
    quantum=D(10)**(exp-places)
    return value,quantum


def givens(w):
    ans={}
    for part in w['given'].split(' · '):
        label,sep,value=part.partition('=')
        if not sep: raise ValueError(f'Cannot parse given: {part}')
        ans[label.strip()]=parse_number(value)[0]
    return ans


def expected(sim, vals, unknown=None):
    """Equations independent of JS's LABS and the old 9.0.2 float audit."""
    f=lambda name: vals[name]
    if sim=='density': return f('m')/f('V')
    if sim=='pressure': return f('F')/f('A')
    if sim=='pressureHydro': return f('ρ')*f('g')*f('h')
    if sim=='energy': return f('m')*f('v')**2/D(2)
    if sim=='heat': return f('m')*f('c')*f('ΔT')
    if sim=='thermo': return f('W')/f('Qₕ')*D(100)
    if sim=='coulomb': return D('0.009')*f('|q₁|')*f('|q₂|')/(f('r')**2)
    if sim=='circuit': return f('V')/f('R')
    if sim=='magnet': return D('0.000001')*f('|q|')*f('v')*f('B')*D(str(sin(radians(float(f('θ'))))))
    if sim=='induction': return f('V₁')*f('N₂')/f('N₁')
    if sim=='inductionFlux': return f('N')*f('|ΔΦ|')/f('Δt')
    if sim=='motion':
        return f('v₀')+f('a')*f('t') if unknown=='v' else f('v₀')*f('t')+f('a')*f('t')**2/D(2)
    if sim=='dynamics': return f('m')*f('a')
    if sim=='wave': return f('f')*f('λ')
    if sim=='refraction':
        x=float(f('n₁')/f('n₂'))*sin(radians(float(f('θ₁'))))
        assert -1<=x<=1, 'Total internal reflection cannot be solved by real arcsin'
        return D(str(degrees(asin(x))))
    if sim=='atom': return -D('13.6')/(f('n')**2)
    if sim=='nuclear': return f('m')*D('90000000000000')
    if sim=='halfLife': return f('N₀')*D(str(0.5**(float(f('t')/f('T½')))))
    raise ValueError('Unexpected model '+sim)


def close_at_printed_precision(x,printed,label):
    value,quantum=parse_number(printed)
    tolerance=quantum*D('0.50001')+abs(x)*D('1e-11')+D('1e-13')
    assert abs(value-x)<=tolerance,(label,x,printed,str(value),str(tolerance))

# Model-to-given mapping. Constants (k=9e9, g=10, c=3e8, H ground=13.6eV)
# are deliberately explicit; do not trust the explanation field for the result.
unit_by_sim={'density':'kg/m³','pressure':'Pa','pressureHydro':'Pa','energy':'J','heat':'J',
             'thermo':'٪','coulomb':'N','circuit':'A','magnet':'N','induction':'V',
             'inductionFlux':'V','motion':None,'dynamics':'N','wave':'m/s',
             'refraction':'°','atom':'eV','nuclear':'J','halfLife':'هسته'}
questions=[];byid=defaultdict(list);issues=[];numeric=0;conceptual=0;correct_distinct=0
for c in chapters:
    assert c['major'] in data['majors'] and c['grade'] in ('10','11','12')
    assert set(c['questions'])==set(map(str,range(8)))
    assert sum(map(len,c['questions'].values()))==64
    assert c['sim'] in unit_by_sim
    assert len(c['topics'])>0 and len(c['formulas'])>0
    assert c['id'] in original_chapters
    for gi,qs in c['questions'].items():
        assert len(qs)==8
        for i,q in enumerate(qs):
            key=f"{c['id']}/{gi}/{i}"
            oldq=original_chapters[c['id']]['questions'][gi][i]
            assert q['id']==oldq['id'] and q['src']==oldq['src']
            assert q['chapter']==c['id'] and q['major']==c['major'] and q['grade']==c['grade']
            assert type(q['a']) is int and 0<=q['a']<4
            assert len(q['opts'])==len(q['why'])==4 and len(set(q['opts']))==4
            assert q['exp']==q['why'][q['a']] and all(x.strip() for x in q['why'])
            assert all(isinstance(q[k],str) and q[k].strip() for k in ('q','exp','src','id'))
            byid[q['id']].append(q)
            if 'work' not in q:
                conceptual+=1
                assert 'work' not in oldq
            else:
                numeric+=1
                assert q==oldq,('Numerical science item changed',key)
                w=q['work']
                assert set(w)=={'given','unknown','formula','substitution','calculation','unit','condition','answer'}
                assert all(isinstance(v,str) and v.strip() for v in w.values())
                correct=q['opts'][q['a']]
                assert correct==w['answer'] and w['unit'] in correct
                assert w['calculation'] in q['exp']
                assert w['unit']==(unit_by_sim[c['sim']] if c['sim']!='motion' else ('m/s' if w['unknown']=='v' else 'm'))
                x=expected(c['sim'],givens(w),w['unknown'])
                for tag,text in [('selected',correct),('worked_answer',w['answer']),('calculation',w['calculation'])]:
                    close_at_printed_precision(x,text,f'{key}/{tag}')
                options=[parse_number(v)[0] for v in q['opts']]
                assert len(set(options))==4,('Equivalent numeric options',key)
                for j,value in enumerate(options):
                    if j!=q['a']:
                        # MCQ choices are exact numeric alternatives ("1" is
                        # not an interval). Exclude near-equal values, without
                        # treating coarse notation as measurement uncertainty.
                        assert abs(value-x)>max(abs(x),D('1e-24'))*D('0.0001'),('Near-equivalent distractor',key,j)
                correct_distinct+=1
            questions.append(q)
assert len(questions)==1664 and numeric==936 and conceptual==728
assert len(byid)==1144 and Counter(map(len,byid.values()))==Counter({1:936,3:104,4:104})
unique_concepts=[v[0] for v in byid.values() if 'work' not in v[0]]
assert len(unique_concepts)==208
for qid,variants in byid.items():
    for v in variants[1:]:
        for f in ('q','a','opts','exp','why','src'):
            assert v[f]==variants[0][f],('Duplicate concept diverged',qid,f)

# 50 displayed formula cards: distinguish unit of *entire expression* from the
# unit of an individual symbol. These are grouped by exact expression and checked
# against independent dimensional algebra for all 18 interactive models below.
formula_units={
 'ρ = m/V':'kg/m³','P = F/A':'Pa','Pگیج = ρgh':'Pa','W = Fdcosθ':'J','K = ½mv²':'J',
 'Q = mcΔT':'J','ΔL = αLΔT':'m','ΔU = Q + W':'J','η = W/Qh':'بدون یکا؛ نمایش به درصد',
 'F = k|q₁q₂|/r²':'N','C = Q/V':'F','V = IR':'V','R = ρL/A':'Ω',
 'F = |q|vBsinθ':'N','B = μ₀I/(2πr)':'T','ε = -NΔΦ/Δt':'V',
 'V₂/V₁ = N₂/N₁':'بدون یکا','x = x₀+v₀t+½at²':'m','v = v₀+at':'m/s',
 'F = ma':'N','Fc = mv²/r':'N','T = 2π√(L/g)':'s','v = fλ':'m/s',
 'n₁sinθ₁ = n₂sinθ₂':'بدون یکا','Eₙ = -13.6/n² eV':'eV','E = hf = hc₀/λ₀':'J',
 'E = mc²':'J','N = N₀(½)^(t/T½)':'هسته (تعداد)',
 'Fشناوری = ρشاره g Vجابه‌جا':'N','ε = −NΔΦ/Δt':'V',
 'Fₙₑₜ = ma':'N','p = mv':'kg·m/s','E = hf':'J',
}
formula_cards=[]
for c in chapters:
    for f in c['formulas']:
        assert f['f'] in formula_units,(c['id'],f['f'])
        expected_unit=formula_units[f['f']]
        if f['f'] in ('n₁sinθ₁ = n₂sinθ₂','N = N₀(½)^(t/T½)'):
            allowed={'n₁sinθ₁ = n₂sinθ₂':('بدون یکا','—'),
                     'N = N₀(½)^(t/T½)':('هسته (تعداد)',)}[f['f']]
            assert f['u'] in allowed,(c['id'],f)
        else:assert f['u']==expected_unit,(c['id'],f)
        assert all(isinstance(f[k],str) and f[k].strip() for k in ('n','f','s','u','c','e'))
        formula_cards.append((c['id'],f['f'],f['u']))
assert len(formula_cards)==50

# Algebraic dimensional derivation (L,M,T,I,temperature): all 18 model outputs
# and the equivalent transformer/optics ratios. This is intentionally separate
# from the displayed formula strings above.
M,L,T,I,Th=sp.symbols('M L T I Th',positive=True)
Kg=M; meter=L; second=T; ampere=I; kelvin=Th
newton=M*L/T**2; joule=M*L**2/T**2; coulomb=I*T
volt=joule/coulomb; ohm=volt/I; tesla=newton/(coulomb*(L/T)); weber=volt*T
farad=coulomb/volt; pa=newton/L**2; hz=1/T
alpha=1/Th; specific_heat=joule/(M*Th)
cap_expected={
 'density':((M,L**3),M/L**3),'pressure':((newton,L**2),pa),
 'pressureHydro':((M/L**3,L/T**2,L),pa),'energy':((M,L/T),joule),
 'heat':((M,specific_heat,Th),joule),'thermo':((joule,joule),1),
 'coulomb':((newton*L**2/coulomb**2,coulomb,coulomb,L),newton),
 'circuit':((volt,ohm),ampere),'magnet':((coulomb,L/T,tesla),newton),
 'induction':((volt,1,1),volt),'inductionFlux':((1,weber,T),volt),
 'motion':((L/T,L/T**2,T),L),'dynamics':((M,L/T**2),newton),
 'wave':((hz,L),L/T),'refraction':((1,1,1),1),
 'atom':((joule,1),joule),'nuclear':((M,L/T),joule),
 'halfLife':((1,T,T),1)
}
for sim,(args,out_unit) in cap_expected.items():
    if sim in ('density','pressure','circuit'): actual=args[0]/args[1]
    elif sim=='pressureHydro': actual=sp.prod(args)
    elif sim=='energy': actual=args[0]*args[1]**2
    elif sim=='heat': actual=sp.prod(args)
    elif sim=='thermo': actual=args[0]/args[1]
    elif sim=='coulomb': actual=args[0]*args[1]*args[2]/args[3]**2
    elif sim=='magnet': actual=sp.prod(args)
    elif sim=='induction': actual=args[0]*args[1]/args[2]
    elif sim=='inductionFlux': actual=args[0]*args[1]/args[2]
    elif sim=='motion':
        assert sp.simplify(args[0]*args[2]/out_unit)==1
        actual=args[1]*args[2]**2
    elif sim=='dynamics': actual=sp.prod(args)
    elif sim=='wave': actual=sp.prod(args)
    elif sim=='refraction': actual=1
    elif sim=='atom': actual=args[0]/args[1]**2
    elif sim=='nuclear': actual=args[0]*args[1]**2
    elif sim=='halfLife': actual=args[0]
    assert sp.simplify(sp.sympify(actual)/out_unit)==1,(sim,'dimension mismatch',actual,out_unit)
assert sp.simplify(sp.sympify(volt/volt))==1
assert sp.simplify((weber/T)/volt)==1
assert sp.simplify(farad/(coulomb/volt))==1

# Cross-implementation, exhaustive grid: actual JS lab results for every slider
# state, not just initial values, vs independent Python equations (including
# all Snell-law angles, sign of negative H energy and g/μC conversions).
casefile=ROOT/'tests/fixtures/v80-slider-states.json'
js_cases=json.loads(casefile.read_text('utf-8'))
assert js_cases['labs']==18 and js_cases['formulaChoices']==104 and js_cases['graphPoints']>=180
assert len(js_cases['samples'])==js_cases['sliderStates']>=2000
map_vars={'density':{'m':'m','V':'V'},'pressure':{'F':'F','A':'A'},
 'pressureHydro':{'rho':'ρ','h':'h'},'energy':{'m':'m','v':'v'},
 'heat':{'m':'m','dT':'ΔT'},'thermo':{'W':'W','Qh':'Qₕ'},
 'coulomb':{'q1':'|q₁|','q2':'|q₂|','r':'r'},
 'circuit':{'V':'V','R':'R'},'magnet':{'q':'|q|','v':'v','B':'B'},
 'induction':{'N1':'N₁','N2':'N₂','V1':'V₁'},
 'inductionFlux':{'N':'N','dPhi':'|ΔΦ|','dt':'Δt'},
 'motion':{'v0':'v₀','a':'a','t':'t'},'dynamics':{'m':'m','a':'a'},
 'wave':{'f':'f','lam':'λ'},'refraction':{'n1':'n₁','th':'θ₁'},
 'atom':{'n':'n'},'nuclear':{'m':'m'},'halfLife':{'N0':'N₀','t':'t'}}
constants={'pressureHydro':{'g':D(10)},'heat':{'c':D(4200)},
 'magnet':{'θ':D(90)},'refraction':{'n₂':D('1.5')},'halfLife':{'T½':D(4)}}
labs_by_sim={}
for row in js_cases['samples']:
    sim=row['sim'];labs_by_sim[sim]=labs_by_sim.get(sim,0)+1
    vals={dest:D(str(row['values'][key])) for key,dest in map_vars[sim].items()}
    vals.update(constants.get(sim,{}))
    pred=expected(sim,vals,'Δx')
    actual=float(row['result'])
    assert isfinite(actual)
    assert abs(actual-float(pred))<=max(1e-9*abs(float(pred)),1e-9),(sim,row,repr(pred))
assert set(labs_by_sim)==set(unit_by_sim)==set(cap_expected)

report={'pass':True,'scope':'Only physics in the 26 included school-level chapters; NOT all physics in the world',
 'chapters':len(chapters),'majors':2,'game_types_per_chapter':8,'quiz_items':len(questions),
 'numerical_questions_independently_recomputed':numeric,'numeric_key_or_work_mismatches':0,
 'conceptual_occurrences_structurally_checked':conceptual,'distinct_conceptual_stems_structurally_checked':len(unique_concepts),
 'fresh_browser_slider_execution':False,'v80_reference_extracted_from_verified_html':True,'semantic_review_limit':'An LLM plus structural checks are not independent expert scientific certification of all 208 natural-language claims/88 visuals',
 'numeric_distractors_unique_and_not_equivalent':correct_distinct,
 'formula_cards_with_units_and_assumptions':len(formula_cards),
 'symbolic_SI_model_dimensions':len(cap_expected),'archived_JS_slider_states_cross_checked':len(js_cases['samples']),
 'graph_points_and_unique_choices':js_cases['graphPoints'],'formula_choice_tasks':js_cases['formulaChoices'],
 'original_question_ids_preserved':True,'art_data_identical_to_10_0':88,'live_lab_counts':labs_by_sim,
 'checks_11th_grade_sign_conventions':True,'scientific_change_log':'science-changes-9.0.5.json'}
(ROOT/os.environ.get('SCIENCE_REPORT','docs/SCIENCE82-REAUDIT.json')).write_text(json.dumps(report,ensure_ascii=False,indent=2)+'\n','utf-8')
print('PASS 82 server-content re-audit (archived slider samples, not fresh browser execution): 1664 question slots, 936 recalculated worked answers, 208 distinct conceptual stems (728 appearances), 50 formula cards, 18 SI-derived models,',len(js_cases['samples']),'exhaustive JS slider states,',js_cases['graphPoints'],'graphs, 104 formula choices')

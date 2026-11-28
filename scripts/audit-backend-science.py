#!/usr/bin/env python3
"""Independent Decimal oracle vs compiled TypeScript, not whole-app certification."""
import json
import math
import random
import subprocess
from decimal import Decimal, localcontext
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
rng = random.Random(82)
cases = []
def add(model, inputs, result):
    cases.append({'model': model, 'inputs': inputs, 'expected': float(result)})
with localcontext() as ctx:
    ctx.prec = 45
    for _ in range(400):
        a, b, c = (rng.randint(1, 10000) for i in range(3))
        da, db, dc = map(Decimal, (a, b, c))
        add('density', {'mass': a, 'volume': b}, da / db)
        add('pressure', {'force': a, 'area': b}, da / db)
        add('kineticEnergy', {'mass': a, 'speed': b}, da * db * db / 2)
        add('heat', {'mass': a, 'specificHeat': b, 'deltaTemperature': -c}, -da * db * dc)
        add('ohmsLaw', {'voltage': -a, 'resistance': b}, -da / db)
        add('displacement', {'initialVelocity': a, 'acceleration': -b, 'time': c}, da * dc - db * dc * dc / 2)
        add('waveSpeed', {'frequency': a, 'wavelength': b}, da * db)
        # A separate high-precision Decimal exponential, not JS Math.pow.
        t, half = rng.randint(0, 100), rng.randint(1, 20)
        expected = da * (-Decimal(t) / Decimal(half) * Decimal(2).ln()).exp()
        add('halfLife', {'initialPopulation': a, 'time': t, 'halfLife': half}, expected)
js = """
import { compute, models } from './backend/dist/src/physics.js';
let data=''; for await (const part of process.stdin) data+=part;
console.log(JSON.stringify(JSON.parse(data).map(c=>compute(models[c.model],c.inputs).value)));
"""
proc = subprocess.run(['node', '--input-type=module', '-e', js], cwd=ROOT,
                      input=json.dumps(cases), text=True, capture_output=True, check=True)
actual = json.loads(proc.stdout)
assert len(actual) == len(cases)
for case, value in zip(cases, actual):
    assert math.isfinite(value) and math.isclose(value, case['expected'], rel_tol=1e-12, abs_tol=1e-12), case
report = {'scope': 'New backend calculator only; not original question bank or whole app',
          'passed': True, 'models': 8, 'independent_decimal_cases': len(cases),
          'seed': 82, 'relative_tolerance': 1e-12, 'absolute_tolerance': 1e-12,
          'expert_certification': False}
(ROOT / 'docs/BACKEND-SCIENCE-82.json').write_text(json.dumps(report, indent=2) + '\n')
print(json.dumps(report, indent=2))

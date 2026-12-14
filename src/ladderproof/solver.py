"""Exact tridiagonal nodal solution and independent-box extrema."""
from fractions import Fraction as F
from math import lcm

from .budget import Budget
from .design import checked_design

CERTIFICATE_FORMAT = 'ladderproof.certificate.v1'
ALGORITHM = 'exact-corners-v1'


def _weights(bits, resistances):
    """Return integer branch weights and their common positive denominator.

    Scaling all conductances by one factor leaves the node voltages unchanged.
    The first row of the inverse is a sequence of tridiagonal cofactors.
    See docs/model.md for the determinant recurrence.
    """
    scale = lcm(*(r.numerator for r in resistances))
    g = [scale // r.numerator * r.denominator for r in resistances]
    # Include a zero left edge and the grounded termination as the right edge.
    edge = [0] + g[bits:]
    minors = [0] * (bits + 2)
    minors[bits] = 1
    for i in reversed(range(bits)):
        diagonal = g[i] + edge[i] + edge[i + 1]
        minors[i] = diagonal * minors[i + 1] - edge[i + 1]**2 * minors[i + 2]

    path = 1
    weights = []
    for i in range(bits):
        weights.append(g[i] * path * minors[i + 1])
        path *= edge[i + 1]
    return weights, minors[0]


def _outputs(bits, resistances):
    weights, denominator = _weights(bits, resistances)
    # Increasing code order. Add a new most significant bit each round.
    values = [0]
    for weight in reversed(weights):
        values.extend([v + weight for v in values])
    return values, denominator


def _assignment(design, mask):
    values = [r.lo for r in design.resistors]
    for bit, i in enumerate(design.uncertain):
        if mask & (1 << bit):
            values[i] = design.resistors[i].hi
    return values


def analyze(design, *, budget=None):
    budget = budget or Budget()
    budget.check()
    d = checked_design(design)
    size = 1 << d.bits
    # Carry length k gives the same step whenever a code ends in k ones.
    # The higher bits cancel because the resistor assignment does not change.
    carries = [(1 << k) - 1 for k in range(d.bits)]
    low = [None] * (size + d.bits)
    high = low.copy()
    for mask in range(d.corner_count):
        budget.check()
        values, denominator = _outputs(d.bits, _assignment(d, mask))
        samples = values + [values[i + 1] - values[i] for i in carries]
        for i, x in enumerate(samples):
            a, b = low[i], high[i]
            if a is None or x * a[1] < a[0] * denominator:
                low[i] = (x, denominator, mask)
            if b is None or x * b[1] > b[0] * denominator:
                high[i] = (x, denominator, mask)

    budget.check()

    def bounds(i):
        x, dx, first = low[i]
        y, dy, last = high[i]
        return {'min': str(F(x, dx) * d.vref), 'max': str(F(y, dy) * d.vref),
                'min_corner': first, 'max_corner': last}

    codes = [{'code': i, **bounds(i)} for i in range(size)]
    by_carry = [bounds(size + k) for k in range(d.bits)]
    steps = [{'from': i, 'to': i + 1, **by_carry[(i ^ (i + 1)).bit_length() - 1]}
             for i in range(size - 1)]
    worst = min(steps, key=lambda s: F(s['min']))
    mask = worst['min_corner']
    assignment = _assignment(d, mask)
    output, divisor = _outputs(d.bits, assignment)
    step = F(worst['min'])
    witness = {
        'from': worst['from'], 'to': worst['to'], 'step': str(step), 'corner': mask,
        'from_voltage': str(F(output[worst['from']], divisor) * d.vref),
        'to_voltage': str(F(output[worst['to']], divisor) * d.vref),
        'dnl_lsb': str(step * size / d.vref - 1),
        'resistors': [{'id': r.id, 'value': str(v)} for r, v in zip(d.resistors, assignment)]
    }
    values, divisor = _outputs(d.bits, [r.nominal for r in d.resistors])
    result = {'nominal': [str(F(x, divisor) * d.vref) for x in values],
              'codes': codes, 'steps': steps, 'worst_transition': witness,
              'nondecreasing': step >= 0}
    budget.check()
    return {'format': CERTIFICATE_FORMAT, 'algorithm': ALGORITHM, 'status': 'complete',
            'design': d.to_dict(), 'corner_count': d.corner_count, 'results': result}

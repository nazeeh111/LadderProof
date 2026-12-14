"""Independent full recomputation by backward Thevenin ladder reductions.

This module deliberately imports no solver or result-aggregation implementation.
It reuses only the admitted-input parser and resource boundary.
"""
from fractions import Fraction
from math import lcm
from itertools import product
from .budget import Budget
from .design import parse_design
from .errors import Invalid, VerificationError


def _thevenin(bits, values):
    """Reduce from the termination, using a common denominator for R and V.

    Scale resistances (not conductances) to integers. For a right-hand
    equivalent R=N/D and voltage V=W/D, the path via S has resistance
    (S*D+N)/D. Parallel combination with branch B gives the recurrence below.
    W is a vector of source contributions, most significant first.
    """
    unit = lcm(*(r.denominator for r in values))
    ohms = [r.numerator * (unit // r.denominator) for r in values]
    branch, termination = ohms[bits - 1], ohms[-1]
    numerator = branch * termination
    denominator = branch + termination
    weights = [termination]
    for node in range(bits - 2, -1, -1):
        path = ohms[bits + node] * denominator + numerator
        branch = ohms[node]
        weights = [path] + [branch * w for w in weights]
        numerator = branch * path
        denominator = branch * denominator + path
    return weights, denominator


def _reduce(bits, values):
    weights, denominator = _thevenin(bits, values)
    return [Fraction(w, denominator) for w in weights]


def _code_values(coefficients, reference):
    # Independent direct binary-input sum, rather than incremental output cache.
    n=len(coefficients)
    return [reference*sum((coefficients[j] for j in range(n) if code & (1<<(n-j-1))),Fraction(0))
            for code in range(1<<n)]


def _bounded_record(value):
    # The public library receives already decoded objects, so impose structural
    # limits without serializing an attacker-controlled deeply nested object.
    pending=[(value,0)]; count=0
    while pending:
        current,depth=pending.pop(); count+=1
        if count>10_000 or depth>12: raise VerificationError('certificate exceeds structural limits')
        if isinstance(current,dict):
            if len(current)>256 or any(not isinstance(k,str) or len(k)>120 for k in current):
                raise VerificationError('certificate contains unsupported object keys')
            pending.extend((v,depth+1) for v in current.values())
        elif isinstance(current,list):
            if len(current)>256: raise VerificationError('certificate array exceeds supported model')
            pending.extend((v,depth+1) for v in current)
        elif isinstance(current,str):
            if len(current)>2000: raise VerificationError('certificate text is too large')
        elif type(current) not in (int,bool,type(None)):
            raise VerificationError('certificate contains an unsupported JSON value')
        elif type(current) is int and current.bit_length()>128:
            raise VerificationError('certificate integer is too large')


def verify(certificate, *, budget=None):
    budget=budget or Budget(); budget.check()
    _bounded_record(certificate)
    if not isinstance(certificate,dict) or set(certificate)!={'format','algorithm','status','design','corner_count','results'}:
        raise VerificationError('certificate has missing or extra fields')
    if certificate['format']!='ladderproof.certificate.v1' or certificate['algorithm']!='exact-corners-v1' or certificate['status']!='complete':
        raise VerificationError('unsupported or incomplete certificate')
    try: design=parse_design(certificate['design'])
    except Invalid as exc: raise VerificationError(f'invalid certificate design: {exc}') from exc
    if certificate['design']!=design.to_dict(): raise VerificationError('design must use its canonical exact representation')
    if type(certificate['corner_count']) is not int or certificate['corner_count']!=design.corner_count:
        raise VerificationError('corner count does not cover the complete independent interval box')
    n=design.bits; count=1<<n
    lower = [None] * (2 * count - 1)
    upper = lower.copy()
    uncertain = [i for i,r in enumerate(design.resistors) if r.lo != r.hi]
    for mask in range(1 << len(uncertain)):
        budget.check()
        resistances = [r.lo for r in design.resistors]
        for place,index in enumerate(uncertain):
            if mask & (1 << place):
                resistances[index] = design.resistors[index].hi

        # Direct sums, then all adjacent differences, including repeated carries.
        # Reference is a fixed positive factor, applied after comparing ratios.
        weights, divisor = _thevenin(n, resistances)
        values = list(map(sum, product(*((0, w) for w in weights))))
        values.extend([b - a for a, b in zip(values, values[1:])])
        for i, value in enumerate(values):
            old = lower[i]
            if old is None or value * old[1] < divisor * old[0]:
                lower[i] = value, divisor, mask
            old = upper[i]
            if old is None or value * old[1] > divisor * old[0]:
                upper[i] = value, divisor, mask
    budget.check()
    low = [Fraction(x, y) * design.vref for x, y, _ in lower]
    high = [Fraction(x, y) * design.vref for x, y, _ in upper]
    smallest = min(low[count:])
    position = low.index(smallest, count)
    worst_index = position - count
    worst_mask = lower[position][2]
    resistances = [r.lo for r in design.resistors]
    for place,index in enumerate(uncertain):
        if worst_mask & (1 << place):
            resistances[index] = design.resistors[index].hi
    worst_values = _code_values(_reduce(n, resistances), design.vref)

    def record(i):
        return {'min':str(low[i]), 'max':str(high[i]),
                'min_corner':lower[i][2], 'max_corner':upper[i][2]}

    expected={'nominal':[str(v) for v in _code_values(_reduce(n,[r.nominal for r in design.resistors]),design.vref)],
              'codes':[{'code':i, **record(i)} for i in range(count)],
              'steps':[{'from':i,'to':i+1, **record(i+count)} for i in range(count-1)],
              'nondecreasing':smallest>=0,
              'worst_transition':{'from':worst_index,'to':worst_index+1,'step':str(smallest),'corner':worst_mask,
                    'from_voltage':str(worst_values[worst_index]),'to_voltage':str(worst_values[worst_index+1]),
                    'dnl_lsb':str(smallest/(design.vref/Fraction(count))-1),
                    'resistors':[{'id':r.id,'value':str(v)} for r,v in zip(design.resistors,resistances)]}}
    # Python equality equates bool/int; require exact primitive types as well.
    def same(a,b):
        if type(a) is not type(b): return False
        if isinstance(a,dict): return a.keys()==b.keys() and all(same(a[k],b[k]) for k in a)
        if isinstance(a,list): return len(a)==len(b) and all(same(x,y) for x,y in zip(a,b))
        return a==b
    if not same(certificate['results'],expected):
        raise VerificationError('certificate results do not match independent complete recomputation')
    budget.check()
    return {'status':'verified','corner_count':design.corner_count,'bits':n,
            'nondecreasing':expected['nondecreasing'],'worst_transition':expected['worst_transition']}


def compare(before,after, *, budget=None):
    budget=budget or Budget(seconds=60)
    left=verify(before,budget=budget); right=verify(after,budget=budget)
    if left['bits']!=right['bits']: raise Invalid('comparison requires the same ladder bit count')
    budget.check()
    return {'status':'verified-comparison','before':left,'after':right,
            'minimum_step_change_volts':str(Fraction(right['worst_transition']['step'])-Fraction(left['worst_transition']['step']))}

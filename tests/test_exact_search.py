"""Differential checks against forward Kirchhoff current balance."""
import json
from fractions import Fraction as F
from itertools import product
from pathlib import Path
from random import Random
import unittest
from unittest.mock import patch

from ladderproof import analyze, chosen_certificate, make_design, search, verify
from ladderproof.errors import VerificationError

EXAMPLES = Path(__file__).resolve().parents[1] / 'examples'


def kirchhoff(ohms, sources):
    """Find Vout by forcing the final current imbalance to zero.

    Starting from a trial output, Ohm's law propagates the voltage left to
    right. The imbalance is affine, so two evaluations determine its root.
    """
    n = len(sources)

    def imbalance(voltage):
        current = 0
        for i, boundary in enumerate(sources):
            current += (voltage - boundary) / ohms[i]
            if i < n - 1:
                voltage += current * ohms[n + i]
        return current + voltage / ohms[-1]

    a = imbalance(F(0))
    return a / (a - imbalance(F(1)))


class ExactSearchTests(unittest.TestCase):
    def test_archived_certificates_replay_field_for_field(self):
        for name in ('one', 'five'):
            saved = json.loads((EXAMPLES / f'six-bit-{name}-percent.certificate.json').read_text())
            self.assertEqual(analyze(saved['design']), saved)
            self.assertEqual(verify(saved)['status'], 'verified')

    def test_rational_ladders_against_forward_current_balance(self):
        rng = Random(6401)
        for n in range(2, 7):
            design = make_design(n, '0', '17/7')
            for r in design['resistors']:
                value = F(rng.randrange(11, 1000), rng.randrange(1, 40))
                r.update(nominal=str(value), min=str(value), max=str(value))
            # Interior nominal values, interspersed fixed and variable parts.
            for i in (0, n, 2 * n - 1):
                r = design['resistors'][i]
                r.update(min=str(F(r['nominal']) * F(3, 4)), max=str(F(r['nominal']) * F(9, 8)))
            certificate = analyze(design)
            self.assertEqual(verify(certificate)['corner_count'], 8)
            columns = []
            for mask in range(8):
                endpoints = iter(('max' if mask & (1 << j) else 'min') for j in range(3))
                values = [F(r[next(endpoints)] if r['min'] != r['max'] else r['min'])
                          for r in design['resistors']]
                outputs = [kirchhoff(values, bits) for bits in product((0, F(17, 7)), repeat=n)]
                columns.append(outputs + [b - a for a, b in zip(outputs, outputs[1:])])
            records = certificate['results']
            for row, samples in zip(records['codes'] + records['steps'], zip(*columns), strict=True):
                for key, value in [('min', min(samples)), ('max', max(samples))]:
                    self.assertEqual(row[key], str(value))
                    self.assertEqual(row[key + '_corner'], samples.index(value))

    def test_six_bit_minimum_cost_and_all_earlier_rejections(self):
        request = json.loads((EXAMPLES / 'six-bit-catalog.json').read_text())
        result = search(request, max_designs=4096)
        self.assertEqual(result['status'], 'optimal')
        winner = result['selection']
        self.assertEqual(winner['cost'], '4')
        self.assertEqual(winner['indices'], [1,1,0,0,0,0,1,1,0,0,0,0])
        certificate = chosen_certificate(result)
        self.assertEqual(certificate['results']['worst_transition']['step'], '151177027/78625532039')

        # Independently rule out each cheaper or lexicographically earlier
        # choice. A single negative 31→32 step suffices for this 0 V threshold.
        checked = 0
        for choices in product((0, 1), repeat=12):
            if (sum(choices), list(choices)) >= (4, winner['indices']):
                continue
            ohms = []
            for i, (resistor, part, index) in enumerate(zip(
                    request['design']['resistors'], request['catalog'], choices)):
                sign = 1 if i in (0, 9, 10, 11) else -1
                tolerance = F(part['options'][index]['tolerance'])
                ohms.append(F(resistor['nominal']) * (1 + sign * tolerance))
            self.assertLess(kirchhoff(ohms, (1, -1, -1, -1, -1, -1)), 0)
            checked += 1
        self.assertEqual(checked, 763)
        self.assertEqual(result['work']['attempted_designs'], checked + 1)
        self.assertEqual(result['work']['verified_designs'], 2)
        self.assertEqual(result['work']['rejected_by_witness'], 762)
        self.assertEqual(result['work']['reserved_corner_solves'], 2 * (4096 * 2 + 763))

    def test_probe_disagreement_and_resource_boundaries(self):
        request = json.loads((EXAMPLES / 'tolerance-catalog.json').read_text())
        with patch('ladderproof.catalog._thevenin', return_value=([0, 0], 1)):
            with self.assertRaises(VerificationError):
                search(request)
        for cap in (1, 31, 32, 33, 34, 63, 64, 65):
            result = search(request, max_corner_solves=cap)
            self.assertLessEqual(result['work']['reserved_corner_solves'], cap)
            self.assertEqual(result['status'], 'unfinished')
            self.assertIsNone(result['selection'])
        # The exact last pair of full passes may not be spent on a probe.
        full = search(request)
        limit = full['work']['reserved_corner_solves'] - 2
        self.assertEqual(search(request, max_corner_solves=limit)['selection'], full['selection'])

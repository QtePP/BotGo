"""Negative controls for the native-window release check. No connection to a browser or service."""
from copy import deepcopy
import unittest

from assemble import portal_evidence


def fixture():
    instance = '1a2b3c4d5e6f'
    marker = '7a8b9c0d1e2f'
    sid = 'fdecba000001'
    first = {
        'other': sid,
        'native': {
            'instanceBefore': instance, 'instanceRead': instance, 'instanceAfter': instance,
            'markerBefore': marker, 'markerAfter': marker,
            'scrollBefore': 160, 'scrollAfter': 160, 'navigationBefore': 1, 'navigationAfter': 1,
            'source': 'retained', 'session': sid, 'request': '000000001122', 'apiRequest': '000000003344',
            'turn': 7, 'apiTurn': 11,
            'localReceipt': 'PG-N-000000000001', 'apiReceipt': 'PG-N-000000000002',
            'createdBefore': 2, 'createdAfter': 2, 'destroyedBefore': 0, 'destroyedAfter': 0,
            'switches': 8, 'bindings': 13, 'releases': 12, 'stale': 2, 'closedOnce': 1,
            'created': 3, 'destroyed': 3, 'finalVisible': 0,
            'run': 'DEMO-25202', 'proof': 'EVID-25202', 'noTab': 'fixture-api', 'status': 'failed',
            'events': [op + ' PG-252 ' + instance for op in ('CREATE', 'READY', 'BIND', 'HIDE', 'READ', 'BIND')],
        },
        'ambiguous': {'distinctSessions': True, 'unquotedRuns': 0, 'closedRuns': 0, 'quotedRuns': 1},
    }
    last = {'checks': ['native evidence survived restart', 'restart does not relaunch a tab']}
    return first, last


class Evidence(unittest.TestCase):
    def test_control_and_missing_evidence(self):
        first, last = fixture()
        portal_evidence(first, last)
        for key in first['native']:
            mutated = deepcopy(first)
            del mutated['native'][key]
            with self.subTest(key=key), self.assertRaises(ValueError):
                portal_evidence(mutated, last)

    def test_replay_or_cross_session(self):
        first, last = fixture()
        n = first['native']
        for key, bad in {
            'instanceRead': 'abcd1234abcd', 'markerAfter': 'abcd1234abcd', 'navigationAfter': 2,
            'scrollAfter': 0, 'createdAfter': 3, 'destroyedAfter': 1,
            'events': n['events'][:-1], 'bindings': 14, 'closedOnce': 2,
            'finalVisible': 1, 'session': n['request'], 'apiRequest': n['request'],
            'apiReceipt': n['localReceipt'], 'apiTurn': n['turn'], 'noTab': 'retained',
            'run': 'DEMO-25201', 'status': 'success', 'proof': 'EVID-25201',
        }.items():
            mutated = deepcopy(first)
            mutated['native'][key] = bad
            with self.subTest(key=key), self.assertRaises(ValueError):
                portal_evidence(mutated, last)

    def test_no_ambiguous_claim_or_automatic_reopen(self):
        first, last = fixture()
        for message in ('unquotedRuns', 'closedRuns', 'quotedRuns'):
            migrated = deepcopy(first)
            migrated['ambiguous'][message] += 1
            with self.subTest(message=message), self.assertRaises(ValueError):
                portal_evidence(migrated, last)
        with self.assertRaises(ValueError):
            portal_evidence(first, {'checks': [last['checks'][0]]})


if __name__ == '__main__':
    unittest.main()

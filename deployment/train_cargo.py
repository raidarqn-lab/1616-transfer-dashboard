"""Decode completed NvSP trains from a local config.db snapshot.

Supply --recipient with the mailbox UID. Default output is a count only.
--sql writes private import SQL to a new local file. Keep it outside the repo.
The manifest fingerprint links a report to an existing trip without exporting
the mail body, recipient, or rider IDs. Only successful robbers are named.
"""
import argparse
from collections import Counter
import hashlib
import json
import os
from pathlib import Path
import sqlite3


def require(condition, message):
    if not condition:
        raise ValueError(message)


def stack(g):
    item, count = int(g['value']['id']), g['value']['num']
    require(g['type'] == 7 and item > 0 and type(count) is int and count > 0,
            'Unsupported cargo stack')
    return item, count


def robbery_history(history, cargo, count):
    """Only attach confirmed hauls, never infer the robber from a battle flag."""
    if not count:
        return []
    raids = []
    for h in history or []:
        haul = [list(stack(g)) for g in h.get('plunderReward', [])]
        if not haul:
            continue
        raids.append(dict(name=h.get('name') or '', abbr=h.get('abbr') or '',
                          server=int(h.get('serverId') or 0), loot=haul))
    losses = Counter((s[0], s[2]) for c in cargo for s in c if s[2])
    if len(raids) != count or Counter(tuple(x) for r in raids for x in r['loot']) != losses:
        return []
    return raids


def decode(t, history=None):
    march = t['marchInfo']
    require(march['isEnd'] is True and t['buyFlag'] in (0, 1), 'Unknown train status')
    cars = sorted(march['carriageList'], key=lambda c: c['carriageId'])
    require([c['carriageId'] for c in cars] == list(range(5)), 'Incomplete train')
    owner, vip = str(t['ownerId']), str(t.get('vipInfo', {}).get('uid') or '')
    require([str(p['uid']) for p in cars[0]['passengerList']] == [owner], 'Check conductor')
    seats = []
    cargo = []
    for i, car in enumerate(cars):
        require(car['seatNum'] == (7 if i else 1), 'Unsupported carriage')
        if i:
            seats.extend(f"{p['uid']}:{i}" for p in car['passengerList']
                         if str(p['uid']) not in (owner, vip))
        goods = car['trainGoods']
        full = list(map(stack, goods['full']))
        robbed = Counter(map(stack, car['plunder']))
        kept = Counter(map(stack, goods['cur']))
        require(goods['multiple'] == 1 and len(full) == 6 and Counter(full) == robbed + kept,
                'Check original, plunder and retained stacks')
        # Retain slot order. Equal stacks are interchangeable if only one is lost.
        slots = []
        for pair in full:
            item, count = pair
            lost = count if robbed[pair] else 0
            if lost:
                robbed[pair] -= 1
            slots.append([item, count, lost, count-lost])
        cargo.append(slots)
    raids = march['robTimes']
    require(type(raids) is int and raids >= 0 and
            bool(raids) == any(s[2] for c in cargo for s in c), 'Check robbery count')
    picks = t.get('vipInfo', {}).get('vipReward')
    if picks is not None:
        require(vip and len(picks) == 2 and len(set(picks)) == 2 and
                all(i in (1, 2, 3, 4) for i in picks), 'Unknown VIP carriage selection')
    identity = '|'.join([str(t['uuid']), str(t['sendTime']), owner, vip, ','.join(sorted(seats))])
    return dict(id=str(t['uuid']), manifest=hashlib.sha256(identity.encode()).hexdigest(),
                paid=bool(t['buyFlag']), robberies=raids, cars=cargo, vipCars=picks,
                raids=robbery_history(history, cargo, raids))


def reports(db, recipient):
    result = {}
    for (body,) in db.execute('select contents from MailData where mailId=60306 and toUser=?',
                              (recipient,)):
        obj = json.loads(body)['obj']
        t = obj['trainObj']
        if t['serverId'] != 1616 or t['abbr'] != 'NvSP' or not t['marchInfo']['isEnd']:
            continue
        record = decode(t, obj.get('history'))
        require(result.setdefault(record['id'], record) == record, 'Conflicting train reports')
    return list(result.values())


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('snapshot', type=Path)
    parser.add_argument('--recipient', required=True)
    parser.add_argument('--sql', type=Path)
    args = parser.parse_args()
    with sqlite3.connect(args.snapshot.resolve().as_uri()+'?mode=ro', uri=True) as db:
        batch = reports(db, args.recipient)
    print(len(batch), 'trains,', sum(t['robberies'] for t in batch), 'reported robberies')
    if args.sql:
        require(batch, 'No matching completed reports')
        require(Path(__file__).resolve().parents[1] not in args.sql.resolve().parents,
                'Choose a private destination outside the repository')
        data = json.dumps(batch, separators=(',', ':')).replace("'", "''")
        with os.fdopen(os.open(args.sql, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600), 'w') as f:
            f.write("select nova_evidence_private.import_train_cargo('" + data + "'::jsonb) as added;\n")

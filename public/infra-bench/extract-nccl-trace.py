#!/usr/bin/env python3
"""Preserve the last four AllReduce kernels on each local rank from a two-GPU nvprof capture."""
import argparse
import csv
from decimal import Decimal
from hashlib import sha256
import json
from pathlib import Path
import re


def extract(path, source):
    lines=path.read_text().splitlines()
    start=next(i for i,s in enumerate(lines) if s.startswith('"Start","Duration",'))
    rows=csv.DictReader(lines[start:])
    units=next(rows)
    if units['Start']!='us' or units['Duration']!='us':
        raise ValueError('expected microseconds')
    ranks={0:[],1:[]}
    for row in rows:
        if 'AllReduce' not in row['Name']:
            continue
        which=re.search(r'\((\d+)\)$',row['Device'])
        if which and int(which.group(1)) in ranks:
            ranks[int(which.group(1))].append(row)
    if min(map(len,ranks.values()))<4:
        raise ValueError('missing kernel events; inspect raw vendor names for this NCCL build')
    # CUDA_VISIBLE_DEVICES=0,1 maps device 0 and 1 to the two logical ranks.
    selected={rank:sorted(items,key=lambda r:Decimal(r['Start']))[-4:] for rank,items in ranks.items()}
    epoch=min(Decimal(row['Start']) for rs in selected.values() for row in rs)
    events=[{'rank':rank,'bucket':i,'start_us':float(Decimal(row['Start'])-epoch),
             'duration_us':float(row['Duration']),'name':row['Name'],
             'grid':[int(row[f'Grid {a}']) for a in 'XYZ'],
             'block':[int(row[f'Block {a}']) for a in 'XYZ']}
            for rank,rs in selected.items() for i,row in enumerate(rs)]
    return {'schema':1,'experiment':'nccl-bucket-trace','bytes_per_rank':1048576,'buckets':4,
            'source_sha256':sha256(source.read_bytes()).hexdigest(),
            'collector_sha256':sha256(Path(__file__).read_bytes()).hexdigest(),'events':events}


if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('trace',type=Path)
    parser.add_argument('--source',type=Path,default=Path(__file__).with_name('nccl-buckets.cu'))
    parser.add_argument('--out',type=Path,required=True)
    args=parser.parse_args()
    args.out.write_text(json.dumps(extract(args.trace,args.source),indent=2)+'\n')

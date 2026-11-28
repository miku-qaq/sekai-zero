"""复算固定版本 nano-vllm 的四组小例。可选 --source-root 核对本地 Git 对象中的函数与调用。"""
import argparse
import ast
from pathlib import Path
import subprocess


COMMIT = 'bb823b3e06983d71485a8e1f23715ebd87d98ef8'
# 文件、类、方法、起始行，以及其函数体必须直接出现的调用。
PATHS = {
    'engine': [
        ('engine/llm_engine', 'LLMEngine', 'generate', 60, ['self.add_request', 'self.step']),
        ('engine/llm_engine', 'LLMEngine', 'step', 49, ['self.scheduler.schedule', 'self.model_runner.call', 'self.scheduler.postprocess']),
        ('models/qwen3', 'Qwen3Attention', 'forward', 72, ['self.qkv_proj', 'self.rotary_emb', 'self.attn', 'self.o_proj']),
    ],
    'scheduler': [
        ('engine/scheduler', 'Scheduler', 'schedule', 25, ['self.block_manager.can_allocate', 'self.preempt', 'self.block_manager.may_append']),
        ('engine/scheduler', 'Scheduler', 'postprocess', 81, ['self.block_manager.hash_blocks', 'seq.append_token']),
    ],
    'blocks': [
        ('engine/block_manager', 'BlockManager', 'can_allocate', 58, ['self.compute_hash']),
        ('engine/block_manager', 'BlockManager', 'allocate', 75, ['self._allocate_block']),
        ('engine/block_manager', 'BlockManager', 'deallocate', 94, ['self._deallocate_block']),
        ('engine/block_manager', 'BlockManager', 'hash_blocks', 110, ['block.update']),
    ],
    'runner': [
        ('engine/model_runner', 'ModelRunner', 'prepare_prefill', 129, ['self.prepare_block_tables', 'set_context']),
        ('engine/model_runner', 'ModelRunner', 'run', 214, ['self.prepare_prefill', 'self.prepare_decode', 'self.run_model']),
        ('engine/model_runner', 'ModelRunner', 'run_model', 196, ['graph.replay']),
        ('layers/attention', 'Attention', 'forward', 59, ['store_kvcache', 'flash_attn_varlen_func', 'flash_attn_with_kvcache']),
    ],
}


def verify(root, case):
    for file, cls_name, method_name, line, required_calls in PATHS[case]:
        path = f'nanovllm/{file}.py'
        src = subprocess.check_output(['git', '-C', str(root), 'show', f'{COMMIT}:{path}'], text=True)
        cls = next(node for node in ast.parse(src).body if isinstance(node, ast.ClassDef) and node.name == cls_name)
        method = next(node for node in cls.body if isinstance(node, ast.FunctionDef) and node.name == method_name)
        calls = {ast.unparse(node.func) for node in ast.walk(method) if isinstance(node, ast.Call)}
        assert method.lineno == line and set(required_calls) <= calls, (path, method_name, calls)
        print(f'{path}:{line} {cls_name}.{method_name}: {", ".join(required_calls)}')


def engine():
    # LLMEngine.generate 按 seq_id 还原输入顺序。
    batches_of_finished = [[(1, [91])], [], [(0, [71, 72, 73])]]
    results = dict(item for step in batches_of_finished for item in step)
    restored = [results[i] for i in sorted(results)]
    assert restored == [[71, 72, 73], [91]]
    return f'order of completion=[1,0], returned token lists={restored}'


def scheduler():
    # 上游只允许本轮首条请求做部分 prefill；每轮只跑一个阶段。
    remaining = [5, 2]
    rows = []
    while any(remaining):
        budget, batch = 3, []
        for i, need in enumerate(remaining):
            if not need:
                continue
            if budget == 0 or (need > budget and batch):
                break
            take = min(budget, need)
            remaining[i] -= take
            budget -= take
            batch.append((i, take))
        rows.append(batch)
    assert rows == [[(0, 3)], [(0, 2)], [(1, 2)]]
    return f'prefill batches={rows}; first decode can follow the three prefill rounds'


def blocks():
    size = 256
    reuse = []
    for length in (255, 256, 257, 512, 513):
        blocks_needed = (length + size - 1) // size
        # 所有可查前缀均命中；can_allocate 特意排除最后一个逻辑块。
        hit_tokens = (blocks_needed - 1) * size
        reuse.append((length, hit_tokens, length - hit_tokens))
    assert reuse == [(255, 0, 255), (256, 0, 256), (257, 256, 1), (512, 256, 256), (513, 512, 1)]
    return f'(length, hit, compute)={reuse}'


def runner():
    size = 256
    # A 写位置 254、255、256，B 写位置 0。位置映射沿逻辑页表。
    tables = [[3, 1], [5]]
    starts, counts = [254, 0], [3, 1]
    slots, cu_q, cu_k = [], [0], [0]
    for table, start, count in zip(tables, starts, counts):
        cu_q.append(cu_q[-1] + count)
        cu_k.append(cu_k[-1] + start + count)
        slots.extend(table[pos // size] * size + pos % size for pos in range(start, start + count))
    assert slots == [1022, 1023, 256, 1280] and cu_q == [0, 3, 4] and cu_k == [0, 257, 258]
    return f'slots={slots}, cu_q={cu_q}, cu_k={cu_k}'


if __name__ == '__main__':
    cases = {'engine': engine, 'scheduler': scheduler, 'blocks': blocks, 'runner': runner}
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('case', choices=[*cases, 'all'], nargs='?', default='all')
    parser.add_argument('--source-root', type=Path, help='含指定 Git 提交的本地 nano-vllm 仓库')
    args = parser.parse_args()
    for name, run in cases.items():
        if args.case in ('all', name):
            print(f'{name}: {run()}')
            if args.source_root:
                verify(args.source_root, name)

"""逐轮跟踪 token 预算和 KV 行预留。轮次没有实际时长。"""
import argparse
from dataclasses import dataclass


@dataclass(frozen=True)
class Request:
    name: str
    arrival: int
    prompt: int
    outputs: int

    @property
    def reservation(self):
        return self.prompt + self.outputs - 1


@dataclass
class State:
    request: Request
    cached_prompt: int = 0
    emitted: int = 0


def schedule(requests, budget, capacity, chunked):
    pending = sorted(requests, key=lambda r: r.arrival)
    if budget < 1 or capacity < 1 or len({r.name for r in pending}) != len(pending):
        raise ValueError('positive budgets and unique names required')
    for req in pending:
        if min(req.prompt, req.outputs) < 1 or req.arrival < 0 or req.reservation > capacity:
            raise ValueError(f'{req.name}: invalid size, arrival, or KV reservation')
        if not chunked and req.prompt > budget:
            raise ValueError(f'{req.name}: full prompt exceeds token budget')
    active, trace, first, last = [], [], {}, {}
    step = 0
    while pending or active:
        reserved = sum(s.request.reservation for s in active)
        while pending and pending[0].arrival <= step and reserved + pending[0].reservation <= capacity:
            req = pending.pop(0)
            active.append(State(req))
            reserved += req.reservation
        remaining, actions = budget, []
        # 每轮优先解码。刚拿到首 token 的请求要等下一轮再解码。
        for state in active:
            if remaining and state.emitted:
                state.emitted += 1
                remaining -= 1
                actions.append(f'{state.request.name}:D1')
        for state in active:
            if state.emitted or not remaining:
                continue
            need = state.request.prompt - state.cached_prompt
            if not chunked and need > remaining:
                continue
            take = min(need, remaining)
            state.cached_prompt += take
            remaining -= take
            actions.append(f'{state.request.name}:P{take}')
            if state.cached_prompt == state.request.prompt:
                state.emitted = 1
                first[state.request.name] = step
        # 已发出的最后一个 token 尚未作为输入写入 KV。本轮结束时统一归还。
        live = sum(s.cached_prompt + max(0, s.emitted - 1) for s in active)
        assert 0 <= live <= reserved <= capacity and 0 <= remaining <= budget
        for state in active:
            if state.emitted == state.request.outputs:
                last[state.request.name] = step
        trace.append((step, actions, budget - remaining, live, reserved))
        active = [s for s in active if s.emitted < s.request.outputs]
        step += 1
    return trace, first, last


EXAMPLE = [Request('A', 0, 2, 4), Request('B', 1, 4, 2)]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--capacity', type=int, default=10, help='KV 行预算')
    parser.add_argument('--budget', type=int, default=4, help='每轮 token 预算')
    parser.add_argument('--whole-prompt', action='store_true', help='提示词必须整段调度')
    args = parser.parse_args()
    trace, first, last = schedule(EXAMPLE, 4, 10, True)
    assert [r[2] for r in trace] == [2, 4, 2, 2]
    assert [r[3] for r in trace] == [2, 6, 8, 10]
    assert first == {'A': 0, 'B': 2} and last == {'A': 3, 'B': 3}
    for capacity, chunked in [(10, False), (9, True)]:
        _, first, last = schedule(EXAMPLE, 4, capacity, chunked)
        assert first['B'] == 4 and last['B'] == 5
    _, first, last = schedule([Request('X', 2, 1, 1)], 1, 1, True)
    assert first == last == {'X': 2}
    try:
        trace, first, last = schedule(EXAMPLE, args.budget, args.capacity, not args.whole_prompt)
    except ValueError as exc:
        parser.error(str(exc))
    for step, actions, used, live, reserved in trace:
        print(f'step {step}: {", ".join(actions) or "idle"} | tokens={used}, KV live={live}, reserved={reserved}')
    print(f'first={first}, last={last}')


if __name__ == '__main__':
    main()

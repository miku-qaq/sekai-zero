"""Check explicit sampling units and inspect state actually stored by CPU AdamW."""
from statistics import mean
import torch


def gaps(timestamps):
    return [b - a for a, b in zip(timestamps, timestamps[1:])]


if __name__ == "__main__":
    # One token per event. Milliseconds from request start, no trailing EOS event.
    streams = [[10, 30], [15, 17, 19, 21, 23]]
    gaps_by_request = [gaps(row) for row in streams]
    request_avg = mean(mean(row) for row in gaps_by_request)
    gap_avg = mean(g for row in gaps_by_request for g in row)
    assert request_avg == 11 and gap_avg == 5.6
    param = torch.nn.Parameter(torch.ones(8, dtype=torch.float32))
    opt = torch.optim.AdamW([param], lr=0.01, amsgrad=False, foreach=False)
    assert len(opt.state) == 0
    param.sum().backward()
    opt.step()
    state = opt.state[param]
    tensor_bytes = {k: v.numel()*v.element_size() for k, v in state.items() if torch.is_tensor(v)}
    assert tensor_bytes["exp_avg"] == tensor_bytes["exp_avg_sq"] == 32
    assert state["step"].numel() == 1
    print(f"request_TPOT_mean={request_avg} pooled_ITL_mean={gap_avg}")
    print(f"PASS moment_bytes=64 step_bytes={tensor_bytes['step']} parameter_bytes={param.numel()*param.element_size()}")

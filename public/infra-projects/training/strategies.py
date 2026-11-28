"""Training steps share one decoder and one global valid-token objective."""
import copy

import torch
import torch.distributed as dist
from torch.nn import functional as F
from torch.nn.utils import parameters_to_vector
from torch.utils.checkpoint import checkpoint

from model import (WIDTH, LR, MOMENTUM, samples, summed_loss, optimizer,
                   reference_step, compare_state, initial)
from tensor_parallel import TensorDecoder


def single(device, recompute=False, amp=False):
    model, oracle = initial(device), initial(device)
    optim, ref_optim = optimizer(model), optimizer(oracle)
    for step in range(2):
        token, target = samples(step, device)
        optim.zero_grad(set_to_none=True)
        with torch.autocast(device_type=device.type, dtype=torch.bfloat16, enabled=amp):
            activation = model.front(token)
            logits = (checkpoint(model.back, activation, use_reentrant=False)
                      if recompute else model.back(activation))
            valid = (target != -100).sum()
            loss = summed_loss(logits.float(), target) / valid
        loss.backward()
        optim.step()
        expected, ref_loss = reference_step(oracle, ref_optim, step, device)
        if amp:
            # Compare a different arithmetic path to FP32, not to rounded labels.
            torch.testing.assert_close(logits.float(), expected, rtol=.05, atol=.035)
            torch.testing.assert_close(loss, ref_loss, rtol=.01, atol=.01)
            for actual, wanted in zip(model.parameters(), oracle.parameters()):
                torch.testing.assert_close(actual, wanted, rtol=.01, atol=.001)
        else:
            torch.testing.assert_close(logits, expected)
            compare_state(model, oracle)
    return f"2 updates, valid={valid.item()}, logits={list(logits.shape)}, loss={loss.item():.6f}"


def mesh_groups(tp):
    world, rank = dist.get_world_size(), dist.get_rank()
    if world % tp:
        raise ValueError("world size must be divisible by TP")
    # All processes create all groups in the same order. Duplicates span rows.
    replicas = world // tp
    for replica in range(replicas):
        ranks = list(range(replica * tp, (replica + 1) * tp))
        group = dist.new_group(ranks)
        if rank in ranks:
            tensor_group = group
    for lane in range(tp):
        ranks = list(range(lane, world, tp))
        group = dist.new_group(ranks)
        if rank in ranks:
            data_group = group
    return rank // tp, replicas, tensor_group, data_group


def replicas_step(device, tp):
    replica, copies, tensor_group, data_group = mesh_groups(tp)
    reference = initial(device)
    ref_optim = optimizer(reference)
    model = TensorDecoder(reference, tensor_group) if tp > 1 else copy.deepcopy(reference)
    optim = optimizer(model)
    for step in range(2):
        ids, labels = samples(step, device)
        rows = torch.arange(replica, ids.size(0), copies, device=device)
        x, y = ids[rows], labels[rows]
        count = (y != -100).sum()
        dist.all_reduce(count, group=data_group)
        optim.zero_grad(set_to_none=True)
        logits = model(x)
        (summed_loss(logits, y) / count).backward()
        for p in model.parameters():
            if copies > 1:
                dist.all_reduce(p.grad, group=data_group)  # SUM, exactly one division above.
        optim.step()
        expected, _ = reference_step(reference, ref_optim, step, device)
        torch.testing.assert_close(logits, expected[rows], rtol=3e-5, atol=2e-6)
        if tp > 1:
            model.check(reference)
        else:
            compare_state(model, reference)
    return f"2 updates, DP={copies} TP={tp}, global valid={count.item()}"


def pipeline(device):
    if dist.get_world_size() != 2:
        raise ValueError("the two-stage lab needs exactly 2 ranks")
    rank = dist.get_rank()
    model = initial(device)
    stage = model.front if rank == 0 else model.back
    del model  # production path retains only its own stage; oracle is for validation.
    reference = initial(device)
    optim, ref_optim = optimizer(stage), optimizer(reference)
    for step in range(2):
        ids, labels = samples(step, device)
        count = (labels != -100).sum()
        optim.zero_grad(set_to_none=True)
        pending, outputs = [], []
        microbatches = list(zip(ids.split(2), labels.split(2)))
        for x, y in microbatches:
            if rank == 0:
                a = stage(x)
                dist.send(a.detach().contiguous(), dst=1)
                pending.append(a)
            else:
                a = torch.empty((*x.shape, WIDTH), device=device)
                dist.recv(a, src=0)
                a.requires_grad_()
                out = stage(a)
                outputs.append(out.detach())
                pending.append((a, summed_loss(out, y) / count))
        for item in reversed(pending):
            if rank == 1:
                a, loss = item
                loss.backward()
                dist.send(a.grad.contiguous(), dst=0)
            else:
                grad = torch.empty_like(item)
                dist.recv(grad, src=1)
                item.backward(grad)
        optim.step()
        expected, _ = reference_step(reference, ref_optim, step, device)
        compare_state(stage, reference.front if rank == 0 else reference.back)
        if rank == 1:
            torch.testing.assert_close(torch.cat(outputs), expected, rtol=3e-5, atol=2e-6)
    return "2 updates, PP=2 microbatch rows=[2,2,1], boundary=[b,5,8]"


def sharded(device):
    rank, world = dist.get_rank(), dist.get_world_size()
    reference = initial(device)
    ref_optim = optimizer(reference)
    template = initial(device)
    shapes = [(name, tuple(p.shape), p.numel()) for name, p in template.named_parameters()]
    initial_flat = parameters_to_vector(template.parameters()).detach()
    width = (initial_flat.numel() + world - 1) // world
    padding = world * width - initial_flat.numel()
    owned = F.pad(initial_flat, (0, padding)).view(world, width)[rank].clone()
    velocity = torch.zeros_like(owned)
    del template, initial_flat
    # A meta-device module carries operators and shapes, not full persistent weights.
    from model import Decoder
    with torch.device("meta"):
        skeleton = Decoder()
    for step in range(2):
        ids, targets = samples(step, device)
        x, y = ids[rank::world], targets[rank::world]
        count = (y != -100).sum()
        dist.all_reduce(count)
        full = torch.empty(world * width, device=device)
        dist.all_gather_into_tensor(full, owned)
        named = {}
        offset = 0
        for name, shape, numel in shapes:
            named[name] = full[offset:offset+numel].view(shape).detach().requires_grad_()
            offset += numel
        logits = torch.func.functional_call(skeleton, named, (x,))
        (summed_loss(logits, y) / count).backward()
        grads = F.pad(torch.cat([p.grad.flatten() for p in named.values()]), (0, padding))
        grad = torch.empty_like(owned)
        dist.reduce_scatter_tensor(grad, grads)
        velocity.mul_(MOMENTUM).add_(grad)
        owned.add_(velocity, alpha=-LR)
        expected, _ = reference_step(reference, ref_optim, step, device)
        torch.testing.assert_close(logits, expected[rank::world], rtol=3e-5, atol=2e-6)
        expected_shard = F.pad(parameters_to_vector(reference.parameters()).detach(),
                               (0, padding)).view(world, width)[rank]
        torch.testing.assert_close(owned, expected_shard, rtol=3e-5, atol=2e-6)
        del named, full, grads, logits
    return f"2 updates, owned parameter elements={width}, padding={padding}, cache released"

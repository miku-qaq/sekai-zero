"""阶段三至四。分配按目的进程排队，逆交换的梯度流回原始行。"""
from dataclasses import dataclass, field

import torch
import torch.distributed as dist

from layers import EXPERTS, TOP_K


@dataclass
class Transfer:
    # 异步路径中的输入在通信结束前必须保持存活且不可修改。
    work: list = field(default_factory=list)
    inputs: list = field(default_factory=list)

    def exchange(self, send_tensor, send, recv, async_op):
        output = send_tensor.new_empty((sum(recv), *send_tensor.shape[1:]))
        packed = send_tensor.contiguous()
        work = dist.all_to_all_single(output, packed, recv, send, async_op=async_op)
        if async_op:
            self.work.append(work)
            self.inputs.append(packed)
        return output

    def finish(self):
        for handle in self.work:
            handle.wait()
        self.work.clear()
        self.inputs.clear()


class AllToAll(torch.autograd.Function):
    @staticmethod
    def forward(ctx, rows, send, recv, transfer, async_op):
        ctx.send, ctx.recv = send, recv
        return transfer.exchange(rows, send, recv, async_op)

    @staticmethod
    def backward(ctx, upstream):
        result = Transfer().exchange(upstream, ctx.recv, ctx.send, False)
        return result, None, None, None, None


@dataclass
class Plan:
    order: torch.Tensor
    send: list
    recv: list
    local_ids: torch.Tensor


def make_plan(ids):
    local_experts = EXPERTS // dist.get_world_size()
    owners = ids.flatten() // local_experts
    order = owners.argsort(stable=True)
    send = torch.bincount(owners, minlength=dist.get_world_size())
    recv = torch.empty_like(send)
    dist.all_to_all_single(recv, send)
    return Plan(order, send.tolist(), recv.tolist(), ids.flatten()[order] % local_experts)


def start(x, plan, asynchronous):
    transfer = Transfer()
    packed = x.repeat_interleave(TOP_K, 0)[plan.order]
    rows = AllToAll.apply(packed, plan.send, plan.recv, transfer, asynchronous)
    ids = transfer.exchange(plan.local_ids, plan.send, plan.recv, asynchronous)
    return transfer, rows, ids


def restore(z, plan, gates):
    returned = AllToAll.apply(z, plan.recv, plan.send, Transfer(), False)
    branches = returned[plan.order.argsort()].reshape(len(gates), TOP_K, z.shape[-1])
    return (branches * gates[:, :, None]).sum(1)

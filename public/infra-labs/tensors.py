"""CPU PyTorch. A nonzero storage offset, a non-contiguous view, and a broadcast gradient."""
import torch


def main():
    x = torch.arange(12, dtype=torch.float64).reshape(3, 4)
    tile = x[1:, 1:].T
    assert tile.shape == (3, 2) and tile.stride() == (1, 4)
    assert tile.storage_offset() == 5
    assert tile.untyped_storage().data_ptr() == x.untyped_storage().data_ptr()
    for i in range(3):
        for j in range(2):
            assert tile[i, j] == x.flatten()[5 + i + 4*j]

    compact = tile.contiguous()
    assert compact.stride() == (2, 1)
    assert compact.untyped_storage().data_ptr() != tile.untyped_storage().data_ptr()
    b = torch.tensor([1., -1.], dtype=x.dtype, requires_grad=True)
    expanded = b.expand_as(tile)
    assert expanded.stride() == (0, 1)
    loss = (tile + b).square().sum()
    loss.backward()
    torch.testing.assert_close(b.grad, torch.tensor([42., 54.], dtype=x.dtype))
    print(f"tile={tile.tolist()} stride={tile.stride()} offset={tile.storage_offset()}")
    print(f"broadcast stride={expanded.stride()} db={b.grad.tolist()}")


if __name__ == "__main__":
    main()

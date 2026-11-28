"""Apply ordered merges to existing symbols and preserve UTF-8 round trips."""
def merge(symbols, ranks):
    symbols = list(symbols)
    while len(symbols) > 1:
        pairs = set(zip(symbols, symbols[1:]))
        allowed = pairs.intersection(ranks)
        if not allowed:
            break
        selected = min(allowed, key=ranks.__getitem__)
        i, result = 0, []
        while i < len(symbols):
            if tuple(symbols[i:i+2]) == selected:
                result.append(symbols[i] + symbols[i+1])
                i += 2
            else:
                result.append(symbols[i])
                i += 1
        symbols = result
    return symbols


if __name__ == "__main__":
    rules = {(b'a', b'b'): 0, (b'ab', b'a'): 1}
    for word in ("abab", "aba", "图a", "🙂ab", ""):
        data = word.encode("utf-8")
        tokens = merge([bytes([b]) for b in data], rules)
        assert b"".join(tokens).decode("utf-8") == word
        if word == "abab":
            assert tokens == [b"ab", b"ab"]
        if word == "aba":
            assert tokens == [b"aba"]
        print(f"{word!r} bytes={len(data)} tokens={len(tokens)}")
    print("PASS ordered merges and UTF-8 round trips")

import statistics

def summarize(samples_ms):
    """Percentile summary for a list of latencies in milliseconds."""
    xs = sorted(samples_ms)
    n = len(xs)
    def pct(p):
        if n == 1:
            return xs[0]
        k = (n - 1) * p / 100
        lo, hi = int(k), min(int(k) + 1, n - 1)
        return xs[lo] + (xs[hi] - xs[lo]) * (k - lo)
    return {
        "n": n,
        "min": round(xs[0], 1),
        "p50": round(pct(50), 1),
        "p95": round(pct(95), 1),
        "p99": round(pct(99), 1),
        "max": round(xs[-1], 1),
        "mean": round(statistics.fmean(xs), 1),
        "stdev": round(statistics.pstdev(xs), 1) if n > 1 else 0.0,
    }

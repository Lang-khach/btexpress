/**
 * Giới hạn số lần tra cứu theo cửa sổ thời gian cố định, lưu trong bộ nhớ.
 * Đủ cho một instance; nếu chạy nhiều replica nên chuyển sang Redis.
 */
export class FixedWindowRateLimiter {
    private hits = new Map<string, { count: number; resetAt: number }>();

    constructor(
        private readonly maxRequests: number,
        private readonly windowMs: number,
        private readonly now: () => number = Date.now,
    ) {}

    /** Trả về số giây cần chờ nếu vượt giới hạn, hoặc 0 nếu được phép. */
    consume(key: string): number {
        const now = this.now();
        const entry = this.hits.get(key);
        if (!entry || entry.resetAt <= now) {
            this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
            this.cleanup(now);
            return 0;
        }
        if (entry.count >= this.maxRequests) {
            return Math.ceil((entry.resetAt - now) / 1000);
        }
        entry.count++;
        return 0;
    }

    private cleanup(now: number) {
        if (this.hits.size < 10_000) {
            return;
        }
        for (const [key, entry] of this.hits) {
            if (entry.resetAt <= now) {
                this.hits.delete(key);
            }
        }
    }
}

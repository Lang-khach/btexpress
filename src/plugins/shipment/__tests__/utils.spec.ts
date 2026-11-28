import { describe, expect, it } from 'vitest';

import { maskName, maskPhone } from '../utils/mask';
import { FixedWindowRateLimiter } from '../utils/rate-limiter';

describe('Che thông tin cá nhân', () => {
    it('che tên', () => {
        expect(maskName('Nguyễn Văn An')).toBe('N***** V** A*');
        expect(maskName('  Bình ')).toBe('B***');
        expect(maskName('A')).toBe('A*');
        expect(maskName('')).toBe('');
        expect(maskName(null)).toBe('');
    });

    it('che số điện thoại', () => {
        expect(maskPhone('0987654321')).toBe('098****321');
        expect(maskPhone('+84 987 654 321')).toBe('849*****321');
        expect(maskPhone('12345')).toBe('*****');
        expect(maskPhone('')).toBe('');
    });
});

describe('Giới hạn tần suất', () => {
    it('chặn khi vượt giới hạn và mở lại sau cửa sổ thời gian', () => {
        let now = 0;
        const limiter = new FixedWindowRateLimiter(3, 60_000, () => now);
        expect(limiter.consume('ip')).toBe(0);
        expect(limiter.consume('ip')).toBe(0);
        expect(limiter.consume('ip')).toBe(0);
        expect(limiter.consume('ip')).toBe(60);
        expect(limiter.consume('other')).toBe(0);
        now = 30_000;
        expect(limiter.consume('ip')).toBe(30);
        now = 60_000;
        expect(limiter.consume('ip')).toBe(0);
    });
});

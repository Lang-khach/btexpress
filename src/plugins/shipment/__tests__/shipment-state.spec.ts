import { describe, expect, it } from 'vitest';

import {
    canTransition,
    checkTransition,
    getNextStatuses,
    SHIPMENT_STATUSES,
    SHIPMENT_TRANSITIONS,
} from '../shipment-state';

describe('Máy trạng thái vận đơn', () => {
    it('có đúng 7 trạng thái', () => {
        expect(SHIPMENT_STATUSES).toHaveLength(7);
        expect(Object.keys(SHIPMENT_TRANSITIONS).sort()).toEqual([...SHIPMENT_STATUSES].sort());
    });

    it('cho phép đi hết luồng chính', () => {
        const path = ['CREATED', 'RECEIVED_CN', 'IN_TRANSIT', 'ARRIVED_VN', 'OUT_FOR_DELIVERY', 'DELIVERED'] as const;
        for (let i = 0; i < path.length - 1; i++) {
            expect(canTransition(path[i], path[i + 1])).toBe(true);
        }
    });

    it('không cho nhảy cóc hoặc đi lùi', () => {
        expect(canTransition('CREATED', 'IN_TRANSIT')).toBe(false);
        expect(canTransition('IN_TRANSIT', 'RECEIVED_CN')).toBe(false);
        expect(canTransition('CREATED', 'DELIVERED')).toBe(false);
    });

    it('giao thất bại được trả về kho Việt Nam', () => {
        expect(canTransition('OUT_FOR_DELIVERY', 'ARRIVED_VN')).toBe(true);
    });

    it('huỷ được trước khi giao, không huỷ được khi đang giao hoặc đã giao', () => {
        for (const s of ['CREATED', 'RECEIVED_CN', 'IN_TRANSIT', 'ARRIVED_VN'] as const) {
            expect(canTransition(s, 'CANCELLED')).toBe(true);
        }
        expect(canTransition('OUT_FOR_DELIVERY', 'CANCELLED')).toBe(false);
        expect(canTransition('DELIVERED', 'CANCELLED')).toBe(false);
    });

    it('trạng thái cuối không có bước tiếp', () => {
        expect(getNextStatuses('DELIVERED')).toEqual([]);
        expect(getNextStatuses('CANCELLED')).toEqual([]);
    });

    it('trả thông báo lỗi tiếng Việt', () => {
        const same = checkTransition('CREATED', 'CREATED');
        expect(same.ok).toBe(false);
        const bad = checkTransition('CREATED', 'DELIVERED');
        expect(bad.ok).toBe(false);
        if (!bad.ok) {
            expect(bad.message).toContain('Không thể chuyển');
            expect(bad.message).toContain('Đã nhập kho Trung Quốc');
        }
        const final = checkTransition('DELIVERED', 'ARRIVED_VN');
        expect(!final.ok && final.message).toContain('trạng thái cuối');
        expect(checkTransition('CREATED', 'RECEIVED_CN')).toEqual({ ok: true });
    });
});

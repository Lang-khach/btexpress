/**
 * Vòng đời vận đơn (máy trạng thái hữu hạn - 7 trạng thái).
 *
 *   CREATED ──► RECEIVED_CN ──► IN_TRANSIT ──► ARRIVED_VN ──► OUT_FOR_DELIVERY ──► DELIVERED
 *      │             │              │               │  ▲               │
 *      └─────────────┴──────────────┴───────────────┴──┼───────────────┘ (giao thất bại → về lại kho VN)
 *                                   ▼
 *                               CANCELLED
 *
 * File này không phụ thuộc Vendure/TypeORM để có thể kiểm thử độc lập.
 */
export const SHIPMENT_STATUSES = [
    'CREATED',
    'RECEIVED_CN',
    'IN_TRANSIT',
    'ARRIVED_VN',
    'OUT_FOR_DELIVERY',
    'DELIVERED',
    'CANCELLED',
] as const;

export type ShipmentStatus = (typeof SHIPMENT_STATUSES)[number];

export const SHIPMENT_STATUS_LABELS: Record<ShipmentStatus, string> = {
    CREATED: 'Mới tạo',
    RECEIVED_CN: 'Đã nhập kho Trung Quốc',
    IN_TRANSIT: 'Đang vận chuyển về Việt Nam',
    ARRIVED_VN: 'Đã về kho Việt Nam',
    OUT_FOR_DELIVERY: 'Đang giao hàng',
    DELIVERED: 'Đã giao hàng',
    CANCELLED: 'Đã huỷ',
};

export const SHIPMENT_TRANSITIONS: Record<ShipmentStatus, readonly ShipmentStatus[]> = {
    CREATED: ['RECEIVED_CN', 'CANCELLED'],
    RECEIVED_CN: ['IN_TRANSIT', 'CANCELLED'],
    IN_TRANSIT: ['ARRIVED_VN', 'CANCELLED'],
    ARRIVED_VN: ['OUT_FOR_DELIVERY', 'CANCELLED'],
    OUT_FOR_DELIVERY: ['DELIVERED', 'ARRIVED_VN'],
    DELIVERED: [],
    CANCELLED: [],
};

export function isShipmentStatus(value: unknown): value is ShipmentStatus {
    return typeof value === 'string' && (SHIPMENT_STATUSES as readonly string[]).includes(value);
}

export function getNextStatuses(from: ShipmentStatus): readonly ShipmentStatus[] {
    return SHIPMENT_TRANSITIONS[from] ?? [];
}

export function canTransition(from: ShipmentStatus, to: ShipmentStatus): boolean {
    return getNextStatuses(from).includes(to);
}

export type TransitionCheck = { ok: true } | { ok: false; message: string };

export function checkTransition(from: ShipmentStatus, to: ShipmentStatus): TransitionCheck {
    if (!isShipmentStatus(to)) {
        return { ok: false, message: `Trạng thái không hợp lệ: ${String(to)}` };
    }
    if (from === to) {
        return { ok: false, message: `Vận đơn đã ở trạng thái "${SHIPMENT_STATUS_LABELS[to]}"` };
    }
    if (!canTransition(from, to)) {
        const allowed = getNextStatuses(from).map(s => SHIPMENT_STATUS_LABELS[s]);
        return {
            ok: false,
            message:
                `Không thể chuyển từ "${SHIPMENT_STATUS_LABELS[from]}" sang "${SHIPMENT_STATUS_LABELS[to]}"` +
                (allowed.length ? `. Chỉ được chuyển sang: ${allowed.join(', ')}` : '. Đây là trạng thái cuối'),
        };
    }
    return { ok: true };
}

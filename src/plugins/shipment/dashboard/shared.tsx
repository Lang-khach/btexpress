import { Badge } from '@vendure/dashboard';
import React from 'react';

export const STATUS_LABELS: Record<string, string> = {
    CREATED: 'Mới tạo',
    RECEIVED_CN: 'Đã nhập kho Trung Quốc',
    IN_TRANSIT: 'Đang vận chuyển về VN',
    ARRIVED_VN: 'Đã về kho Việt Nam',
    OUT_FOR_DELIVERY: 'Đang giao hàng',
    DELIVERED: 'Đã giao hàng',
    CANCELLED: 'Đã huỷ',
};

export const STATUS_ORDER = Object.keys(STATUS_LABELS);

export function StatusBadge({ status }: { status: string }) {
    const variant =
        status === 'DELIVERED'
            ? 'success'
            : status === 'CANCELLED'
              ? 'destructive'
              : status === 'CREATED'
                ? 'outline'
                : status === 'OUT_FOR_DELIVERY'
                  ? 'warning'
                  : 'secondary';
    return <Badge variant={variant as any}>{STATUS_LABELS[status] ?? status}</Badge>;
}

export const SHIPMENT_FIELDS = `
    id
    createdAt
    updatedAt
    trackingCode
    customerCode
    customerName
    customerPhone
    deliveryAddress
    description
    packageCount
    weightKg
    shippingFee
    note
    status
    statusLabel
    nextStatuses
`;

export const SHIPMENT_LIST_QUERY = `
    query ShipmentOrders($skip: Int, $take: Int, $search: String, $status: ShipmentStatus) {
        shipmentOrders(skip: $skip, take: $take, search: $search, status: $status) {
            totalItems
            items { ${SHIPMENT_FIELDS} }
        }
    }
`;

export const SHIPMENT_STATUSES_QUERY = `
    query ShipmentStatuses {
        shipmentStatuses { status label count nextStatuses }
    }
`;

export const SHIPMENT_DETAIL_QUERY = `
    query ShipmentOrder($id: ID!) {
        shipmentOrder(id: $id) {
            ${SHIPMENT_FIELDS}
            history { id createdAt fromStatus toStatus toStatusLabel note createdBy }
        }
    }
`;

export const TRANSITION_MUTATION = `
    mutation TransitionShipments($input: TransitionShipmentsInput!) {
        transitionShipments(input: $input) {
            trackingCode
            success
            message
            shipment { id trackingCode customerName status statusLabel packageCount weightKg }
        }
    }
`;

export interface Shipment {
    id: string;
    createdAt: string;
    updatedAt: string;
    trackingCode: string;
    customerCode: string;
    customerName: string;
    customerPhone: string;
    deliveryAddress: string | null;
    description: string | null;
    packageCount: number;
    weightKg: number;
    shippingFee: number;
    note: string | null;
    status: string;
    statusLabel: string;
    nextStatuses: string[];
    history?: Array<{
        id: string;
        createdAt: string;
        fromStatus: string | null;
        toStatus: string;
        toStatusLabel: string;
        note: string | null;
        createdBy: string | null;
    }>;
}

export interface TransitionResult {
    trackingCode: string;
    success: boolean;
    message: string | null;
    shipment: Pick<Shipment, 'id' | 'trackingCode' | 'customerName' | 'status' | 'statusLabel' | 'packageCount' | 'weightKg'> | null;
}

export const formatVnd = (n: number) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND', maximumFractionDigits: 0 }).format(n || 0);

export const formatDateTime = (iso: string) =>
    new Date(iso).toLocaleString('vi-VN', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

/** Lấy thông báo lỗi dễ đọc từ lỗi GraphQL */
export function errorMessage(err: unknown): string {
    const e = err as any;
    return e?.response?.errors?.[0]?.message ?? e?.message ?? 'Đã có lỗi xảy ra';
}

export const selectClass =
    'h-9 rounded-md border border-input bg-background px-3 text-sm shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export function StatusSelect({
    value,
    onChange,
    options,
    placeholder,
    className,
    id,
}: {
    value: string;
    onChange: (v: string) => void;
    options: string[];
    placeholder?: string;
    className?: string;
    id?: string;
}) {
    return (
        <select id={id} className={`${selectClass} ${className ?? ''}`} value={value} onChange={e => onChange(e.target.value)}>
            {placeholder !== undefined && <option value="">{placeholder}</option>}
            {options.map(s => (
                <option key={s} value={s}>
                    {STATUS_LABELS[s] ?? s}
                </option>
            ))}
        </select>
    );
}

/** Phát tiếng bíp ngắn khi quét mã (thành công: cao, thất bại: trầm) */
export function beep(success: boolean) {
    try {
        const AudioCtx = (window as any).AudioContext || (window as any).webkitAudioContext;
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.frequency.value = success ? 880 : 220;
        gain.gain.value = 0.08;
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + (success ? 0.08 : 0.3));
        osc.onended = () => ctx.close();
    } catch {
        // trình duyệt không hỗ trợ âm thanh
    }
}

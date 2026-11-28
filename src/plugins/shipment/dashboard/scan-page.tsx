import {
    api,
    Button,
    Input,
    Label,
    Page,
    PageActionBar,
    PageActionBarRight,
    PageBlock,
    PageLayout,
    PageTitle,
} from '@vendure/dashboard';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import React, { useEffect, useRef, useState } from 'react';

import { beep, errorMessage, STATUS_LABELS, StatusBadge, StatusSelect, TRANSITION_MUTATION, TransitionResult } from './shared';

const SCAN_TARGETS = ['RECEIVED_CN', 'IN_TRANSIT', 'ARRIVED_VN', 'OUT_FOR_DELIVERY', 'DELIVERED'];

interface ScanEntry {
    key: number;
    code: string;
    time: Date;
    success: boolean;
    message: string;
    result?: TransitionResult['shipment'];
}

/**
 * Màn hình quét mã tại kho: chọn trạng thái đích, quét (hoặc gõ rồi Enter) từng mã vận đơn.
 * Máy quét mã vạch dạng bàn phím USB/Bluetooth hoạt động trực tiếp.
 */
export function ShipmentScanPage() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const inputRef = useRef<HTMLInputElement>(null);
    const [target, setTarget] = useState('ARRIVED_VN');
    const [note, setNote] = useState('');
    const [code, setCode] = useState('');
    const [busy, setBusy] = useState(false);
    const [entries, setEntries] = useState<ScanEntry[]>([]);
    const counter = useRef(0);

    useEffect(() => {
        inputRef.current?.focus();
    }, [target]);

    const submit = async (raw: string) => {
        const trackingCode = raw.replace(/\s+/g, '').toUpperCase();
        if (!trackingCode || busy) {
            return;
        }
        setCode('');
        setBusy(true);
        let entry: ScanEntry;
        try {
            const data: any = await api.mutate(TRANSITION_MUTATION, {
                input: { trackingCodes: [trackingCode], toStatus: target, note: note || undefined },
            });
            const r: TransitionResult = data.transitionShipments[0];
            entry = {
                key: ++counter.current,
                code: trackingCode,
                time: new Date(),
                success: r.success,
                message: r.success ? `→ ${STATUS_LABELS[target]}` : (r.message ?? 'Lỗi'),
                result: r.shipment,
            };
        } catch (err) {
            entry = { key: ++counter.current, code: trackingCode, time: new Date(), success: false, message: errorMessage(err) };
        }
        beep(entry.success);
        setEntries(prev => [entry, ...prev].slice(0, 200));
        setBusy(false);
        queryClient.invalidateQueries({ queryKey: ['shipmentOrders'] });
        queryClient.invalidateQueries({ queryKey: ['shipmentStatuses'] });
        inputRef.current?.focus();
    };

    const okCount = entries.filter(e => e.success).length;
    const failCount = entries.length - okCount;

    return (
        <Page pageId="shipment-scan">
            <PageTitle>Quét mã kho</PageTitle>
            <PageActionBar>
                <PageActionBarRight>
                    <Button variant="outline" onClick={() => setEntries([])} disabled={!entries.length}>
                        Xoá lịch sử quét
                    </Button>
                    <Button variant="outline" onClick={() => navigate({ to: '/shipments' as any })}>
                        Về danh sách
                    </Button>
                </PageActionBarRight>
            </PageActionBar>
            <PageLayout>
                <PageBlock column="main" blockId="scan-input">
                    <div className="grid gap-4 sm:grid-cols-[220px_1fr]">
                        <div className="grid gap-1.5">
                            <Label htmlFor="scan-target">Chuyển sang trạng thái</Label>
                            <StatusSelect id="scan-target" value={target} onChange={setTarget} options={SCAN_TARGETS} />
                        </div>
                        <div className="grid gap-1.5">
                            <Label htmlFor="scan-note">Ghi chú (áp dụng cho mọi mã quét)</Label>
                            <Input id="scan-note" placeholder="VD: Lô hàng xe 29C-12345" value={note} onChange={e => setNote(e.target.value)} />
                        </div>
                    </div>
                    <form
                        className="mt-6"
                        onSubmit={e => {
                            e.preventDefault();
                            submit(code);
                        }}
                    >
                        <Label htmlFor="scan-code">Mã vận đơn</Label>
                        <Input
                            id="scan-code"
                            ref={inputRef}
                            className="mt-1.5 h-14 text-2xl font-mono uppercase tracking-wider"
                            placeholder="Quét hoặc nhập mã rồi nhấn Enter"
                            value={code}
                            onChange={e => setCode(e.target.value)}
                            autoComplete="off"
                            autoFocus
                        />
                    </form>
                    <p className="mt-2 text-sm text-muted-foreground">
                        Đã quét {entries.length} mã — <span className="text-success">{okCount} thành công</span>
                        {failCount > 0 && <span className="text-destructive">, {failCount} lỗi</span>}
                    </p>
                </PageBlock>
                <PageBlock column="main" blockId="scan-results" title="Kết quả quét">
                    {entries.length === 0 ? (
                        <p className="text-sm text-muted-foreground">Chưa quét mã nào.</p>
                    ) : (
                        <ul className="divide-y">
                            {entries.map(e => (
                                <li key={e.key} className="flex flex-wrap items-center gap-3 py-2">
                                    <span
                                        className={`h-2.5 w-2.5 rounded-full ${e.success ? 'bg-success' : 'bg-destructive'}`}
                                        aria-label={e.success ? 'Thành công' : 'Lỗi'}
                                    />
                                    <span className="font-mono font-medium">{e.code}</span>
                                    {e.result && <span className="text-sm">{e.result.customerName}</span>}
                                    {e.result && <StatusBadge status={e.result.status} />}
                                    <span className={`text-sm ${e.success ? 'text-muted-foreground' : 'text-destructive'}`}>
                                        {e.message}
                                    </span>
                                    <span className="ml-auto text-xs text-muted-foreground tabular-nums">
                                        {e.time.toLocaleTimeString('vi-VN')}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    )}
                </PageBlock>
            </PageLayout>
        </Page>
    );
}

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
    Textarea,
    toast,
} from '@vendure/dashboard';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import React, { useEffect, useState } from 'react';

import {
    errorMessage,
    formatDateTime,
    formatVnd,
    Shipment,
    SHIPMENT_DETAIL_QUERY,
    SHIPMENT_FIELDS,
    STATUS_LABELS,
    StatusBadge,
    TRANSITION_MUTATION,
} from './shared';

type FormState = {
    trackingCode: string;
    customerCode: string;
    customerName: string;
    customerPhone: string;
    deliveryAddress: string;
    description: string;
    packageCount: string;
    weightKg: string;
    shippingFee: string;
    note: string;
};

const EMPTY: FormState = {
    trackingCode: '',
    customerCode: '',
    customerName: '',
    customerPhone: '',
    deliveryAddress: '',
    description: '',
    packageCount: '1',
    weightKg: '0',
    shippingFee: '0',
    note: '',
};

function toForm(s: Shipment): FormState {
    return {
        trackingCode: s.trackingCode,
        customerCode: s.customerCode ?? '',
        customerName: s.customerName ?? '',
        customerPhone: s.customerPhone ?? '',
        deliveryAddress: s.deliveryAddress ?? '',
        description: s.description ?? '',
        packageCount: String(s.packageCount),
        weightKg: String(s.weightKg),
        shippingFee: String(s.shippingFee),
        note: s.note ?? '',
    };
}

function toNumber(v: string): number | undefined {
    const s = v.trim().replace(/\s/g, '').replace(',', '.');
    if (!s) {
        return undefined;
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : NaN;
}

export function ShipmentDetailPage({ route }: { route: any }) {
    const { id } = route.useParams() as { id: string };
    const isNew = id === 'new';
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [form, setForm] = useState<FormState>(EMPTY);
    const [transitionNote, setTransitionNote] = useState('');

    const detail = useQuery({
        queryKey: ['shipmentOrder', id],
        queryFn: () => api.query<any>(SHIPMENT_DETAIL_QUERY, { id }),
        enabled: !isNew,
    });
    const shipment: Shipment | null | undefined = detail.data?.shipmentOrder;

    useEffect(() => {
        if (shipment) {
            setForm(toForm(shipment));
        } else if (isNew) {
            setForm(EMPTY);
        }
    }, [shipment, isNew]);

    const set = (key: keyof FormState) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) =>
        setForm(f => ({ ...f, [key]: e.target.value }));

    const invalidate = () => {
        queryClient.invalidateQueries({ queryKey: ['shipmentOrders'] });
        queryClient.invalidateQueries({ queryKey: ['shipmentStatuses'] });
        queryClient.invalidateQueries({ queryKey: ['shipmentOrder', id] });
    };

    const save = useMutation({
        mutationFn: async () => {
            const packageCount = toNumber(form.packageCount);
            const weightKg = toNumber(form.weightKg);
            const shippingFee = toNumber(form.shippingFee);
            if ([packageCount, weightKg, shippingFee].some(n => Number.isNaN(n))) {
                throw new Error('Số kiện, cân nặng và phí vận chuyển phải là số');
            }
            const common = {
                customerCode: form.customerCode,
                customerName: form.customerName,
                customerPhone: form.customerPhone,
                deliveryAddress: form.deliveryAddress,
                description: form.description,
                packageCount,
                weightKg,
                shippingFee,
                note: form.note,
            };
            if (isNew) {
                return api.mutate<any, any>(
                    `mutation Create($input: CreateShipmentOrderInput!) { createShipmentOrder(input: $input) { ${SHIPMENT_FIELDS} } }`,
                    { input: { trackingCode: form.trackingCode, ...common } },
                );
            }
            return api.mutate<any, any>(
                `mutation Update($input: UpdateShipmentOrderInput!) { updateShipmentOrder(input: $input) { ${SHIPMENT_FIELDS} } }`,
                { input: { id, ...common } },
            );
        },
        onSuccess: (data: any) => {
            invalidate();
            if (isNew) {
                toast.success(`Đã tạo vận đơn ${data.createShipmentOrder.trackingCode}`);
                navigate({ to: `/shipments/${data.createShipmentOrder.id}` as any });
            } else {
                toast.success('Đã lưu thay đổi');
            }
        },
        onError: err => toast.error(errorMessage(err)),
    });

    const transition = useMutation({
        mutationFn: (toStatus: string) =>
            api.mutate<any, any>(TRANSITION_MUTATION, {
                input: { ids: [id], toStatus, note: transitionNote || undefined },
            }),
        onSuccess: (data: any) => {
            const r = data.transitionShipments[0];
            if (r?.success) {
                toast.success(`Đã chuyển sang "${r.shipment.statusLabel}"`);
                setTransitionNote('');
            } else {
                toast.error(r?.message ?? 'Không chuyển được trạng thái');
            }
            invalidate();
        },
        onError: err => toast.error(errorMessage(err)),
    });

    if (!isNew && detail.isLoading) {
        return (
            <Page pageId="shipment-detail">
                <PageTitle>Đang tải…</PageTitle>
                <PageLayout>
                    <PageBlock column="main" blockId="loading">
                        Đang tải vận đơn…
                    </PageBlock>
                </PageLayout>
            </Page>
        );
    }
    if (!isNew && !shipment) {
        return (
            <Page pageId="shipment-detail">
                <PageTitle>Không tìm thấy vận đơn</PageTitle>
                <PageLayout>
                    <PageBlock column="main" blockId="not-found">
                        <p className="mb-4">Vận đơn này không tồn tại hoặc đã bị xoá.</p>
                        <Button variant="outline" onClick={() => navigate({ to: '/shipments' as any })}>
                            Về danh sách
                        </Button>
                    </PageBlock>
                </PageLayout>
            </Page>
        );
    }

    return (
        <Page pageId="shipment-detail">
            <PageTitle>{isNew ? 'Tạo vận đơn' : shipment!.trackingCode}</PageTitle>
            <PageActionBar>
                <PageActionBarRight>
                    <Button variant="outline" onClick={() => navigate({ to: '/shipments' as any })}>
                        Về danh sách
                    </Button>
                    <Button disabled={save.isPending} onClick={() => save.mutate()}>
                        {save.isPending ? 'Đang lưu…' : isNew ? 'Tạo vận đơn' : 'Lưu thay đổi'}
                    </Button>
                </PageActionBarRight>
            </PageActionBar>
            <PageLayout>
                <PageBlock column="main" blockId="shipment-form" title="Thông tin vận đơn">
                    <form
                        className="grid gap-4 sm:grid-cols-2"
                        onSubmit={e => {
                            e.preventDefault();
                            save.mutate();
                        }}
                    >
                        <Field label="Mã vận đơn *" htmlFor="trackingCode">
                            <Input
                                id="trackingCode"
                                className="font-mono uppercase"
                                value={form.trackingCode}
                                onChange={set('trackingCode')}
                                disabled={!isNew}
                                autoFocus={isNew}
                            />
                        </Field>
                        <Field label="Mã khách hàng" htmlFor="customerCode">
                            <Input id="customerCode" value={form.customerCode} onChange={set('customerCode')} />
                        </Field>
                        <Field label="Tên khách hàng *" htmlFor="customerName">
                            <Input id="customerName" value={form.customerName} onChange={set('customerName')} />
                        </Field>
                        <Field label="Số điện thoại" htmlFor="customerPhone">
                            <Input id="customerPhone" value={form.customerPhone} onChange={set('customerPhone')} />
                        </Field>
                        <div className="sm:col-span-2">
                            <Field label="Địa chỉ giao hàng" htmlFor="deliveryAddress">
                                <Input id="deliveryAddress" value={form.deliveryAddress} onChange={set('deliveryAddress')} />
                            </Field>
                        </div>
                        <div className="sm:col-span-2">
                            <Field label="Mô tả hàng hoá" htmlFor="description">
                                <Input id="description" value={form.description} onChange={set('description')} />
                            </Field>
                        </div>
                        <Field label="Số kiện" htmlFor="packageCount">
                            <Input id="packageCount" inputMode="numeric" value={form.packageCount} onChange={set('packageCount')} />
                        </Field>
                        <Field label="Cân nặng (kg)" htmlFor="weightKg">
                            <Input id="weightKg" inputMode="decimal" value={form.weightKg} onChange={set('weightKg')} />
                        </Field>
                        <Field label="Phí vận chuyển (VND)" htmlFor="shippingFee">
                            <Input id="shippingFee" inputMode="numeric" value={form.shippingFee} onChange={set('shippingFee')} />
                        </Field>
                        <div className="sm:col-span-2">
                            <Field label="Ghi chú nội bộ" htmlFor="note">
                                <Textarea id="note" rows={3} value={form.note} onChange={set('note')} />
                            </Field>
                        </div>
                        <button type="submit" hidden />
                    </form>
                </PageBlock>

                {!isNew && shipment && (
                    <PageBlock column="side" blockId="shipment-status" title="Trạng thái">
                        <div className="space-y-4">
                            <div className="flex items-center justify-between">
                                <StatusBadge status={shipment.status} />
                                <span className="text-sm text-muted-foreground">{formatVnd(shipment.shippingFee)}</span>
                            </div>
                            {shipment.nextStatuses.length > 0 ? (
                                <>
                                    <Textarea
                                        rows={2}
                                        placeholder="Ghi chú cho lần chuyển trạng thái (tuỳ chọn)"
                                        value={transitionNote}
                                        onChange={e => setTransitionNote(e.target.value)}
                                    />
                                    <div className="flex flex-col gap-2">
                                        {shipment.nextStatuses.map(s => (
                                            <Button
                                                key={s}
                                                variant={s === 'CANCELLED' ? 'outline' : 'default'}
                                                className={s === 'CANCELLED' ? 'text-destructive' : ''}
                                                disabled={transition.isPending}
                                                onClick={() => {
                                                    if (s !== 'CANCELLED' || window.confirm('Huỷ vận đơn này?')) {
                                                        transition.mutate(s);
                                                    }
                                                }}
                                            >
                                                → {STATUS_LABELS[s]}
                                            </Button>
                                        ))}
                                    </div>
                                </>
                            ) : (
                                <p className="text-sm text-muted-foreground">Vận đơn đã ở trạng thái cuối.</p>
                            )}
                            <a
                                className="block text-sm text-primary hover:underline"
                                href={`/tracking?code=${encodeURIComponent(shipment.trackingCode)}`}
                                target="_blank"
                                rel="noreferrer"
                            >
                                Xem trang tra cứu của khách ↗
                            </a>
                        </div>
                    </PageBlock>
                )}

                {!isNew && shipment && (
                    <PageBlock column="side" blockId="shipment-history" title="Lịch sử">
                        <ol className="relative border-l pl-4 space-y-4">
                            {(shipment.history ?? []).map(h => (
                                <li key={h.id}>
                                    <span className="absolute -left-1.5 mt-1.5 h-3 w-3 rounded-full border bg-background" />
                                    <div className="text-sm font-medium">{h.toStatusLabel}</div>
                                    <div className="text-xs text-muted-foreground">
                                        {formatDateTime(h.createdAt)}
                                        {h.createdBy ? ` · ${h.createdBy}` : ''}
                                    </div>
                                    {h.note && <div className="text-sm mt-1">{h.note}</div>}
                                </li>
                            ))}
                        </ol>
                    </PageBlock>
                )}
            </PageLayout>
        </Page>
    );
}

function Field({ label, htmlFor, children }: { label: string; htmlFor: string; children: React.ReactNode }) {
    return (
        <div className="grid gap-1.5">
            <Label htmlFor={htmlFor}>{label}</Label>
            {children}
        </div>
    );
}

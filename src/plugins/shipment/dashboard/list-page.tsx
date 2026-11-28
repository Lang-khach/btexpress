import {
    api,
    Button,
    Input,
    Page,
    PageActionBar,
    PageActionBarRight,
    PageBlock,
    PageLayout,
    PageTitle,
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
    toast,
} from '@vendure/dashboard';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useNavigate } from '@tanstack/react-router';
import { FileSpreadsheet, Plus, ScanLine, Trash2 } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';

import {
    errorMessage,
    formatDateTime,
    formatVnd,
    Shipment,
    SHIPMENT_LIST_QUERY,
    SHIPMENT_STATUSES_QUERY,
    STATUS_LABELS,
    STATUS_ORDER,
    StatusBadge,
    StatusSelect,
    TRANSITION_MUTATION,
    TransitionResult,
} from './shared';

const PAGE_SIZE = 25;

function useDebounced<T>(value: T, ms = 300) {
    const [v, setV] = useState(value);
    useEffect(() => {
        const t = setTimeout(() => setV(value), ms);
        return () => clearTimeout(t);
    }, [value, ms]);
    return v;
}

export function ShipmentListPage() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const [search, setSearch] = useState('');
    const [status, setStatus] = useState('');
    const [page, setPage] = useState(0);
    const [selected, setSelected] = useState<Set<string>>(new Set());
    const [bulkStatus, setBulkStatus] = useState('');
    const [bulkNote, setBulkNote] = useState('');
    const debouncedSearch = useDebounced(search);

    useEffect(() => {
        setPage(0);
        setSelected(new Set());
    }, [debouncedSearch, status]);

    const statusesQuery = useQuery({
        queryKey: ['shipmentStatuses'],
        queryFn: () => api.query<any>(SHIPMENT_STATUSES_QUERY),
    });

    const listQuery = useQuery({
        queryKey: ['shipmentOrders', debouncedSearch, status, page],
        queryFn: () =>
            api.query<any>(SHIPMENT_LIST_QUERY, {
                skip: page * PAGE_SIZE,
                take: PAGE_SIZE,
                search: debouncedSearch || undefined,
                status: status || undefined,
            }),
        placeholderData: prev => prev,
    });

    const items: Shipment[] = listQuery.data?.shipmentOrders.items ?? [];
    const total: number = listQuery.data?.shipmentOrders.totalItems ?? 0;
    const pageCount = Math.max(1, Math.ceil(total / PAGE_SIZE));
    const counts: Array<{ status: string; label: string; count: number }> =
        statusesQuery.data?.shipmentStatuses ?? [];
    const totalAll = counts.reduce((s, c) => s + c.count, 0);

    // Chỉ cho phép chọn trạng thái đích mà ít nhất một vận đơn đã chọn có thể chuyển sang
    const selectedItems = items.filter(i => selected.has(i.id));
    const bulkOptions = useMemo(() => {
        const set = new Set<string>();
        selectedItems.forEach(i => i.nextStatuses.forEach(s => set.add(s)));
        return STATUS_ORDER.filter(s => set.has(s));
    }, [selectedItems]);

    const refresh = () => {
        queryClient.invalidateQueries({ queryKey: ['shipmentOrders'] });
        queryClient.invalidateQueries({ queryKey: ['shipmentStatuses'] });
    };

    const transition = useMutation({
        mutationFn: () =>
            api.mutate<any, any>(TRANSITION_MUTATION, {
                input: { ids: [...selected], toStatus: bulkStatus, note: bulkNote || undefined },
            }),
        onSuccess: (data: any) => {
            const results: TransitionResult[] = data.transitionShipments;
            const ok = results.filter(r => r.success).length;
            const failed = results.filter(r => !r.success);
            if (ok) {
                toast.success(`Đã chuyển ${ok} vận đơn sang "${STATUS_LABELS[bulkStatus]}"`);
            }
            if (failed.length) {
                toast.error(`${failed.length} vận đơn không chuyển được`, {
                    description: failed
                        .slice(0, 5)
                        .map(f => `${f.trackingCode}: ${f.message}`)
                        .join('\n'),
                });
            }
            setSelected(new Set());
            setBulkStatus('');
            setBulkNote('');
            refresh();
        },
        onError: err => toast.error(errorMessage(err)),
    });

    const remove = useMutation({
        mutationFn: () =>
            api.mutate<any, any>(`mutation Delete($ids: [ID!]!) { deleteShipmentOrders(ids: $ids) }`, {
                ids: [...selected],
            }),
        onSuccess: (data: any) => {
            toast.success(`Đã xoá ${data.deleteShipmentOrders} vận đơn`);
            setSelected(new Set());
            refresh();
        },
        onError: err => toast.error(errorMessage(err)),
    });

    const allOnPageSelected = items.length > 0 && items.every(i => selected.has(i.id));
    const toggleAll = () => {
        const next = new Set(selected);
        if (allOnPageSelected) {
            items.forEach(i => next.delete(i.id));
        } else {
            items.forEach(i => next.add(i.id));
        }
        setSelected(next);
    };
    const toggle = (id: string) => {
        const next = new Set(selected);
        next.has(id) ? next.delete(id) : next.add(id);
        setSelected(next);
    };

    return (
        <Page pageId="shipment-list">
            <PageTitle>Vận đơn</PageTitle>
            <PageActionBar>
                <PageActionBarRight>
                    <Button variant="outline" onClick={() => navigate({ to: '/shipments/scan' as any })}>
                        <ScanLine className="mr-1 h-4 w-4" /> Quét mã
                    </Button>
                    <Button variant="outline" onClick={() => navigate({ to: '/shipments/import' as any })}>
                        <FileSpreadsheet className="mr-1 h-4 w-4" /> Nhập Excel
                    </Button>
                    <Button onClick={() => navigate({ to: '/shipments/new' as any })}>
                        <Plus className="mr-1 h-4 w-4" /> Tạo vận đơn
                    </Button>
                </PageActionBarRight>
            </PageActionBar>
            <PageLayout>
                <PageBlock column="full" blockId="shipment-status-summary">
                    <div className="flex flex-wrap gap-2">
                        <StatusChip label="Tất cả" count={totalAll} active={!status} onClick={() => setStatus('')} />
                        {counts.map(c => (
                            <StatusChip
                                key={c.status}
                                label={c.label}
                                count={c.count}
                                active={status === c.status}
                                onClick={() => setStatus(status === c.status ? '' : c.status)}
                            />
                        ))}
                    </div>
                </PageBlock>
                <PageBlock column="full" blockId="shipment-table">
                    <div className="flex flex-wrap items-center gap-2 mb-4">
                        <Input
                            className="max-w-sm"
                            placeholder="Tìm theo mã vận đơn, tên, SĐT, mã KH…"
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                        <StatusSelect
                            value={status}
                            onChange={setStatus}
                            options={STATUS_ORDER}
                            placeholder="Mọi trạng thái"
                        />
                        <span className="text-sm text-muted-foreground ml-auto">
                            {listQuery.isFetching ? 'Đang tải…' : `${total} vận đơn`}
                        </span>
                    </div>

                    {selected.size > 0 && (
                        <div className="flex flex-wrap items-center gap-2 mb-4 rounded-md border bg-muted/40 p-3">
                            <span className="text-sm font-medium">Đã chọn {selected.size}</span>
                            <StatusSelect
                                value={bulkStatus}
                                onChange={setBulkStatus}
                                options={bulkOptions}
                                placeholder="Chuyển sang trạng thái…"
                            />
                            <Input
                                className="max-w-xs"
                                placeholder="Ghi chú (tuỳ chọn)"
                                value={bulkNote}
                                onChange={e => setBulkNote(e.target.value)}
                            />
                            <Button
                                disabled={!bulkStatus || transition.isPending}
                                onClick={() => transition.mutate()}
                            >
                                {transition.isPending ? 'Đang chuyển…' : 'Áp dụng'}
                            </Button>
                            <Button
                                variant="ghost"
                                className="ml-auto text-destructive"
                                disabled={remove.isPending}
                                onClick={() => {
                                    if (window.confirm(`Xoá vĩnh viễn ${selected.size} vận đơn đã chọn?`)) {
                                        remove.mutate();
                                    }
                                }}
                            >
                                <Trash2 className="mr-1 h-4 w-4" /> Xoá
                            </Button>
                        </div>
                    )}

                    <div className="overflow-x-auto">
                        <Table>
                            <TableHeader>
                                <TableRow>
                                    <TableHead className="w-8">
                                        <input
                                            type="checkbox"
                                            aria-label="Chọn tất cả"
                                            checked={allOnPageSelected}
                                            onChange={toggleAll}
                                        />
                                    </TableHead>
                                    <TableHead>Mã vận đơn</TableHead>
                                    <TableHead>Khách hàng</TableHead>
                                    <TableHead>Hàng hoá</TableHead>
                                    <TableHead className="text-right">Kiện</TableHead>
                                    <TableHead className="text-right">Cân nặng</TableHead>
                                    <TableHead className="text-right">Phí VC</TableHead>
                                    <TableHead>Trạng thái</TableHead>
                                    <TableHead>Cập nhật</TableHead>
                                </TableRow>
                            </TableHeader>
                            <TableBody>
                                {items.map(s => (
                                    <TableRow key={s.id} data-state={selected.has(s.id) ? 'selected' : undefined}>
                                        <TableCell>
                                            <input
                                                type="checkbox"
                                                aria-label={`Chọn ${s.trackingCode}`}
                                                checked={selected.has(s.id)}
                                                onChange={() => toggle(s.id)}
                                            />
                                        </TableCell>
                                        <TableCell className="font-mono font-medium">
                                            <Link to={`/shipments/${s.id}` as any} className="hover:underline">
                                                {s.trackingCode}
                                            </Link>
                                        </TableCell>
                                        <TableCell>
                                            <div>{s.customerName}</div>
                                            <div className="text-xs text-muted-foreground">
                                                {[s.customerCode, s.customerPhone].filter(Boolean).join(' · ')}
                                            </div>
                                        </TableCell>
                                        <TableCell className="max-w-[200px] truncate">{s.description}</TableCell>
                                        <TableCell className="text-right">{s.packageCount}</TableCell>
                                        <TableCell className="text-right">{s.weightKg} kg</TableCell>
                                        <TableCell className="text-right">{formatVnd(s.shippingFee)}</TableCell>
                                        <TableCell>
                                            <StatusBadge status={s.status} />
                                        </TableCell>
                                        <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                                            {formatDateTime(s.updatedAt)}
                                        </TableCell>
                                    </TableRow>
                                ))}
                                {!items.length && !listQuery.isLoading && (
                                    <TableRow>
                                        <TableCell colSpan={9} className="text-center text-muted-foreground py-10">
                                            Chưa có vận đơn nào phù hợp.
                                        </TableCell>
                                    </TableRow>
                                )}
                            </TableBody>
                        </Table>
                    </div>

                    <div className="flex items-center justify-end gap-2 mt-4">
                        <span className="text-sm text-muted-foreground">
                            Trang {page + 1}/{pageCount}
                        </span>
                        <Button variant="outline" size="sm" disabled={page === 0} onClick={() => setPage(p => p - 1)}>
                            Trước
                        </Button>
                        <Button
                            variant="outline"
                            size="sm"
                            disabled={page + 1 >= pageCount}
                            onClick={() => setPage(p => p + 1)}
                        >
                            Sau
                        </Button>
                    </div>
                </PageBlock>
            </PageLayout>
        </Page>
    );
}

function StatusChip({
    label,
    count,
    active,
    onClick,
}: {
    label: string;
    count: number;
    active: boolean;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            onClick={onClick}
            className={`rounded-full border px-3 py-1 text-sm transition-colors ${
                active ? 'bg-primary text-primary-foreground border-primary' : 'bg-background hover:bg-muted'
            }`}
        >
            {label} <span className="ml-1 font-semibold tabular-nums">{count}</span>
        </button>
    );
}

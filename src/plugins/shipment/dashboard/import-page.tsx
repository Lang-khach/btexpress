import {
    api,
    Button,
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
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Download, Upload } from 'lucide-react';
import React, { useRef, useState } from 'react';

import { errorMessage } from './shared';

interface ImportResult {
    totalRows: number;
    created: number;
    updated: number;
    unchanged: number;
    failed: number;
    errors: Array<{ row: number; trackingCode: string | null; message: string }>;
}

function readAsBase64(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
        reader.onerror = () => reject(new Error('Không đọc được file'));
        reader.readAsDataURL(file);
    });
}

export function ShipmentImportPage() {
    const navigate = useNavigate();
    const queryClient = useQueryClient();
    const fileRef = useRef<HTMLInputElement>(null);
    const [file, setFile] = useState<File | null>(null);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<ImportResult | null>(null);

    const downloadTemplate = async () => {
        try {
            const data: any = await api.query(`query { shipmentImportTemplate }`);
            const bytes = Uint8Array.from(atob(data.shipmentImportTemplate), c => c.charCodeAt(0));
            const blob = new Blob([bytes], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            });
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = 'mau-nhap-van-don.xlsx';
            a.click();
            URL.revokeObjectURL(url);
        } catch (err) {
            toast.error(errorMessage(err));
        }
    };

    const runImport = async () => {
        if (!file) {
            return;
        }
        if (!/\.xlsx$/i.test(file.name)) {
            toast.error('Chỉ hỗ trợ file .xlsx');
            return;
        }
        setBusy(true);
        setResult(null);
        try {
            const fileBase64 = await readAsBase64(file);
            const data: any = await api.mutate(
                `mutation Import($fileBase64: String!) {
                    importShipments(fileBase64: $fileBase64) {
                        totalRows created updated unchanged failed
                        errors { row trackingCode message }
                    }
                }`,
                { fileBase64 },
            );
            const r: ImportResult = data.importShipments;
            setResult(r);
            queryClient.invalidateQueries({ queryKey: ['shipmentOrders'] });
            queryClient.invalidateQueries({ queryKey: ['shipmentStatuses'] });
            if (r.failed === 0) {
                toast.success(`Nhập xong: ${r.created} tạo mới, ${r.updated} cập nhật`);
            } else {
                toast.warning(`Nhập xong, có ${r.failed} dòng lỗi`);
            }
        } catch (err) {
            toast.error(errorMessage(err));
        } finally {
            setBusy(false);
        }
    };

    return (
        <Page pageId="shipment-import">
            <PageTitle>Nhập vận đơn từ Excel</PageTitle>
            <PageActionBar>
                <PageActionBarRight>
                    <Button variant="outline" onClick={() => navigate({ to: '/shipments' as any })}>
                        Về danh sách
                    </Button>
                </PageActionBarRight>
            </PageActionBar>
            <PageLayout>
                <PageBlock column="main" blockId="import-upload" title="Tải file lên">
                    <div className="space-y-4">
                        <div
                            className="flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-8 text-center cursor-pointer hover:bg-muted/40"
                            onClick={() => fileRef.current?.click()}
                            onDragOver={e => e.preventDefault()}
                            onDrop={e => {
                                e.preventDefault();
                                const f = e.dataTransfer.files?.[0];
                                if (f) {
                                    setFile(f);
                                    setResult(null);
                                }
                            }}
                        >
                            <Upload className="h-8 w-8 text-muted-foreground" />
                            <div className="font-medium">{file ? file.name : 'Kéo thả file .xlsx vào đây hoặc bấm để chọn'}</div>
                            {file && <div className="text-xs text-muted-foreground">{(file.size / 1024).toFixed(1)} KB</div>}
                            <input
                                ref={fileRef}
                                type="file"
                                accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                                hidden
                                onChange={e => {
                                    setFile(e.target.files?.[0] ?? null);
                                    setResult(null);
                                    e.target.value = '';
                                }}
                            />
                        </div>
                        <div className="flex flex-wrap gap-2">
                            <Button disabled={!file || busy} onClick={runImport}>
                                {busy ? 'Đang nhập…' : 'Nhập dữ liệu'}
                            </Button>
                            <Button variant="outline" onClick={downloadTemplate}>
                                <Download className="mr-1 h-4 w-4" /> Tải file mẫu
                            </Button>
                        </div>
                    </div>
                </PageBlock>

                <PageBlock column="side" blockId="import-help" title="Quy tắc nhập">
                    <ul className="list-disc pl-4 space-y-2 text-sm">
                        <li>Bắt buộc có cột <b>Mã vận đơn</b>. Tên cột có dấu hay không dấu đều được.</li>
                        <li>Mã đã tồn tại sẽ được <b>cập nhật</b>, không tạo trùng. Nhập lại cùng file nhiều lần vẫn an toàn.</li>
                        <li><b>Tên khách hàng</b> bắt buộc khi tạo vận đơn mới.</li>
                        <li>Ô trống giữ nguyên dữ liệu cũ. Trạng thái không thay đổi khi nhập.</li>
                        <li>Các dòng hợp lệ vẫn được nhập dù có dòng lỗi.</li>
                    </ul>
                </PageBlock>

                {result && (
                    <PageBlock column="main" blockId="import-result" title="Kết quả">
                        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
                            <Stat label="Tổng dòng" value={result.totalRows} />
                            <Stat label="Tạo mới" value={result.created} tone="success" />
                            <Stat label="Cập nhật" value={result.updated} />
                            <Stat label="Không đổi" value={result.unchanged} />
                            <Stat label="Lỗi" value={result.failed} tone={result.failed ? 'destructive' : undefined} />
                        </div>
                        {result.errors.length > 0 && (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead className="w-20">Dòng</TableHead>
                                        <TableHead>Mã vận đơn</TableHead>
                                        <TableHead>Lỗi</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {result.errors.map((e, i) => (
                                        <TableRow key={i}>
                                            <TableCell>{e.row}</TableCell>
                                            <TableCell className="font-mono">{e.trackingCode ?? ''}</TableCell>
                                            <TableCell className="text-destructive">{e.message}</TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </PageBlock>
                )}
            </PageLayout>
        </Page>
    );
}

function Stat({ label, value, tone }: { label: string; value: number; tone?: 'success' | 'destructive' }) {
    const color = tone === 'success' ? 'text-success' : tone === 'destructive' ? 'text-destructive' : '';
    return (
        <div className="rounded-md border p-3">
            <div className="text-xs text-muted-foreground">{label}</div>
            <div className={`text-2xl font-semibold tabular-nums ${color}`}>{value}</div>
        </div>
    );
}

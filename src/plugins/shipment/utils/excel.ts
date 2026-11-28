import ExcelJS from 'exceljs';

/** Các trường có thể nhập từ Excel. */
export interface ShipmentImportRow {
    trackingCode: string;
    customerCode?: string;
    customerName?: string;
    customerPhone?: string;
    deliveryAddress?: string;
    description?: string;
    packageCount?: number;
    weightKg?: number;
    shippingFee?: number;
    note?: string;
}

export interface ParsedRow {
    /** Số dòng trong file Excel (tính cả dòng tiêu đề) */
    row: number;
    trackingCode?: string;
    data?: ShipmentImportRow;
    error?: string;
}

type Field = keyof ShipmentImportRow;

export const TEMPLATE_COLUMNS: Array<{ field: Field; header: string; width: number; required?: boolean }> = [
    { field: 'trackingCode', header: 'Mã vận đơn', width: 22, required: true },
    { field: 'customerCode', header: 'Mã khách hàng', width: 16 },
    { field: 'customerName', header: 'Tên khách hàng', width: 24, required: true },
    { field: 'customerPhone', header: 'Số điện thoại', width: 16 },
    { field: 'deliveryAddress', header: 'Địa chỉ giao hàng', width: 36 },
    { field: 'description', header: 'Mô tả hàng hoá', width: 28 },
    { field: 'packageCount', header: 'Số kiện', width: 10 },
    { field: 'weightKg', header: 'Cân nặng (kg)', width: 14 },
    { field: 'shippingFee', header: 'Phí vận chuyển (VND)', width: 20 },
    { field: 'note', header: 'Ghi chú', width: 28 },
];

/** Bỏ dấu tiếng Việt, viết thường, bỏ ký tự không phải chữ/số để so khớp tiêu đề cột linh hoạt. */
export function normalizeHeader(value: string): string {
    return value
        .normalize('NFD')
        .replace(/[̀-ͯ]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'd')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
}

const HEADER_ALIASES: Record<string, Field> = {};
function alias(field: Field, ...names: string[]) {
    for (const n of names) {
        HEADER_ALIASES[normalizeHeader(n)] = field;
    }
}
alias('trackingCode', 'Mã vận đơn', 'Mã vận chuyển', 'Mã tracking', 'Tracking', 'Tracking code', 'Mã đơn', 'MVĐ');
alias('customerCode', 'Mã khách hàng', 'Mã KH', 'Customer code');
alias('customerName', 'Tên khách hàng', 'Khách hàng', 'Tên KH', 'Họ tên', 'Customer', 'Customer name');
alias('customerPhone', 'Số điện thoại', 'SĐT', 'Điện thoại', 'Phone');
alias('deliveryAddress', 'Địa chỉ giao hàng', 'Địa chỉ', 'Address');
alias('description', 'Mô tả hàng hoá', 'Mô tả hàng hóa', 'Mô tả', 'Tên hàng', 'Hàng hoá', 'Hàng hóa', 'Description');
alias('packageCount', 'Số kiện', 'Số lượng kiện', 'Kiện', 'Packages');
alias('weightKg', 'Cân nặng (kg)', 'Cân nặng', 'Khối lượng', 'Trọng lượng', 'Weight', 'Kg');
alias('shippingFee', 'Phí vận chuyển (VND)', 'Phí vận chuyển', 'Cước', 'Phí', 'Shipping fee');
alias('note', 'Ghi chú', 'Note');

function cellText(value: ExcelJS.CellValue): string {
    if (value === null || value === undefined) {
        return '';
    }
    if (value instanceof Date) {
        return value.toISOString();
    }
    if (typeof value === 'object') {
        if ('richText' in value) {
            return value.richText.map(r => r.text).join('').trim();
        }
        if ('text' in value) {
            return String(value.text).trim();
        }
        if ('result' in value) {
            return value.result === undefined || value.result === null ? '' : String(value.result).trim();
        }
        return '';
    }
    return String(value).trim();
}

/**
 * Đọc số kiểu Việt Nam lẫn kiểu quốc tế:
 * "1,5" -> 1.5 ; "1.250.000" -> 1250000 ; "1,250,000" -> 1250000 ; "2.5" -> 2.5
 */
export function parseNumber(raw: string, singleSeparatorIsThousands = true): number | null {
    let s = raw.replace(/\s|VND|vnđ|đ|kg/gi, '');
    if (!s) {
        return null;
    }
    const dots = (s.match(/\./g) ?? []).length;
    const commas = (s.match(/,/g) ?? []).length;
    const t = singleSeparatorIsThousands;
    if (dots > 1 || (t && dots === 1 && commas === 0 && /\.\d{3}$/.test(s) && !/^0\./.test(s))) {
        // dấu chấm là phân cách hàng nghìn
        s = s.replace(/\./g, '').replace(',', '.');
    } else if (commas > 1 || (t && commas === 1 && dots === 0 && /,\d{3}$/.test(s) && !/^0,/.test(s))) {
        // dấu phẩy là phân cách hàng nghìn
        s = s.replace(/,/g, '');
    } else if (commas === 1 && dots === 0) {
        s = s.replace(',', '.');
    } else if (commas === 1 && dots === 1) {
        // dấu đứng sau cùng là dấu thập phân: "1,250.5" hoặc "1.250,5"
        s = s.lastIndexOf(',') > s.lastIndexOf('.') ? s.replace('.', '').replace(',', '.') : s.replace(',', '');
    }
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
}

const TRACKING_CODE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9\-_.]{2,63}$/;

export function normalizeTrackingCode(raw: string): string {
    return raw.replace(/\s+/g, '').toUpperCase();
}

export function validateTrackingCode(code: string): string | undefined {
    if (!code) {
        return 'Thiếu mã vận đơn';
    }
    if (!TRACKING_CODE_PATTERN.test(code)) {
        return `Mã vận đơn "${code}" không hợp lệ (3–64 ký tự, chỉ gồm chữ, số, - _ .)`;
    }
    return undefined;
}

/**
 * Đọc file Excel nhập vận đơn. Không truy cập CSDL.
 * - Tự nhận diện dòng tiêu đề theo tên cột (có/không dấu đều được); nếu không thấy thì dùng thứ tự cột mẫu.
 * - Bỏ qua dòng trống.
 * - Báo lỗi các dòng trùng mã vận đơn trong cùng file (giữ dòng đầu tiên).
 */
export async function parseShipmentWorkbook(buffer: Buffer | ArrayBuffer): Promise<ParsedRow[]> {
    const workbook = new ExcelJS.Workbook();
    try {
        await workbook.xlsx.load(buffer as any);
    } catch {
        throw new Error('Không đọc được file. Vui lòng dùng file Excel định dạng .xlsx');
    }
    const sheet = workbook.worksheets.find(ws => ws.actualRowCount > 0);
    if (!sheet) {
        throw new Error('File Excel không có dữ liệu');
    }

    // Tìm dòng tiêu đề trong 10 dòng đầu
    let headerRowNumber = 0;
    let columnMap = new Map<number, Field>();
    for (let r = 1; r <= Math.min(10, sheet.rowCount); r++) {
        const map = new Map<number, Field>();
        sheet.getRow(r).eachCell({ includeEmpty: false }, (cell, col) => {
            const field = HEADER_ALIASES[normalizeHeader(cellText(cell.value))];
            if (field && ![...map.values()].includes(field)) {
                map.set(col, field);
            }
        });
        if ([...map.values()].includes('trackingCode')) {
            headerRowNumber = r;
            columnMap = map;
            break;
        }
    }
    if (!headerRowNumber) {
        TEMPLATE_COLUMNS.forEach((c, i) => columnMap.set(i + 1, c.field));
    }

    const results: ParsedRow[] = [];
    const seen = new Map<string, number>();

    for (let r = headerRowNumber + 1; r <= sheet.rowCount; r++) {
        const row = sheet.getRow(r);
        const raw: Partial<Record<Field, string>> = {};
        let hasValue = false;
        for (const [col, field] of columnMap) {
            const text = cellText(row.getCell(col).value);
            if (text) {
                raw[field] = text;
                hasValue = true;
            }
        }
        if (!hasValue) {
            continue;
        }

        const trackingCode = normalizeTrackingCode(raw.trackingCode ?? '');
        const codeError = validateTrackingCode(trackingCode);
        if (codeError) {
            results.push({ row: r, error: codeError });
            continue;
        }
        const firstRow = seen.get(trackingCode);
        if (firstRow) {
            results.push({ row: r, trackingCode, error: `Mã vận đơn ${trackingCode} bị trùng với dòng ${firstRow}` });
            continue;
        }
        seen.set(trackingCode, r);

        const data: ShipmentImportRow = { trackingCode };
        const errors: string[] = [];
        for (const field of ['customerCode', 'customerName', 'customerPhone', 'deliveryAddress', 'description', 'note'] as const) {
            if (raw[field]) {
                data[field] = raw[field]!.slice(0, field === 'deliveryAddress' || field === 'description' || field === 'note' ? 1000 : 255);
            }
        }
        if (data.customerPhone && !/^[0-9+\s().-]{8,20}$/.test(data.customerPhone)) {
            errors.push(`Số điện thoại "${data.customerPhone}" không hợp lệ`);
        }
        if (raw.packageCount) {
            const n = parseNumber(raw.packageCount);
            if (n === null || !Number.isInteger(n) || n < 1) {
                errors.push(`Số kiện "${raw.packageCount}" phải là số nguyên ≥ 1`);
            } else {
                data.packageCount = n;
            }
        }
        if (raw.weightKg) {
            const n = parseNumber(raw.weightKg, false);
            if (n === null || n < 0) {
                errors.push(`Cân nặng "${raw.weightKg}" không hợp lệ`);
            } else {
                data.weightKg = Math.round(n * 100) / 100;
            }
        }
        if (raw.shippingFee) {
            const n = parseNumber(raw.shippingFee);
            if (n === null || n < 0) {
                errors.push(`Phí vận chuyển "${raw.shippingFee}" không hợp lệ`);
            } else {
                data.shippingFee = Math.round(n);
            }
        }
        results.push(errors.length ? { row: r, trackingCode, error: errors.join('; ') } : { row: r, trackingCode, data });
    }
    return results;
}

/** Tạo file Excel mẫu để nhập vận đơn. */
export async function buildImportTemplate(): Promise<Buffer> {
    const workbook = new ExcelJS.Workbook();
    workbook.creator = 'BT Express';
    const sheet = workbook.addWorksheet('Vận đơn');
    sheet.columns = TEMPLATE_COLUMNS.map(c => ({ header: c.header, key: c.field, width: c.width }));
    const header = sheet.getRow(1);
    header.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    header.alignment = { vertical: 'middle', horizontal: 'center', wrapText: true };
    header.height = 28;
    TEMPLATE_COLUMNS.forEach((c, i) => {
        header.getCell(i + 1).fill = {
            type: 'pattern',
            pattern: 'solid',
            fgColor: { argb: c.required ? 'FFC0392B' : 'FF2C3E50' },
        };
    });
    sheet.addRow({
        trackingCode: 'YT1234567890123',
        customerCode: 'KH001',
        customerName: 'Nguyễn Văn An',
        customerPhone: '0987654321',
        deliveryAddress: '12 Láng Hạ, Đống Đa, Hà Nội',
        description: 'Quần áo, giày dép',
        packageCount: 2,
        weightKg: 5.5,
        shippingFee: 165000,
        note: 'Gọi trước khi giao',
    });
    sheet.addRow({
        trackingCode: 'SF9876543210',
        customerCode: 'KH002',
        customerName: 'Trần Thị Bình',
        customerPhone: '0912345678',
        deliveryAddress: '45 Nguyễn Huệ, Quận 1, TP.HCM',
        description: 'Phụ kiện điện thoại',
        packageCount: 1,
        weightKg: 1.2,
        shippingFee: 48000,
    });
    sheet.getColumn('weightKg').numFmt = '0.00';
    sheet.getColumn('shippingFee').numFmt = '#,##0';
    sheet.views = [{ state: 'frozen', ySplit: 1 }];

    const guide = workbook.addWorksheet('Hướng dẫn');
    guide.columns = [
        { header: 'Cột', key: 'col', width: 24 },
        { header: 'Bắt buộc', key: 'req', width: 12 },
        { header: 'Ghi chú', key: 'note', width: 80 },
    ];
    guide.getRow(1).font = { bold: true };
    const notes: Partial<Record<Field, string>> = {
        trackingCode: 'Mã vận đơn Trung Quốc, 3–64 ký tự. Nhập lại cùng mã sẽ CẬP NHẬT vận đơn cũ, không tạo trùng.',
        customerName: 'Bắt buộc khi tạo vận đơn mới; có thể để trống khi chỉ cập nhật.',
        packageCount: 'Số nguyên ≥ 1. Mặc định 1.',
        weightKg: 'Số thập phân, chấp nhận "1,5" hoặc "1.5".',
        shippingFee: 'Đơn vị VND, chấp nhận "165000", "165.000" hoặc "165,000".',
    };
    for (const c of TEMPLATE_COLUMNS) {
        guide.addRow({ col: c.header, req: c.required ? 'Có' : '', note: notes[c.field] ?? '' });
    }
    guide.addRow({});
    guide.addRow({ col: 'Lưu ý', note: 'Ô để trống sẽ giữ nguyên dữ liệu cũ khi cập nhật. Trạng thái vận đơn không đổi khi nhập Excel.' });

    const arrayBuffer = await workbook.xlsx.writeBuffer();
    return Buffer.from(arrayBuffer as ArrayBuffer);
}

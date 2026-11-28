import ExcelJS from 'exceljs';
import { describe, expect, it } from 'vitest';

import { buildImportTemplate, normalizeHeader, parseNumber, parseShipmentWorkbook } from '../utils/excel';

async function workbook(rows: unknown[][]): Promise<Buffer> {
    const wb = new ExcelJS.Workbook();
    const ws = wb.addWorksheet('Sheet1');
    rows.forEach(r => ws.addRow(r));
    return Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer);
}

describe('Đọc số', () => {
    it('hiểu định dạng Việt Nam và quốc tế', () => {
        expect(parseNumber('165.000')).toBe(165000);
        expect(parseNumber('1.250.000')).toBe(1250000);
        expect(parseNumber('1,250,000')).toBe(1250000);
        expect(parseNumber('165000 VND')).toBe(165000);
        expect(parseNumber('1,5')).toBe(1.5);
        expect(parseNumber('2.5')).toBe(2.5);
        expect(parseNumber('1.250,5')).toBe(1250.5);
        expect(parseNumber('1,250.5')).toBe(1250.5);
        expect(parseNumber('abc')).toBeNull();
        expect(parseNumber('')).toBeNull();
    });

    it('cân nặng: một dấu phân cách luôn là thập phân', () => {
        expect(parseNumber('1.250', false)).toBe(1.25);
        expect(parseNumber('1,250', false)).toBe(1.25);
    });

    it('chuẩn hoá tiêu đề cột', () => {
        expect(normalizeHeader('Mã vận đơn')).toBe(normalizeHeader('ma van don'));
        expect(normalizeHeader('Số điện thoại')).toBe('sodienthoai');
    });
});

describe('Nhập Excel', () => {
    it('đọc file mẫu', async () => {
        const rows = await parseShipmentWorkbook(await buildImportTemplate());
        expect(rows).toHaveLength(2);
        expect(rows.every(r => r.data && !r.error)).toBe(true);
        expect(rows[0].data).toMatchObject({
            trackingCode: 'YT1234567890123',
            customerName: 'Nguyễn Văn An',
            packageCount: 2,
            weightKg: 5.5,
            shippingFee: 165000,
        });
    });

    it('tự tìm dòng tiêu đề, chấp nhận tên cột không dấu, bỏ dòng trống', async () => {
        const buf = await workbook([
            ['BÁO CÁO HÀNG THÁNG 11'],
            ['STT', 'ma van don', 'ten khach hang', 'can nang'],
            [1, ' yt 123 456 ', 'An', '1,5'],
            [],
            [2, 'SF999', 'Bình', 2],
        ]);
        const rows = await parseShipmentWorkbook(buf);
        expect(rows.map(r => r.data?.trackingCode)).toEqual(['YT123456', 'SF999']);
        expect(rows[0].row).toBe(3);
        expect(rows[0].data?.weightKg).toBe(1.5);
    });

    it('báo lỗi mã trùng trong file nhưng giữ dòng đầu', async () => {
        const buf = await workbook([
            ['Mã vận đơn', 'Tên khách hàng'],
            ['ABC123', 'A'],
            ['abc123', 'B'],
        ]);
        const rows = await parseShipmentWorkbook(buf);
        expect(rows[0].data?.customerName).toBe('A');
        expect(rows[1].error).toContain('trùng với dòng 2');
        expect(rows[1].trackingCode).toBe('ABC123');
    });

    it('báo lỗi dữ liệu sai nhưng không dừng cả file', async () => {
        const buf = await workbook([
            ['Mã vận đơn', 'Tên khách hàng', 'Số kiện', 'Cân nặng (kg)', 'Số điện thoại'],
            ['', 'Thiếu mã'],
            ['X!', 'Mã sai'],
            ['OK001', 'C', '0', '-1', 'abc'],
            ['OK002', 'D', 2, 3, '0912345678'],
        ]);
        const rows = await parseShipmentWorkbook(buf);
        expect(rows).toHaveLength(4);
        expect(rows[0].error).toBe('Thiếu mã vận đơn');
        expect(rows[1].error).toContain('không hợp lệ');
        expect(rows[2].error).toContain('Số kiện');
        expect(rows[2].error).toContain('Cân nặng');
        expect(rows[2].error).toContain('Số điện thoại');
        expect(rows[3].data).toMatchObject({ trackingCode: 'OK002', packageCount: 2, weightKg: 3 });
    });

    it('file không có dữ liệu', async () => {
        const wb = new ExcelJS.Workbook();
        wb.addWorksheet('Trống');
        const buf = Buffer.from((await wb.xlsx.writeBuffer()) as ArrayBuffer);
        await expect(parseShipmentWorkbook(buf)).rejects.toThrow('không có dữ liệu');
    });

    it('file không phải Excel', async () => {
        await expect(parseShipmentWorkbook(Buffer.from('hello'))).rejects.toThrow('.xlsx');
    });

    it('không có dòng tiêu đề thì dùng thứ tự cột mẫu', async () => {
        const buf = await workbook([['NOHEAD01', 'KH9', 'Không Tiêu Đề', '0901234567']]);
        const rows = await parseShipmentWorkbook(buf);
        expect(rows[0].data).toMatchObject({
            trackingCode: 'NOHEAD01',
            customerCode: 'KH9',
            customerName: 'Không Tiêu Đề',
            customerPhone: '0901234567',
        });
    });
});

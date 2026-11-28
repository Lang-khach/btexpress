import { Inject, Injectable } from '@nestjs/common';
import {
    ID,
    Logger,
    RequestContext,
    TransactionalConnection,
    UserInputError,
} from '@vendure/core';
import { In } from 'typeorm';

import { loggerCtx, SHIPMENT_PLUGIN_OPTIONS, ShipmentPluginOptions } from '../constants';
import { ShipmentOrder } from '../entities/shipment-order.entity';
import { ShipmentStatusHistory } from '../entities/shipment-status-history.entity';
import {
    checkTransition,
    isShipmentStatus,
    SHIPMENT_STATUSES,
    ShipmentStatus,
} from '../shipment-state';
import {
    normalizeTrackingCode,
    parseShipmentWorkbook,
    ShipmentImportRow,
    validateTrackingCode,
} from '../utils/excel';

export interface ShipmentListArgs {
    skip?: number | null;
    take?: number | null;
    search?: string | null;
    status?: ShipmentStatus | null;
}

export interface ShipmentInput {
    trackingCode?: string;
    customerCode?: string | null;
    customerName?: string;
    customerPhone?: string | null;
    deliveryAddress?: string | null;
    description?: string | null;
    packageCount?: number | null;
    weightKg?: number | null;
    shippingFee?: number | null;
    note?: string | null;
}

export interface TransitionResult {
    trackingCode: string;
    success: boolean;
    message?: string;
    shipment?: ShipmentOrder;
}

export interface ImportResult {
    totalRows: number;
    created: number;
    updated: number;
    unchanged: number;
    failed: number;
    errors: Array<{ row: number; trackingCode?: string; message: string }>;
}

const EDITABLE_FIELDS = [
    'customerCode',
    'customerName',
    'customerPhone',
    'deliveryAddress',
    'description',
    'packageCount',
    'weightKg',
    'shippingFee',
    'note',
] as const;

@Injectable()
export class ShipmentService {
    constructor(
        private connection: TransactionalConnection,
        @Inject(SHIPMENT_PLUGIN_OPTIONS) private options: ShipmentPluginOptions,
    ) {}

    private repo(ctx: RequestContext) {
        return this.connection.getRepository(ctx, ShipmentOrder);
    }

    private historyRepo(ctx: RequestContext) {
        return this.connection.getRepository(ctx, ShipmentStatusHistory);
    }

    private actor(ctx: RequestContext): string | null {
        return ctx.session?.user?.identifier ?? null;
    }

    async findAll(ctx: RequestContext, args: ShipmentListArgs) {
        const take = Math.min(Math.max(args.take ?? 20, 1), 200);
        const skip = Math.max(args.skip ?? 0, 0);
        const qb = this.repo(ctx).createQueryBuilder('s');
        if (args.status) {
            qb.andWhere('s.status = :status', { status: args.status });
        }
        const search = args.search?.trim();
        if (search) {
            qb.andWhere(
                '(LOWER(s.trackingCode) LIKE :q OR LOWER(s.customerName) LIKE :q OR s.customerPhone LIKE :q OR LOWER(s.customerCode) LIKE :q)',
                { q: `%${search.toLowerCase()}%` },
            );
        }
        const [items, totalItems] = await qb
            .orderBy('s.updatedAt', 'DESC')
            .addOrderBy('s.id', 'DESC')
            .skip(skip)
            .take(take)
            .getManyAndCount();
        return { items, totalItems };
    }

    findOne(ctx: RequestContext, id: ID) {
        return this.repo(ctx).findOne({ where: { id } });
    }

    findByTrackingCode(ctx: RequestContext, trackingCode: string) {
        return this.repo(ctx).findOne({ where: { trackingCode: normalizeTrackingCode(trackingCode) } });
    }

    getHistory(ctx: RequestContext, shipmentId: ID) {
        return this.historyRepo(ctx).find({
            where: { shipmentId },
            order: { createdAt: 'DESC', id: 'DESC' },
        });
    }

    async statusCounts(ctx: RequestContext) {
        const rows: Array<{ status: string; count: string | number }> = await this.repo(ctx)
            .createQueryBuilder('s')
            .select('s.status', 'status')
            .addSelect('COUNT(*)', 'count')
            .groupBy('s.status')
            .getRawMany();
        const map = new Map(rows.map(r => [r.status, Number(r.count)]));
        return SHIPMENT_STATUSES.map(status => ({ status, count: map.get(status) ?? 0 }));
    }

    async create(ctx: RequestContext, input: ShipmentInput): Promise<ShipmentOrder> {
        const trackingCode = normalizeTrackingCode(input.trackingCode ?? '');
        const codeError = validateTrackingCode(trackingCode);
        if (codeError) {
            throw new UserInputError(codeError);
        }
        if (!input.customerName?.trim()) {
            throw new UserInputError('Vui lòng nhập tên khách hàng');
        }
        const existing = await this.repo(ctx).findOne({ where: { trackingCode } });
        if (existing) {
            throw new UserInputError(`Mã vận đơn ${trackingCode} đã tồn tại`);
        }
        this.validateNumbers(input);
        const shipment = await this.repo(ctx).save(
            new ShipmentOrder({
                trackingCode,
                customerCode: input.customerCode?.trim() ?? '',
                customerName: input.customerName.trim(),
                customerPhone: input.customerPhone?.trim() ?? '',
                deliveryAddress: input.deliveryAddress?.trim() || null,
                description: input.description?.trim() || null,
                packageCount: input.packageCount ?? 1,
                weightKg: input.weightKg ?? 0,
                shippingFee: input.shippingFee ?? 0,
                note: input.note?.trim() || null,
                status: 'CREATED',
            }),
        );
        await this.addHistory(ctx, shipment, null, 'CREATED', 'Tạo vận đơn');
        return shipment;
    }

    async update(ctx: RequestContext, id: ID, input: ShipmentInput): Promise<ShipmentOrder> {
        const shipment = await this.connection.getEntityOrThrow(ctx, ShipmentOrder, id);
        this.validateNumbers(input);
        if (input.customerName !== undefined && !input.customerName?.trim()) {
            throw new UserInputError('Tên khách hàng không được để trống');
        }
        for (const field of EDITABLE_FIELDS) {
            const value = input[field];
            if (value === undefined) {
                continue;
            }
            if (typeof value === 'string') {
                const trimmed = value.trim();
                (shipment as any)[field] =
                    trimmed || (field === 'customerCode' || field === 'customerPhone' ? '' : null);
            } else if (value === null) {
                if (field === 'packageCount') {
                    shipment.packageCount = 1;
                } else if (field === 'weightKg' || field === 'shippingFee') {
                    shipment[field] = 0;
                } else if (field === 'customerCode' || field === 'customerPhone') {
                    shipment[field] = '';
                } else if (field !== 'customerName') {
                    (shipment as any)[field] = null;
                }
            } else {
                (shipment as any)[field] = value;
            }
        }
        return this.repo(ctx).save(shipment);
    }

    async delete(ctx: RequestContext, ids: ID[]): Promise<number> {
        if (!ids.length) {
            return 0;
        }
        await this.historyRepo(ctx).delete({ shipmentId: In(ids) });
        const result = await this.repo(ctx).delete({ id: In(ids) });
        return result.affected ?? ids.length;
    }

    async transition(
        ctx: RequestContext,
        shipment: ShipmentOrder,
        toStatus: ShipmentStatus,
        note?: string | null,
    ): Promise<TransitionResult> {
        const check = checkTransition(shipment.status, toStatus);
        if (!check.ok) {
            return { trackingCode: shipment.trackingCode, success: false, message: check.message, shipment };
        }
        const fromStatus = shipment.status;
        shipment.status = toStatus;
        const saved = await this.repo(ctx).save(shipment);
        await this.addHistory(ctx, saved, fromStatus, toStatus, note?.trim() || null);
        return { trackingCode: saved.trackingCode, success: true, shipment: saved };
    }

    /** Chuyển trạng thái hàng loạt theo ID hoặc mã vận đơn. Mỗi vận đơn có kết quả riêng. */
    async transitionMany(
        ctx: RequestContext,
        input: { ids?: ID[] | null; trackingCodes?: string[] | null; toStatus: ShipmentStatus; note?: string | null },
    ): Promise<TransitionResult[]> {
        if (!isShipmentStatus(input.toStatus)) {
            throw new UserInputError(`Trạng thái không hợp lệ: ${input.toStatus}`);
        }
        const results: TransitionResult[] = [];
        if (input.ids?.length) {
            const shipments = await this.repo(ctx).find({ where: { id: In(input.ids) } });
            const byId = new Map(shipments.map(s => [String(s.id), s]));
            for (const id of input.ids) {
                const shipment = byId.get(String(id));
                results.push(
                    shipment
                        ? await this.transition(ctx, shipment, input.toStatus, input.note)
                        : { trackingCode: String(id), success: false, message: `Không tìm thấy vận đơn ID ${id}` },
                );
            }
        }
        if (input.trackingCodes?.length) {
            const codes = [...new Set(input.trackingCodes.map(normalizeTrackingCode).filter(Boolean))];
            const shipments = await this.repo(ctx).find({ where: { trackingCode: In(codes) } });
            const byCode = new Map(shipments.map(s => [s.trackingCode, s]));
            for (const code of codes) {
                const shipment = byCode.get(code);
                results.push(
                    shipment
                        ? await this.transition(ctx, shipment, input.toStatus, input.note)
                        : { trackingCode: code, success: false, message: `Không tìm thấy vận đơn ${code}` },
                );
            }
        }
        return results;
    }

    /**
     * Nhập vận đơn từ Excel (upsert theo mã vận đơn, idempotent):
     * - Mã chưa có -> tạo mới ở trạng thái CREATED
     * - Mã đã có  -> cập nhật các ô có dữ liệu, giữ nguyên trạng thái
     * Nhập lại cùng một file nhiều lần cho kết quả giống nhau.
     */
    async importFromExcel(ctx: RequestContext, buffer: Buffer): Promise<ImportResult> {
        let parsed;
        try {
            parsed = await parseShipmentWorkbook(buffer);
        } catch (e: any) {
            throw new UserInputError(e.message);
        }
        const result: ImportResult = {
            totalRows: parsed.length,
            created: 0,
            updated: 0,
            unchanged: 0,
            failed: 0,
            errors: [],
        };
        const valid = parsed.filter(p => p.data) as Array<{ row: number; data: ShipmentImportRow }>;
        for (const p of parsed) {
            if (p.error) {
                result.failed++;
                result.errors.push({ row: p.row, trackingCode: p.trackingCode, message: p.error });
            }
        }

        const existing = new Map<string, ShipmentOrder>();
        const codes = valid.map(v => v.data.trackingCode);
        for (let i = 0; i < codes.length; i += 500) {
            const found = await this.repo(ctx).find({ where: { trackingCode: In(codes.slice(i, i + 500)) } });
            found.forEach(s => existing.set(s.trackingCode, s));
        }

        for (const { row, data } of valid) {
            const current = existing.get(data.trackingCode);
            if (!current) {
                if (!data.customerName) {
                    result.failed++;
                    result.errors.push({
                        row,
                        trackingCode: data.trackingCode,
                        message: 'Thiếu tên khách hàng (bắt buộc khi tạo vận đơn mới)',
                    });
                    continue;
                }
                const created = await this.repo(ctx).save(
                    new ShipmentOrder({
                        trackingCode: data.trackingCode,
                        customerCode: data.customerCode ?? '',
                        customerName: data.customerName,
                        customerPhone: data.customerPhone ?? '',
                        deliveryAddress: data.deliveryAddress ?? null,
                        description: data.description ?? null,
                        packageCount: data.packageCount ?? 1,
                        weightKg: data.weightKg ?? 0,
                        shippingFee: data.shippingFee ?? 0,
                        note: data.note ?? null,
                        status: 'CREATED',
                    }),
                );
                await this.addHistory(ctx, created, null, 'CREATED', 'Nhập từ Excel');
                existing.set(created.trackingCode, created);
                result.created++;
                continue;
            }
            let changed = false;
            for (const field of EDITABLE_FIELDS) {
                const value = data[field];
                if (value !== undefined && value !== '' && (current as any)[field] !== value) {
                    (current as any)[field] = value;
                    changed = true;
                }
            }
            if (changed) {
                await this.repo(ctx).save(current);
                result.updated++;
            } else {
                result.unchanged++;
            }
        }
        result.errors.sort((a, b) => a.row - b.row);
        Logger.info(
            `Import Excel: ${result.created} tạo mới, ${result.updated} cập nhật, ${result.unchanged} không đổi, ${result.failed} lỗi`,
            loggerCtx,
        );
        return result;
    }

    private async addHistory(
        ctx: RequestContext,
        shipment: ShipmentOrder,
        fromStatus: ShipmentStatus | null,
        toStatus: ShipmentStatus,
        note: string | null,
    ) {
        await this.historyRepo(ctx).save(
            new ShipmentStatusHistory({
                shipmentId: shipment.id,
                fromStatus,
                toStatus,
                note,
                createdBy: this.actor(ctx),
            }),
        );
    }

    private validateNumbers(input: ShipmentInput) {
        if (input.packageCount != null && (!Number.isInteger(input.packageCount) || input.packageCount < 1)) {
            throw new UserInputError('Số kiện phải là số nguyên ≥ 1');
        }
        if (input.weightKg != null && (!Number.isFinite(input.weightKg) || input.weightKg < 0)) {
            throw new UserInputError('Cân nặng không hợp lệ');
        }
        if (input.shippingFee != null && (!Number.isFinite(input.shippingFee) || input.shippingFee < 0)) {
            throw new UserInputError('Phí vận chuyển không hợp lệ');
        }
    }

    /** Dữ liệu mẫu để trải nghiệm — chỉ chạy khi bảng còn trống. */
    async seedDemoData(ctx: RequestContext) {
        if (!this.options.seedDemoData) {
            return;
        }
        const count = await this.repo(ctx).count();
        if (count > 0) {
            return;
        }
        const names = [
            ['Nguyễn Văn An', '0987654321', 'Hà Nội'],
            ['Trần Thị Bình', '0912345678', 'TP. Hồ Chí Minh'],
            ['Lê Hoàng Cường', '0901122334', 'Đà Nẵng'],
            ['Phạm Thu Dung', '0934556677', 'Hải Phòng'],
            ['Hoàng Minh Đức', '0978899001', 'Thanh Hoá'],
            ['Vũ Ngọc Hà', '0961234987', 'Cần Thơ'],
        ];
        const goods = ['Quần áo', 'Giày dép', 'Phụ kiện điện thoại', 'Đồ gia dụng', 'Mỹ phẩm', 'Linh kiện điện tử'];
        const path: ShipmentStatus[] = ['CREATED', 'RECEIVED_CN', 'IN_TRANSIT', 'ARRIVED_VN', 'OUT_FOR_DELIVERY', 'DELIVERED'];
        for (let i = 0; i < 12; i++) {
            const [name, phone, city] = names[i % names.length];
            const shipment = await this.create(ctx, {
                trackingCode: `BTX${String(20260001 + i)}`,
                customerCode: `KH${String((i % names.length) + 1).padStart(3, '0')}`,
                customerName: name,
                customerPhone: phone,
                deliveryAddress: city,
                description: goods[i % goods.length],
                packageCount: (i % 3) + 1,
                weightKg: Math.round((1.5 + i * 0.75) * 100) / 100,
                shippingFee: 30000 * ((i % 3) + 1) + i * 5000,
            });
            const target = i === 11 ? -1 : i % path.length;
            if (target === -1) {
                await this.transition(ctx, shipment, 'CANCELLED', 'Khách huỷ đơn');
                continue;
            }
            for (let s = 1; s <= target; s++) {
                await this.transition(ctx, shipment, path[s]);
            }
        }
        Logger.info('Đã tạo 12 vận đơn mẫu', loggerCtx);
    }
}

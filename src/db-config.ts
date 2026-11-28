import { DataSourceOptions } from 'typeorm';
import path from 'path';

/**
 * Chọn CSDL theo môi trường:
 * - Có DATABASE_URL  -> PostgreSQL, schema được quản lý bằng migration (src/migrations).
 * - Không có         -> SQLite cục bộ (vendure.sqlite), tự đồng bộ schema để phát triển nhanh.
 *
 * SQLite không dùng được trên Railway vì filesystem của container bị xoá sau mỗi lần deploy.
 */
export function getDbConnectionOptions(): DataSourceOptions {
    const databaseUrl = process.env.DATABASE_URL;
    if (databaseUrl) {
        const sslDisabled = process.env.DATABASE_SSL === 'false' || /sslmode=disable/.test(databaseUrl);
        // Mạng nội bộ của Railway (*.railway.internal) không dùng SSL.
        const isInternal = /\.railway\.internal|localhost|127\.0\.0\.1/.test(databaseUrl);
        return {
            type: 'postgres',
            url: databaseUrl,
            synchronize: false,
            migrations: [path.join(__dirname, './migrations/*.+(js|ts)')],
            migrationsRun: false,
            logging: false,
            ssl: sslDisabled || isInternal ? false : { rejectUnauthorized: false },
        };
    }
    return {
        type: 'better-sqlite3',
        synchronize: true,
        logging: false,
        database: path.join(__dirname, '../vendure.sqlite'),
    };
}

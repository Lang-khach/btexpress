/**
 * Sinh migration PostgreSQL khi thay đổi entity:
 *   DATABASE_URL=postgres://user:pass@localhost:5432/db npm run migration:generate -- ten-migration
 * Migration được ghi vào src/migrations và tự chạy khi server khởi động.
 */
import { generateMigration } from '@vendure/core';
import path from 'path';

import { config } from '../vendure-config';

if (!process.env.DATABASE_URL) {
    console.error('Cần đặt DATABASE_URL trỏ tới một CSDL PostgreSQL.');
    process.exit(1);
}
const name = process.argv[2] ?? 'migration';

generateMigration(config, { name, outputDir: path.join(__dirname, '../migrations') })
    .then(() => process.exit(0))
    .catch(err => {
        console.error(err);
        process.exit(1);
    });

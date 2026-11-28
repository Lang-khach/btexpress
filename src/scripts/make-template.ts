/** Tạo file import-template.xlsx ở thư mục gốc: npm run template */
import fs from 'fs';
import path from 'path';

import { buildImportTemplate } from '../plugins/shipment/utils/excel';

buildImportTemplate().then(buffer => {
    const out = path.join(__dirname, '../../import-template.xlsx');
    fs.writeFileSync(out, buffer);
    console.log(`Đã tạo ${out}`);
});

import { Controller, Get, Header, Res } from '@nestjs/common';
import fs from 'fs';
import path from 'path';

/** Trang tra cứu vận đơn công khai cho khách hàng: GET /tracking */
@Controller()
export class TrackingPageController {
    private html: string | undefined;

    private load(): string {
        if (!this.html || process.env.APP_ENV === 'dev') {
            // dist/plugins/shipment -> ../../../static, src/plugins/shipment -> ../../../static
            const file = path.join(__dirname, '../../../static/tracking/index.html');
            this.html = fs.readFileSync(file, 'utf-8');
        }
        return this.html;
    }

    @Get('tracking')
    @Header('Content-Type', 'text/html; charset=utf-8')
    @Header('Cache-Control', 'public, max-age=300')
    trackingPage() {
        return this.load();
    }

    @Get()
    root(@Res() res: any) {
        res.redirect(302, '/tracking');
    }
}

import createNextIntlPlugin from 'next-intl/plugin';
import type {NextConfig} from 'next';

const withIntl = createNextIntlPlugin('./i18n/request.ts');
const config: NextConfig = {};
export default withIntl(config);

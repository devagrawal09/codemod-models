import createNextIntlPlugin from 'next-intl/plugin';
import type {NextConfig} from 'next';

const withIntl = createNextIntlPlugin('./i18n/request.ts');
const fragments = ['moss', 'pebble'];
const joined = ['silver', 'meadow'].join('-');
const mood = ['bright', 'soft'].includes(process.env.GARDEN_MOOD ?? 'soft') ? 'open' : 'still';
const label = `garden:${mood}`;
const trail = [...fragments, 'fern'];

const config: NextConfig = {
  env: {GARDEN_JOINED: joined, GARDEN_LABEL: label, GARDEN_TRAIL: trail.join('/')}
};
export default withIntl(config);

import type {NextConfig} from 'next';
import {withCustomExtensions} from './opaque-wrapper';
const config: NextConfig = {};
export default withCustomExtensions(config);

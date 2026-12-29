import type {NextConfig} from 'next';

// Model-level control: unlike the stock plugin, this wrapper changes discovery.
export function withCustomExtensions(config: NextConfig): NextConfig {
  return {...config, pageExtensions: ['check.ts', 'tsx']};
}

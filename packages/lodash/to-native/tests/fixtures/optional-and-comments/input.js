import includes from 'lodash/includes';
import /* user comment */ map from 'lodash/map';
const a = includes?.([1], 1);
const b = includes([1], /* preserve me */ 1);
const c = map([1], n => n);

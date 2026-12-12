import map from 'lodash/map';
const safe = ([1, 2]).map(n => n);
const unsafe = map([{}, {}], 'field');

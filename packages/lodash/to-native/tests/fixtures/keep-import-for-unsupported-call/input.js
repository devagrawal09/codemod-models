import map from 'lodash/map';
const safe = map([1, 2], n => n);
const unsafe = map([{}, {}], 'field');

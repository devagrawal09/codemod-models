import pick from 'lodash-es/filter.js';
import last from 'lodash.find';
const positive = pick([-1, 2, 3], (n: number) => n > 0);
const even = last([1, 2, 3,], n => n % 2 === 0);

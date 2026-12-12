const m = require('moment');
const d = m().daysInMonth();
const ok = m(new Date(NaN)).isValid();

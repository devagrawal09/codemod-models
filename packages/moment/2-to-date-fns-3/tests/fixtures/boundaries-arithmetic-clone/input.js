import moment from 'moment';
const d = moment(new Date(2020, 0, 31)).clone().add(1, 'month').subtract(2, 'days').startOf('day').endOf('day').toDate();

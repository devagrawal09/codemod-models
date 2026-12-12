import m from "moment";
const before = m(1).isBefore(m(2));
const after = m(2).isAfter(new Date(1));
const equal = m(1).isSame(m(1));
const elapsed = m(65000).diff(m(0), "minutes");

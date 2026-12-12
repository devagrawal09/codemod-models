import read from "./read.cjs";
const normalize = (value) => read(value).trim();
export default normalize;

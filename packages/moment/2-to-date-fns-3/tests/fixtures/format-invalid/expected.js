import { format as __dfFormat, isValid as __dfIsValid } from "date-fns";
const d = (((__formatDate) => __dfIsValid(__formatDate) ? __dfFormat(__formatDate, "uuuu-MM-dd") : "Invalid date")(new Date(NaN)));

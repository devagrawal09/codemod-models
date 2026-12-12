// TODO(tailwind-3-to-4): Config retained. Review v4 source discovery/@source, the PostCSS or Vite integration, and remove config only after verifying the build.
import type {Config} from "tailwindcss";
export default {content:["./src/**/*.tsx"],theme:{extend:{colors:{brand:{DEFAULT:"#123456",500:"#cdef01"},unused:"#f00"},spacing:{72:"18rem"},fontFamily:{heading:["Open Sans","sans-serif"]}}},plugins:[]} satisfies Config;

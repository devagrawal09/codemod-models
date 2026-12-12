import { Routes as S, Route as R } from "react-router";
export const App = () => <S>
  {/* Keep this. */}
  <R path="/about" element={<article>About</article>} />
  <R path="*" element={<NotFound />} />
</S>;

import { Switch as S, Route as R } from "react-router";
export const App = () => <S>
  {/* Keep this. */}
  <R exact path="/about"><article>About</article></R>
  <R><NotFound /></R>
</S>;

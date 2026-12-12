// TODO(react-router-5-to-6): Review history state/location/listeners, relative destinations, or escaping/shadowed history bindings.
import { useHistory } from "react-router-dom";
export function Widget() {
  const history = useHistory();
  return <button onClick={() => log(history.location)}>Click</button>;
}

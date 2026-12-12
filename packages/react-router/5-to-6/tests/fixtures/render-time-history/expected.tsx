// TODO(react-router-5-to-6): Review history state/location/listeners, relative destinations, or escaping/shadowed history bindings.
import { useHistory } from "react-router-dom";
export function Screen() { const history = useHistory(); history.push("/new"); return null; }

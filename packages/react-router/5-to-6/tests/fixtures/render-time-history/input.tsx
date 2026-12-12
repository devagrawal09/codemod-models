import { useHistory } from "react-router-dom";
export function Screen() { const history = useHistory(); history.push("/new"); return null; }

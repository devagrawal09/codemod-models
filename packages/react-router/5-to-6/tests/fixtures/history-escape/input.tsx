import { useHistory } from "react-router-dom";
export function Widget() {
  const history = useHistory();
  return <button onClick={() => log(history.location)}>Click</button>;
}

import { useHistory } from "react-router-dom";
export function Widget() {
  const history = useHistory();
  const data = { a: 1 };
  return <><button onClick={() => history.push("/next", data)}>Next</button><button onClick={() => history.replace("/again")}>Replace</button><button onClick={() => history.goBack()}>Back</button><button onClick={() => history.goForward()}>Forward</button><button onClick={() => history.go(-2)}>Go</button></>;
}

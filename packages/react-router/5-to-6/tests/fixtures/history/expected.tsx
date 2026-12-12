import { useNavigate } from "react-router-dom";
export function Widget() {
  const navigate = useNavigate();
  const data = { a: 1 };
  return <><button onClick={() => navigate("/next", { state: data })}>Next</button><button onClick={() => navigate("/again", { replace: true })}>Replace</button><button onClick={() => navigate(-1)}>Back</button><button onClick={() => navigate(1)}>Forward</button><button onClick={() => navigate(-2)}>Go</button></>;
}

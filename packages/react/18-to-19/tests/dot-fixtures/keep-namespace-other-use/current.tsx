import * as ReactDOM from "react-dom";
import { createRoot } from "react-dom/client";
createRoot(root).render(element);
const portal = ReactDOM.createPortal(element, overlay);

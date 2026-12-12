import { createPortal } from "react-dom";
import { createRoot } from "react-dom/client";
const portal = createPortal(<aside />, panel);
createRoot(root).render(portal);

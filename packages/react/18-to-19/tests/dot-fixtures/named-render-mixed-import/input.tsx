import { render as mount, createPortal } from "react-dom";
const portal = createPortal(<aside />, panel);
mount(portal, root);

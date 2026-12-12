// TODO(styled-components-v6): Review bare nested pseudo-selectors for Stylis v4; add an ampersand only for same-element selectors.
// TODO(styled-components-v6): Replace removed withComponent after checking polymorphic rendering, attrs, and composed styles.
import styled, {StyleSheetManager as Sheet} from 'styled-components';
const Item = styled.div`color: red; :hover { color: blue; }`;
const Other = Item.withComponent('a');
export const App = () => <Sheet><Other /></Sheet>;

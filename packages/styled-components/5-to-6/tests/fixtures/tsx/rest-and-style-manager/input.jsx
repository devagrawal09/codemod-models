import styled, {StyleSheetManager as Sheet} from 'styled-components';
const Item = styled.div`color: red; :hover { color: blue; }`;
const Other = Item.withComponent('a');
export const App = () => <Sheet disableVendorPrefixes><Other /></Sheet>;

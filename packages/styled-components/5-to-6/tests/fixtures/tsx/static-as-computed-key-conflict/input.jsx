import styled from 'styled-components';
const Item = styled.div.attrs({$as:'article', ['as']:'a'})`color: red`;
export const App = () => <Item />;

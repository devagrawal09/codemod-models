import styled from 'styled-components';
const Item = styled.div.attrs({$as:'article', role:'region'})`color: red`;
export const App = () => <Item />;

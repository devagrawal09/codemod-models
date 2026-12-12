import styled from 'styled-components';
const Item = styled.div<{ $primary?:boolean }>`color: ${({$primary: primary})=>primary?'red':'blue'}`;
export const App = () => <Item $primary />;

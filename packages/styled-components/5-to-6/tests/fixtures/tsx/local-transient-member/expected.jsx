import styled from 'styled-components';
const Item = styled.div`color: ${props => props.$primary ? 'red' : 'blue'}`;
export const App = () => <Item $primary data-parent="yes" />;

import styled from 'styled-components';
const Item = styled.p`color: ${p => p.tone};`;
const App = props => <Item {...props} tone="warning" />;

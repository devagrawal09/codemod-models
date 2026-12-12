import styled from 'styled-components';
const Fixture = styled.div.attrs({ primary: 'yes', title: 'safe' })`color: red;`;
const App = () => <Fixture title="visible" />;

// TODO(styled-components-v6): Replace transient $as/$forwardedAs with as/forwardedAs after checking attrs precedence and consumers.
import styled from 'styled-components';
const Item = styled.div.attrs({$as:'article', ['as']:'a'})`color: red`;
export const App = () => <Item />;

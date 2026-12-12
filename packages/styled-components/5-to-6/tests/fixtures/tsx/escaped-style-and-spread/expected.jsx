// TODO(styled-components-v6): Review v5 default DOM prop filtering and nested CSS semantics; use transient styling props or a v6 forwarding policy where needed.
import styled from 'styled-components';
export const Item = styled.div`color: ${props => props.primary?'red':'blue'}`;
const Other = styled.div`color: ${props => props.primary?'red':'blue'}`;
export const App = props => <Other primary {...props} />;

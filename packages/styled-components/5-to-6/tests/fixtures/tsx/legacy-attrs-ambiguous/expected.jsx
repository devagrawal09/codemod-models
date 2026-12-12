// TODO(styled-components-v6): Migrate legacy function-valued attrs fields to a single attrs callback by hand.
import styled from 'styled-components';
const Item = styled.button.attrs({ ...base, title: props => props.label, role: props => props.role })`color: red`;

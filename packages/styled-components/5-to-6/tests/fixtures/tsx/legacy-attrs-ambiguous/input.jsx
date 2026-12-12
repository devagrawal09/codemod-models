import styled from 'styled-components';
const Item = styled.button.attrs({ ...base, title: props => props.label, role: props => props.role })`color: red`;

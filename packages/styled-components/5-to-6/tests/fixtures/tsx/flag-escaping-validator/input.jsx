import styled from 'styled-components';
const safe = (prop, validate) => validate(prop);
export const Item = styled.div.withConfig({
  shouldForwardProp: (prop, validate) => safe(prop, validate),
})`color: green`;

// TODO(styled-components-v6): Review the shouldForwardProp callback; the v6 second argument is the render target, not a default validator.
import styled from 'styled-components';
const safe = (prop, validate) => validate(prop);
export const Item = styled.div.withConfig({
  shouldForwardProp: (prop, validate) => safe(prop, validate),
})`color: green`;

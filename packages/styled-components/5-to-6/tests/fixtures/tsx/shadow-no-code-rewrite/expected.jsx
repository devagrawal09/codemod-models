// TODO(styled-components-v6): Review shadowed, escaped, or unsupported styled factory binding.
import styled from 'styled-components';
const Text = styled.div.withConfig({ shouldForwardProp: (prop, test) => test(prop) })`color:red`;
function factory(styled) {
  return styled.div.withConfig({ shouldForwardProp: (prop, test) => test(prop) })`color:red`;
}

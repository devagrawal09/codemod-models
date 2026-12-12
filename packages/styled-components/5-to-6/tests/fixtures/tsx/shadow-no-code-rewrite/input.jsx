import styled from 'styled-components';
const Text = styled.div.withConfig({ shouldForwardProp: (prop, test) => test(prop) })`color:red`;
function factory(styled) {
  return styled.div.withConfig({ shouldForwardProp: (prop, test) => test(prop) })`color:red`;
}

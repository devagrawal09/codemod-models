import styled from 'styled-components';
const Item = styled.div.withConfig({
  shouldForwardProp(prop, validate) { return validate(prop); },
})`color: cyan`;

/* TODO(enzyme-to-rtl): Review remaining Enzyme usage; check render depth, selectors, event payloads, and cleanup. */
import { mount } from 'enzyme';
it('keeps component event conversion for review', () => {
  const wrapper = mount(<Dropdown />);
  wrapper.find('button').simulate('click');
});

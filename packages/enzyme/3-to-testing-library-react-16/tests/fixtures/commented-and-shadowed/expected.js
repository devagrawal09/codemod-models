/* © */
/* TODO(enzyme-to-rtl): Review remaining Enzyme usage; check render depth, selectors, event payloads, and cleanup. */
import { mount } from 'enzyme';
it('one', () => {
  const wrapper = mount(/* preserve */ <Item />);
  expect(wrapper.find('p').length).toBe(1);
});
it('two', () => {
  const wrapper = mount(<Item />);
  (() => {
    const wrapper = 'internal';
    console.log(wrapper);
  })();
  expect(wrapper.text()).toBe('Text');
});

import { mount } from 'enzyme';
it('one', () => {
  const wrapper = mount(<Item />);
  expect(wrapper.find('p').length).toBe(1);
});
it('two', () => {
  const wrapper = mount(<Item />);
  expect(wrapper.find('p').exists()).toBe(true);
});

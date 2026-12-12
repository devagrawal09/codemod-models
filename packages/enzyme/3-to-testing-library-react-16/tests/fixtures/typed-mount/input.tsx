import { mount } from 'enzyme';
import { Widget } from './Widget';
it('one', () => {
  const wrapper = mount(<Widget />);
  expect(wrapper.find('strong').text()).toBe('Hello');
});

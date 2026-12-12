import React from 'react';
import { mount as attach } from 'enzyme';
it('reads the DOM', () => {
  const wrapper = attach(<Panel />);
  expect(wrapper.find('button.primary').length).toBe(2);
  expect(wrapper.find('[data-testid="main"]').exists()).toBe(true);
  expect(wrapper.find('#heading').text()).toBe('Hello');
  expect(wrapper.text()).toContain('Hello');
});

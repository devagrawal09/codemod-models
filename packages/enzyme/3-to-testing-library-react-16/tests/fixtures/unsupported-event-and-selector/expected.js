/* TODO(enzyme-to-rtl): Review remaining Enzyme usage; check render depth, selectors, event payloads, and cleanup. */
import { mount } from 'enzyme';
const wrapper = mount(<Parent />);
wrapper.find('div > input').simulate('change', { preventDefault, target });
wrapper.find('button').simulate('focus');

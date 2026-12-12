/* TODO(enzyme-to-rtl): Review remaining Enzyme usage; check render depth, selectors, event payloads, and cleanup. */
import { configure } from 'enzyme';
import { mount } from 'other-test-runner';
configure(adapter);
const wrapper = mount(<Parent />);
wrapper.find('p').text();

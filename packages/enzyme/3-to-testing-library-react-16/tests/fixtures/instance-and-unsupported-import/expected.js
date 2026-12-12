/* TODO(enzyme-to-rtl): Review remaining Enzyme usage; check render depth, selectors, event payloads, and cleanup. */
import Enzyme, { mount } from 'enzyme';
const wrapper = mount(<Component />, { attachTo: document.body });
wrapper.find(Component).instance();
Enzyme.configure(adapter);

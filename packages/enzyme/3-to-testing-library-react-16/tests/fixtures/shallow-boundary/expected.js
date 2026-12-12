/* TODO(enzyme-to-rtl): Review remaining Enzyme usage; check render depth, selectors, event payloads, and cleanup. */
import { shallow } from 'enzyme';
const wrapper = shallow(<Parent />);
wrapper.find('span').text();

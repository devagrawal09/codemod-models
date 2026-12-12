/* TODO(enzyme-to-rtl): Review remaining Enzyme usage; check render depth, selectors, event payloads, and cleanup. */
import { shallow } from 'enzyme';
const wrapper = shallow(<button onClick={() => value++}>Test</button>);
wrapper.find('button').simulate('click');

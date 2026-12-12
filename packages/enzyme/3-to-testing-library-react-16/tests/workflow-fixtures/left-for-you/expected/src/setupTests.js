/* TODO(enzyme-to-rtl): Review remaining Enzyme usage; check render depth, selectors, event payloads, and cleanup. */
import Enzyme from 'enzyme';
import Adapter from '@cfaester/enzyme-adapter-react-18';

Enzyme.configure({ adapter: new Adapter() });

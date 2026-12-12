const { render: rtlRender, fireEvent: rtlFireEvent } = require("@testing-library/react");
/* TODO(enzyme-to-rtl): Review remaining Enzyme usage; check render depth, selectors, event payloads, and cleanup. */
const { mount } = require('enzyme');
it('uses a form', () => {
  const wrapper = mount(<Form />);
  wrapper.find('input[name]').simulate('change', { target: { value: 'x' } });
  wrapper.find('button').simulate('click');
});
it('edits one input', () => {
  const wrapper = rtlRender(<form><input id="name" /><button type="button">save</button></form>);
  void ((matches = wrapper.container.querySelectorAll("#name")) => { const element = matches[0]; if (matches.length !== 1 || !element) throw new Error("Expected exactly one element matching " + "#name"); return rtlFireEvent.change(element, { target: { value: 'x' } }); })();
  void ((matches = wrapper.container.querySelectorAll("button")) => { const element = matches[0]; if (matches.length !== 1 || !element) throw new Error("Expected exactly one element matching " + "button"); return rtlFireEvent.click(element); })();
});
